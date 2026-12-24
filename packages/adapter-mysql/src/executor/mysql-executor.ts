export type MysqlParam = string | number | bigint | boolean | Uint8Array | null;

export interface MysqlRunResult {
  readonly changes: number;
  readonly insertId?: number;
}

export interface MysqlExecutor {
  query<TRow = Record<string, unknown>>(
    sql: string,
    params?: readonly MysqlParam[],
  ): Promise<TRow[]>;
  execute(
    sql: string,
    params?: readonly MysqlParam[],
  ): Promise<MysqlRunResult>;
  transaction<T>(fn: (tx: MysqlExecutor) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}
