import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import { Logger } from '@nestjs/common';

let authPool: Pool | null = null;
let authSqliteDb: DatabaseSync | null = null;

function isSqliteDriver(): boolean {
  return process.env.DB_DRIVER?.trim() === 'sqlite';
}

function isInMemorySqlitePath(dbPath: string): boolean {
  return (
    dbPath === ':memory:' ||
    dbPath.startsWith('file::memory:') ||
    dbPath.includes('mode=memory')
  );
}

function getAuthSqliteDatabase(): DatabaseSync {
  if (authSqliteDb) {
    return authSqliteDb;
  }
  const dbPath =
    process.env.LOCAL_SQLITE_PATH?.trim() || './.logyx-data/local.db';
  if (!isInMemorySqlitePath(dbPath)) {
    mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(
    'PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;',
  );
  authSqliteDb = db;
  return db;
}

export interface AuthUserRow {
  id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
}

export function getAuthPool(): Pool {
  if (authPool) {
    return authPool;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    Logger.error('DATABASE_URL environment variable is not defined', 'AuthLib');
    throw new Error(
      'Configuration Error: Database connection string is missing',
    );
  }

  let dbUrl: URL;
  try {
    dbUrl = new URL(databaseUrl);
  } catch {
    Logger.error('Invalid DATABASE_URL environment variable', 'AuthLib');
    throw new Error(
      'Configuration Error: Database connection string is malformed',
    );
  }

  // SSL is enabled by default. Set DATABASE_SSL=false to disable.
  // Supabase connection poolers (*.supabase.com / *.supabase.co) use a
  // project-scoped root CA chain that triggers SELF_SIGNED_CERT_IN_CHAIN in Node
  // if rejectUnauthorized is true without a custom CA bundle.
  const isProd = process.env.NODE_ENV === 'production';
  const isSupabaseHost =
    dbUrl.hostname.endsWith('.supabase.com') ||
    dbUrl.hostname.endsWith('.supabase.co');
  const sslEnabled =
    isProd || isSupabaseHost || process.env.DATABASE_SSL !== 'false';
  const sslConfig = sslEnabled
    ? {
        rejectUnauthorized: isSupabaseHost
          ? false
          : process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
      }
    : false;

  authPool = new Pool({
    user: decodeURIComponent(dbUrl.username),
    password: decodeURIComponent(dbUrl.password),
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || '5432'),
    database: dbUrl.pathname.slice(1),
    ssl: sslConfig,
    max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
    idleTimeoutMillis: 120000,
    connectionTimeoutMillis: 20000,
  });

  return authPool;
}

export function getAuthDatabase(): Pool | DatabaseSync {
  if (isSqliteDriver()) {
    return getAuthSqliteDatabase();
  }
  return getAuthPool();
}

export async function closeAuthDatabase(): Promise<void> {
  if (authSqliteDb) {
    const db = authSqliteDb;
    authSqliteDb = null;
    db.close();
  }
  if (authPool) {
    const pool = authPool;
    authPool = null;
    await pool.end();
  }
}

export async function findAuthUser(
  field: 'id' | 'email',
  value: string,
): Promise<AuthUserRow | null> {
  const column = field === 'id' ? '"id"' : '"email"';
  if (isSqliteDriver()) {
    const stmt = getAuthSqliteDatabase().prepare(
      `SELECT "id", "name", "email", "emailVerified" FROM "User" WHERE ${column} = ? LIMIT 1`,
    );
    const row = stmt.get(value);
    if (!row) {
      return null;
    }
    return {
      id: String(row.id),
      name: typeof row.name === 'string' ? row.name : null,
      email: String(row.email),
      emailVerified: Boolean(row.emailVerified),
    };
  }
  const result = await getAuthPool().query<AuthUserRow>(
    `SELECT "id", "name", "email", "emailVerified" FROM "User" WHERE ${column} = $1 LIMIT 1`,
    [value],
  );
  return result.rows[0] ?? null;
}

export async function countOwnedWorkspaces(userId: string): Promise<number> {
  if (isSqliteDriver()) {
    const stmt = getAuthSqliteDatabase().prepare(
      `SELECT COUNT(*) AS count FROM "Member" WHERE "userId" = ? AND "role" = 'owner'`,
    );
    const row = stmt.get(userId);
    return Number(row?.count ?? 0);
  }
  const result = await getAuthPool().query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM "Member" WHERE "userId" = $1 AND "role" = 'owner'`,
    [userId],
  );
  return parseInt(result.rows[0]?.count ?? '0', 10);
}

export async function findMemberRole(
  organizationId: string,
  userId: string,
): Promise<string | null> {
  if (isSqliteDriver()) {
    const stmt = getAuthSqliteDatabase().prepare(
      `SELECT "role" FROM "Member" WHERE "organizationId" = ? AND "userId" = ? LIMIT 1`,
    );
    const row = stmt.get(organizationId, userId);
    return typeof row?.role === 'string' ? row.role : null;
  }
  const result = await getAuthPool().query<{ role: string }>(
    `SELECT "role" FROM "Member" WHERE "organizationId" = $1 AND "userId" = $2 LIMIT 1`,
    [organizationId, userId],
  );
  return result.rows[0]?.role ?? null;
}
