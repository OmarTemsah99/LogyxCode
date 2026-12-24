import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type {
  SqliteExecutor,
  SqliteParam,
  SqliteRunResult,
} from './sqlite-executor.js';

export interface NodeSqliteExecutorOptions {
  readonly readOnly?: boolean;
  readonly timeout?: number;
}

function isInMemoryPath(filename: string): boolean {
  return (
    filename === ':memory:' ||
    filename.startsWith('file::memory:') ||
    filename.includes('mode=memory')
  );
}

function toSqlParams(params?: readonly SqliteParam[]): SQLInputValue[] {
  if (!params || params.length === 0) {
    return [];
  }
  return params.map((value) => value as SQLInputValue);
}

function normalizeRow<TRow>(row: unknown): TRow {
  if (row && typeof row === 'object') {
    return { ...(row as Record<string, unknown>) } as TRow;
  }
  return row as TRow;
}

export class NodeSqliteExecutor implements SqliteExecutor {
  private readonly db: DatabaseSync;
  private txDepth = 0;

  constructor(filename: string, options: NodeSqliteExecutorOptions = {}) {
    this.db = new DatabaseSync(filename, {
      readOnly: options.readOnly,
      timeout: options.timeout,
      enableForeignKeyConstraints: true,
    });
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (!isInMemoryPath(filename) && !options.readOnly) {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
  }

  public async query<TRow = Record<string, unknown>>(
    sql: string,
    params?: readonly SqliteParam[],
  ): Promise<TRow[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...toSqlParams(params));
    return rows.map((row) => normalizeRow<TRow>(row));
  }

  public async execute(
    sql: string,
    params?: readonly SqliteParam[],
  ): Promise<SqliteRunResult> {
    const stmt = this.db.prepare(sql);
    const info = stmt.run(...toSqlParams(params));
    return {
      changes: Number(info.changes),
      lastInsertRowid: info.lastInsertRowid,
    };
  }

  public async transaction<T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T> {
    const depth = this.txDepth;
    const savepoint = `sp_${depth}`;
    this.txDepth += 1;

    try {
      this.db.exec(depth === 0 ? 'BEGIN IMMEDIATE;' : `SAVEPOINT ${savepoint};`);
      const result = await fn(this);
      this.db.exec(depth === 0 ? 'COMMIT;' : `RELEASE SAVEPOINT ${savepoint};`);
      return result;
    } catch (error) {
      this.rollbackSafe(depth, savepoint);
      throw error;
    } finally {
      this.txDepth -= 1;
    }
  }

  public async close(): Promise<void> {
    this.db.close();
  }

  private rollbackSafe(depth: number, savepoint: string): void {
    try {
      if (depth === 0) {
        this.db.exec('ROLLBACK;');
        return;
      }
      this.db.exec(`ROLLBACK TO SAVEPOINT ${savepoint};`);
      this.db.exec(`RELEASE SAVEPOINT ${savepoint};`);
    } catch {
      // Ignore secondary rollback failure so the original error propagates.
    }
  }
}
