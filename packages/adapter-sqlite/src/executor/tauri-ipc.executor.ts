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

export class TauriIpcSqliteExecutor implements SqliteExecutor {
  private txDepth = 0;

  constructor(private readonly invoke: TauriInvoke) {}

  public async query<TRow = Record<string, unknown>>(
    sql: string,
    params: readonly SqliteParam[] = [],
  ): Promise<TRow[]> {
    const result = await this.invoke('sqlite_query', { sql, params: [...params] });
    if (!Array.isArray(result)) {
      throw new Error('sqlite_query IPC command must return an array of rows');
    }
    return result as TRow[];
  }

  public async execute(
    sql: string,
    params: readonly SqliteParam[] = [],
  ): Promise<SqliteRunResult> {
    const result = await this.invoke('sqlite_execute', { sql, params: [...params] });
    return toRunResult(result);
  }

  public async transaction<T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T> {
    const depth = this.txDepth;
    const savepoint = `sp_${depth}`;
    this.txDepth += 1;

    try {
      await this.beginLevel(depth, savepoint);
      const result = await fn(this);
      await this.commitLevel(depth, savepoint);
      return result;
    } catch (error) {
      await this.rollbackSafe(depth, savepoint);
      throw error;
    } finally {
      this.txDepth -= 1;
    }
  }

  private async beginLevel(depth: number, savepoint: string): Promise<void> {
    if (depth === 0) {
      await this.invoke('sqlite_begin');
      return;
    }
    await this.execute(`SAVEPOINT ${savepoint};`);
  }

  private async commitLevel(depth: number, savepoint: string): Promise<void> {
    if (depth === 0) {
      await this.invoke('sqlite_commit');
      return;
    }
    await this.execute(`RELEASE SAVEPOINT ${savepoint};`);
  }

  private async rollbackSafe(depth: number, savepoint: string): Promise<void> {
    try {
      if (depth === 0) {
        await this.invoke('sqlite_rollback');
        return;
      }
      await this.execute(`ROLLBACK TO SAVEPOINT ${savepoint};`);
      await this.execute(`RELEASE SAVEPOINT ${savepoint};`);
    } catch {
      // Preserve the original transaction error.
    }
  }
}
