import type {
  SqliteExecutor,
  SqliteParam,
  SqliteRunResult,
} from './sqlite-executor.js';

export type TauriInvoke = (
  cmd: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

function toRunResult(value: unknown): SqliteRunResult {
  if (!value || typeof value !== 'object') {
    return { changes: 0 };
  }
  const rec = value as Record<string, unknown>;
  const changes = typeof rec.changes === 'number' ? rec.changes : Number(rec.changes ?? 0);
  const rawRowid = rec.lastInsertRowid;
  if (typeof rawRowid === 'number' || typeof rawRowid === 'bigint') {
    return { changes, lastInsertRowid: rawRowid };
  }
  return { changes };
}

function normalizeParams(params: readonly SqliteParam[]): unknown[] {
  return params.map((param) =>
    ArrayBuffer.isView(param)
      ? Array.from(new Uint8Array(param.buffer, param.byteOffset, param.byteLength))
      : param,
  );
}

export class TauriIpcSqliteExecutor implements SqliteExecutor {
  private txQueue: Promise<void> = Promise.resolve();

  constructor(private readonly invoke: TauriInvoke) {}

  public async query<TRow = Record<string, unknown>>(
    sql: string,
    params: readonly SqliteParam[] = [],
  ): Promise<TRow[]> {
    const result = await this.invoke('sqlite_query', {
      sql,
      params: normalizeParams(params),
    });
    if (!Array.isArray(result)) {
      throw new Error('sqlite_query IPC command must return an array of rows');
    }
    return result as TRow[];
  }

  public async execute(
    sql: string,
    params: readonly SqliteParam[] = [],
  ): Promise<SqliteRunResult> {
    const result = await this.invoke('sqlite_execute', {
      sql,
      params: normalizeParams(params),
    });
    return toRunResult(result);
  }

  public transaction<T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T> {
    const previous = this.txQueue;
    let release!: () => void;
    this.txQueue = new Promise<void>((resolve) => {
      release = resolve;
    });

    return previous
      .then(() => this.runTopLevelTransaction(fn))
      .finally(() => {
        release();
      });
  }

  private async runTopLevelTransaction<T>(
    fn: (tx: SqliteExecutor) => Promise<T>,
  ): Promise<T> {
    await this.invoke('sqlite_begin');
    try {
      const result = await fn(this.createScopedExecutor(1));
      await this.invoke('sqlite_commit');
      return result;
    } catch (error) {
      await this.rollbackTopLevelSafe();
      throw error;
    }
  }

  private createScopedExecutor(depth: number): SqliteExecutor {
    return {
      query: (sql, params) => this.query(sql, params),
      execute: (sql, params) => this.execute(sql, params),
      transaction: (fn) => this.runSavepointTransaction(depth, fn),
    };
  }

  private async runSavepointTransaction<T>(
    depth: number,
    fn: (tx: SqliteExecutor) => Promise<T>,
  ): Promise<T> {
    const savepoint = `sp_${depth}`;
    await this.execute(`SAVEPOINT ${savepoint};`);
    try {
      const result = await fn(this.createScopedExecutor(depth + 1));
      await this.execute(`RELEASE SAVEPOINT ${savepoint};`);
      return result;
    } catch (error) {
      await this.rollbackSavepointSafe(savepoint);
      throw error;
    }
  }

  private async rollbackTopLevelSafe(): Promise<void> {
    try {
      await this.invoke('sqlite_rollback');
    } catch {
      // Preserve the original transaction error.
    }
  }

  private async rollbackSavepointSafe(savepoint: string): Promise<void> {
    try {
      await this.execute(`ROLLBACK TO SAVEPOINT ${savepoint};`);
      await this.execute(`RELEASE SAVEPOINT ${savepoint};`);
    } catch {
      // Preserve the original transaction error.
    }
  }
}
