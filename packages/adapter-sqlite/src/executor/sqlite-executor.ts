export type SqliteParam = string | number | bigint | Uint8Array | null;

export interface SqliteRunResult {
  readonly changes: number;
  readonly lastInsertRowid?: number | bigint;
}

export interface SqliteExecutor {
  query<TRow = Record<string, unknown>>(
    sql: string,
    params?: readonly SqliteParam[],
  ): Promise<TRow[]>;
  execute(
    sql: string,
    params?: readonly SqliteParam[],
  ): Promise<SqliteRunResult>;
  transaction<T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}
