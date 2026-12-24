import {
  createPool,
  type Pool,
  type PoolConnection,
  type PoolOptions,
  type ResultSetHeader,
  type RowDataPacket,
} from 'mysql2/promise';
import type {
  MysqlExecutor,
  MysqlParam,
  MysqlRunResult,
} from './mysql-executor.js';

export type Mysql2ExecutorOptions = string | PoolOptions | { readonly pool: Pool };

interface SavepointCounter {
  next: number;
}

function toSqlParams(params?: readonly MysqlParam[]): MysqlParam[] {
  if (!params || params.length === 0) {
    return [];
  }
  return [...params];
}

function normalizeRow<TRow>(row: unknown): TRow {
  if (row && typeof row === 'object') {
    return { ...(row as Record<string, unknown>) } as TRow;
  }
  return row as TRow;
}

function resolvePool(options: Mysql2ExecutorOptions): {
  pool: Pool;
  ownsPool: boolean;
} {
  if (typeof options === 'string') {
    return {
      pool: createPool({
        uri: options,
        charset: 'utf8mb4',
        waitForConnections: true,
      }),
      ownsPool: true,
    };
  }
  if ('pool' in options) {
    return { pool: options.pool, ownsPool: false };
  }
  return {
    pool: createPool({
      charset: 'utf8mb4',
      waitForConnections: true,
      ...options,
    }),
    ownsPool: true,
  };
}

class TxMysql2Executor implements MysqlExecutor {
  constructor(
    private readonly connection: PoolConnection,
    private readonly savepoints: SavepointCounter,
  ) {}

  public async query<TRow = Record<string, unknown>>(
    sql: string,
    params?: readonly MysqlParam[],
  ): Promise<TRow[]> {
    const [rows] = await this.connection.query<RowDataPacket[]>(
      sql,
      toSqlParams(params),
    );
    return rows.map((row) => normalizeRow<TRow>(row));
  }

  public async execute(
    sql: string,
    params?: readonly MysqlParam[],
  ): Promise<MysqlRunResult> {
    const [header] = await this.connection.query<ResultSetHeader>(
      sql,
      toSqlParams(params),
    );
    return {
      changes: Number(header.affectedRows),
      insertId: header.insertId ? Number(header.insertId) : undefined,
    };
  }

  public async transaction<T>(fn: (tx: MysqlExecutor) => Promise<T>): Promise<T> {
    const savepoint = `sp_${this.savepoints.next}`;
    this.savepoints.next += 1;

    await this.connection.query(`SAVEPOINT ${savepoint}`);
    try {
      const result = await fn(this);
      await this.connection.query(`RELEASE SAVEPOINT ${savepoint}`);
      return result;
    } catch (error) {
      await this.rollbackSavepointSafe(savepoint);
      throw error;
    }
  }

  private async rollbackSavepointSafe(savepoint: string): Promise<void> {
    try {
      await this.connection.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
      await this.connection.query(`RELEASE SAVEPOINT ${savepoint}`);
    } catch {
      // Preserve the original error if savepoint rollback fails.
    }
  }
}

export class Mysql2Executor implements MysqlExecutor {
  private readonly pool: Pool;
  private readonly ownsPool: boolean;

  constructor(options: Mysql2ExecutorOptions) {
    const resolved = resolvePool(options);
    this.pool = resolved.pool;
    this.ownsPool = resolved.ownsPool;
  }

  public async query<TRow = Record<string, unknown>>(
    sql: string,
    params?: readonly MysqlParam[],
  ): Promise<TRow[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      sql,
      toSqlParams(params),
    );
    return rows.map((row) => normalizeRow<TRow>(row));
  }

  public async execute(
    sql: string,
    params?: readonly MysqlParam[],
  ): Promise<MysqlRunResult> {
    const [header] = await this.pool.query<ResultSetHeader>(
      sql,
      toSqlParams(params),
    );
    return {
      changes: Number(header.affectedRows),
      insertId: header.insertId ? Number(header.insertId) : undefined,
    };
  }

  public async transaction<T>(fn: (tx: MysqlExecutor) => Promise<T>): Promise<T> {
    const connection = await this.pool.getConnection();
    const txExecutor = new TxMysql2Executor(connection, { next: 1 });

    try {
      await connection.beginTransaction();
      const result = await fn(txExecutor);
      await connection.commit();
      return result;
    } catch (error) {
      await this.rollbackSafe(connection);
      throw error;
    } finally {
      connection.release();
    }
  }

  public async close(): Promise<void> {
    if (this.ownsPool) {
      await this.pool.end();
    }
  }

  private async rollbackSafe(connection: PoolConnection): Promise<void> {
    try {
      await connection.rollback();
    } catch {
      // Preserve the original error if rollback fails.
    }
  }
}
