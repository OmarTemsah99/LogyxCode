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
      DATABASE_URL: 'postgresql://user:pw@db.example.com:6543/app',
    };
    query.mockReset();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should create the pool once and reuse it', () => {
    const first = getAuthPool();
    const second = getAuthPool();

    expect(first).toBe(second);
    expect(PoolMock).toHaveBeenCalledTimes(1);
    expect(PoolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        user: 'user',
        password: 'pw',
        host: 'db.example.com',
        port: 6543,
        database: 'app',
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
