import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

const query = jest.fn<(sql: string, params: unknown[]) => Promise<unknown>>();
const PoolMock = jest.fn(() => ({ query }));

jest.unstable_mockModule('pg', () => ({ Pool: PoolMock }));

const { getAuthPool, findAuthUser, countOwnedWorkspaces } = await import(
  './auth-db.js'
);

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
});
