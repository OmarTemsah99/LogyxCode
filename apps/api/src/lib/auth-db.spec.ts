import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const query = jest.fn<(sql: string, params: unknown[]) => Promise<unknown>>();
const end = jest.fn<() => Promise<void>>(async () => undefined);
const PoolMock = jest.fn(() => ({ query, end }));

jest.unstable_mockModule('pg', () => ({ Pool: PoolMock }));

const {
  closeAuthDatabase,
  countOwnedWorkspaces,
  findAuthUser,
  findMemberRole,
  getAuthDatabase,
  getAuthPool,
} = await import('./auth-db.js');

describe('auth-db', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      DATABASE_URL:
        'postgresql://user%2Eref:pw@aws-0-us-east-1.pooler.supabase.com:6543/app', // ggignore
      DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
    };
    query.mockReset();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should create the pool once, decode credentials, and allow Supabase pooler SSL chain', () => {
    const first = getAuthPool();
    const second = getAuthPool();

    expect(first).toBe(second);
    expect(PoolMock).toHaveBeenCalledTimes(1);
    expect(PoolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        user: 'user.ref',
        password: 'pw',
        host: 'aws-0-us-east-1.pooler.supabase.com',
        port: 6543,
        database: 'app',
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 20000,
      }),
    );
  });

  it('should find a user by id with a parameterised query', async () => {
    const row = { id: 'u1', name: 'A', email: 'a@x.dev', emailVerified: true };
    query.mockResolvedValue({ rows: [row] });

    await expect(findAuthUser('id', 'u1')).resolves.toEqual(row);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE "id" = $1'),
      ['u1'],
    );
  });

  it('should find a user by email and return null when missing', async () => {
    query.mockResolvedValue({ rows: [] });

    await expect(findAuthUser('email', 'none@x.dev')).resolves.toBeNull();
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE "email" = $1'),
      ['none@x.dev'],
    );
  });

  it('should return the owned workspace count as a number', async () => {
    query.mockResolvedValue({ rows: [{ count: '2' }] });

    await expect(countOwnedWorkspaces('u1')).resolves.toBe(2);
  });

  it('should return 0 owned workspaces when no rows are returned', async () => {
    query.mockResolvedValue({ rows: [] });

    await expect(countOwnedWorkspaces('u1')).resolves.toBe(0);
  });

  it('should return the pool from getAuthDatabase when DB_DRIVER is not sqlite', () => {
    delete process.env.DB_DRIVER;
    expect(getAuthDatabase()).toBe(getAuthPool());
  });
});

describe('auth-db (sqlite)', () => {
  const originalEnv = process.env;
  let tempDir: string | null = null;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      DB_DRIVER: 'sqlite',
      LOCAL_SQLITE_PATH: ':memory:',
    };
    delete process.env.DATABASE_URL;
  });

  afterEach(async () => {
    await closeAuthDatabase();
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function seedAuthTables(db: DatabaseSync): void {
    db.exec(`
      CREATE TABLE "User" (
        "id" TEXT PRIMARY KEY NOT NULL,
        "name" TEXT,
        "email" TEXT NOT NULL UNIQUE,
        "emailVerified" INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE "Member" (
        "id" TEXT PRIMARY KEY NOT NULL,
        "organizationId" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "role" TEXT NOT NULL
      );
    `);
    db.prepare(
      'INSERT INTO "User" ("id", "name", "email", "emailVerified") VALUES (?, ?, ?, ?)',
    ).run('u1', 'Alice', 'alice@example.com', 1);
    db.prepare(
      'INSERT INTO "User" ("id", "name", "email", "emailVerified") VALUES (?, ?, ?, ?)',
    ).run('u2', null, 'bob@example.com', 0);
    db.prepare(
      'INSERT INTO "Member" ("id", "organizationId", "userId", "role") VALUES (?, ?, ?, ?)',
    ).run('m1', 'org1', 'u1', 'owner');
    db.prepare(
      'INSERT INTO "Member" ("id", "organizationId", "userId", "role") VALUES (?, ?, ?, ?)',
    ).run('m2', 'org2', 'u1', 'owner');
    db.prepare(
      'INSERT INTO "Member" ("id", "organizationId", "userId", "role") VALUES (?, ?, ?, ?)',
    ).run('m3', 'org3', 'u1', 'member');
  }

  it('should open, cache, and reset an in-memory SQLite DatabaseSync without DATABASE_URL', async () => {
    const first = getAuthDatabase() as DatabaseSync;
    const second = getAuthDatabase() as DatabaseSync;
    expect(first).toBe(second);
    expect(first.prepare('PRAGMA foreign_keys').get()).toEqual({
      foreign_keys: 1,
    });
    expect(first.prepare('PRAGMA busy_timeout').get()).toEqual({
      timeout: 5000,
    });

    await closeAuthDatabase();
    const reopened = getAuthDatabase() as DatabaseSync;
    expect(reopened).not.toBe(first);
  });

  it('should create missing parent directories for a file-backed SQLite database', () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'logyx-auth-db-'));
    const dbPath = path.join(tempDir, 'nested', 'dir', 'auth.db');
    process.env.LOCAL_SQLITE_PATH = dbPath;

    const db = getAuthDatabase() as DatabaseSync;
    expect(db.prepare('PRAGMA journal_mode').get()).toEqual({
      journal_mode: 'wal',
    });
  });

  it('should query users, owned workspace count, and member roles with parameterized SQLite queries', async () => {
    const db = getAuthDatabase() as DatabaseSync;
    seedAuthTables(db);

    await expect(findAuthUser('id', 'u1')).resolves.toEqual({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      emailVerified: true,
    });
    await expect(findAuthUser('email', 'bob@example.com')).resolves.toEqual({
      id: 'u2',
      name: null,
      email: 'bob@example.com',
      emailVerified: false,
    });
    await expect(findAuthUser('email', 'missing@example.com')).resolves.toBeNull();
    await expect(countOwnedWorkspaces('u1')).resolves.toBe(2);
    await expect(countOwnedWorkspaces('u2')).resolves.toBe(0);
    await expect(findMemberRole('org1', 'u1')).resolves.toBe('owner');
    await expect(findMemberRole('org3', 'u1')).resolves.toBe('member');
    await expect(findMemberRole('org-missing', 'u1')).resolves.toBeNull();
  });
});
