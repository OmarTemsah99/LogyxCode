import { describe, expect, it } from '@jest/globals';
import {
  TauriIpcSqliteExecutor,
  type TauriInvoke,
} from '../executor/tauri-ipc.executor.js';

interface RecordedCall {
  cmd: string;
  args?: Record<string, unknown>;
}

describe('TauriIpcSqliteExecutor', () => {
  it('serializes concurrent top-level transactions FIFO without overlapping begin', async () => {
    const calls: RecordedCall[] = [];
    let activeTx = 0;

    const invoke: TauriInvoke = async (cmd, args) => {
      calls.push({ cmd, ...(args ? { args } : {}) });
      if (cmd === 'sqlite_begin') {
        activeTx += 1;
        if (activeTx > 1) {
          throw new Error('SQLite error: cannot start a transaction within a transaction');
        }
        return undefined;
      }
      if (cmd === 'sqlite_commit' || cmd === 'sqlite_rollback') {
        activeTx -= 1;
        return undefined;
      }
      return { changes: 1, lastInsertRowid: 1 };
    };

    const executor = new TauriIpcSqliteExecutor(invoke);

    const [first, second] = await Promise.all([
      executor.transaction(async (tx) => {
        await tx.execute('INSERT INTO t VALUES (?);', ['one']);
        await new Promise((resolve) => setTimeout(resolve, 15));
        return 'first';
      }),
      executor.transaction(async (tx) => {
        await tx.execute('INSERT INTO t VALUES (?);', ['two']);
        return 'second';
      }),
    ]);

    expect(first).toBe('first');
    expect(second).toBe('second');
    expect(calls.map((c) => c.cmd)).toEqual([
      'sqlite_begin',
      'sqlite_execute',
      'sqlite_commit',
      'sqlite_begin',
      'sqlite_execute',
      'sqlite_commit',
    ]);
  });

  it('uses SAVEPOINT for nested transactions and rolls back only the inner savepoint on error', async () => {
    const calls: RecordedCall[] = [];
    const invoke: TauriInvoke = async (cmd, args) => {
      calls.push({ cmd, ...(args ? { args } : {}) });
      return cmd === 'sqlite_execute' ? { changes: 1, lastInsertRowid: 1 } : undefined;
    };

    const executor = new TauriIpcSqliteExecutor(invoke);

    const result = await executor.transaction(async (tx) => {
      await tx.execute('INSERT INTO items VALUES (?);', ['outer']);
      await tx.transaction(async (nested) => {
        await nested.execute('INSERT INTO items VALUES (?);', ['ok_inner']);
      });
      await expect(
        tx.transaction(async (nested) => {
          await nested.execute('INSERT INTO items VALUES (?);', ['fail_inner']);
          throw new Error('inner boom');
        }),
      ).rejects.toThrow('inner boom');
      return 'committed';
    });

    expect(result).toBe('committed');
    expect(
      calls.map((c) => (c.args?.sql ? `${c.cmd}:${String(c.args.sql)}` : c.cmd)),
    ).toEqual([
      'sqlite_begin',
      'sqlite_execute:INSERT INTO items VALUES (?);',
      'sqlite_execute:SAVEPOINT sp_1;',
      'sqlite_execute:INSERT INTO items VALUES (?);',
      'sqlite_execute:RELEASE SAVEPOINT sp_1;',
      'sqlite_execute:SAVEPOINT sp_1;',
      'sqlite_execute:INSERT INTO items VALUES (?);',
      'sqlite_execute:ROLLBACK TO SAVEPOINT sp_1;',
      'sqlite_execute:RELEASE SAVEPOINT sp_1;',
      'sqlite_commit',
    ]);
  });

  it('rolls back top-level transaction on error and releases the queue lock', async () => {
    const calls: string[] = [];
    const invoke: TauriInvoke = async (cmd) => {
      calls.push(cmd);
      return cmd === 'sqlite_execute' ? { changes: 1, lastInsertRowid: 1 } : undefined;
    };

    const executor = new TauriIpcSqliteExecutor(invoke);

    await expect(
      executor.transaction(async () => {
        throw new Error('outer boom');
      }),
    ).rejects.toThrow('outer boom');

    const ok = await executor.transaction(async (tx) => {
      await tx.execute('INSERT INTO items VALUES (?);', ['recovered']);
      return true;
    });

    expect(ok).toBe(true);
    expect(calls).toEqual([
      'sqlite_begin',
      'sqlite_rollback',
      'sqlite_begin',
      'sqlite_execute',
      'sqlite_commit',
    ]);
  });

  it('converts Uint8Array params into JSON byte arrays for query and execute', async () => {
    const captured: RecordedCall[] = [];
    const invoke: TauriInvoke = async (cmd, args) => {
      captured.push({ cmd, ...(args ? { args } : {}) });
      if (cmd === 'sqlite_query') {
        return [{ ok: 1 }];
      }
      return { changes: 1, lastInsertRowid: 7 };
    };

    const executor = new TauriIpcSqliteExecutor(invoke);
    const bytes = new Uint8Array([0, 127, 255]);

    await executor.execute('INSERT INTO blobs VALUES (?);', [bytes]);
    const rows = await executor.query<{ ok: number }>(
      'SELECT 1 AS ok WHERE data = ?;',
      [bytes],
    );

    expect(rows).toEqual([{ ok: 1 }]);
    expect(captured).toEqual([
      {
        cmd: 'sqlite_execute',
        args: { sql: 'INSERT INTO blobs VALUES (?);', params: [[0, 127, 255]] },
      },
      {
        cmd: 'sqlite_query',
        args: { sql: 'SELECT 1 AS ok WHERE data = ?;', params: [[0, 127, 255]] },
      },
    ]);
  });

  it('serializes sliced Uint8Array views using byteOffset and byteLength', async () => {
    const captured: RecordedCall[] = [];
    const invoke: TauriInvoke = async (cmd, args) => {
      captured.push({ cmd, ...(args ? { args } : {}) });
      return { changes: 1, lastInsertRowid: 8 };
    };

    const executor = new TauriIpcSqliteExecutor(invoke);
    const backing = new Uint8Array([10, 20, 30, 40]);
    const slice = backing.subarray(1, 3);

    await executor.execute('INSERT INTO blobs VALUES (?);', [slice]);

    expect(captured).toEqual([
      {
        cmd: 'sqlite_execute',
        args: { sql: 'INSERT INTO blobs VALUES (?);', params: [[20, 30]] },
      },
    ]);
  });
});
