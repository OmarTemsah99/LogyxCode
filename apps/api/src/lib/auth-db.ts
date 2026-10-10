import { Pool } from 'pg';
import { Logger } from '@nestjs/common';

let authPool: Pool | null = null;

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
  // Set DATABASE_SSL_REJECT_UNAUTHORIZED=false for self-signed certs.
  // Plaintext database connections are disallowed in production environments.
  const isProd = process.env.NODE_ENV === 'production';
  const sslEnabled = isProd || process.env.DATABASE_SSL !== 'false';
  const sslConfig = sslEnabled
    ? {
        rejectUnauthorized:
          process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
      }
    : false;

  authPool = new Pool({
    user: dbUrl.username,
    password: dbUrl.password,
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || '5432'),
    database: dbUrl.pathname.slice(1),
    ssl: sslConfig,
    max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  return authPool;
}

export async function findAuthUser(
  field: 'id' | 'email',
  value: string,
): Promise<AuthUserRow | null> {
  const column = field === 'id' ? '"id"' : '"email"';
  const result = await getAuthPool().query<AuthUserRow>(
    `SELECT "id", "name", "email", "emailVerified" FROM "User" WHERE ${column} = $1 LIMIT 1`,
    [value],
  );
  return result.rows[0] ?? null;
}

export async function countOwnedWorkspaces(userId: string): Promise<number> {
  const result = await getAuthPool().query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM "Member" WHERE "userId" = $1 AND "role" = 'owner'`,
    [userId],
  );
  return parseInt(result.rows[0]?.count ?? '0', 10);
}
