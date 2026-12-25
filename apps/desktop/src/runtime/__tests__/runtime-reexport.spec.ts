import { afterAll, describe, expect, it } from '@jest/globals';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import {
  DEFAULT_LOCAL_ORG_ID,
  DEFAULT_LOCAL_PROJECT_ID,
  DEFAULT_LOCAL_USER_ID,
  DesktopSyncController,
  DesktopVaultBridge,
  GraphQLSyncTransport,
  TauriBlobStorageAdapter,
  TauriKeychainStore,
  WebCryptoAesGcmAdapter,
  acquireSharedDesktopRuntime,
  createDesktopRuntime,
  getLocalSessionSnapshot,
  isTauriRuntime,
  resetSharedDesktopRuntimeForTests,
  type TauriIpcTransport,
} from '../index.js';

const TEST_MASTER_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function createMockTransport(): TauriIpcTransport {
  const keychain = new Map<string, string>([
    ['master-encryption-key', TEST_MASTER_KEY],
  ]);

  return {
    invoke: async (cmd, args = {}) => {
      if (cmd === 'keychain_get_or_create_master_key') {
        const account = String(args.account ?? 'master-encryption-key');
        return keychain.get(account) ?? TEST_MASTER_KEY;
      }
      if (cmd === 'keychain_get') {
        return keychain.get(String(args.account)) ?? null;
      }
      if (cmd === 'keychain_set') {
        keychain.set(String(args.account), String(args.secret));
        return undefined;
      }
      if (cmd === 'sqlite_info') {
        return { dbPath: ':memory:', journalMode: 'memory', foreignKeys: true };
      }
      throw new Error(`Unexpected IPC command: ${cmd}`);
    },
    listen: async () => () => undefined,
  };
}

describe('apps/desktop runtime re-export', () => {
  afterAll(async () => {
    await resetSharedDesktopRuntimeForTests();
  });

  it('re-exports core desktop runtime symbols from @logyx/desktop-runtime', () => {
    expect(typeof createDesktopRuntime).toBe('function');
    expect(typeof acquireSharedDesktopRuntime).toBe('function');
    expect(typeof resetSharedDesktopRuntimeForTests).toBe('function');
    expect(typeof getLocalSessionSnapshot).toBe('function');
    expect(typeof isTauriRuntime).toBe('function');
    expect(typeof DesktopSyncController).toBe('function');
    expect(typeof DesktopVaultBridge).toBe('function');
    expect(typeof GraphQLSyncTransport).toBe('function');
    expect(typeof TauriBlobStorageAdapter).toBe('function');
    expect(typeof TauriKeychainStore).toBe('function');
    expect(typeof WebCryptoAesGcmAdapter).toBe('function');
  });

  it('boots createDesktopRuntime over NodeSqliteExecutor and builds a local session snapshot', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const runtime = await createDesktopRuntime({
      executor,
      transport: createMockTransport(),
      deviceId: 'desktop-reexport-smoke',
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
    });

    try {
      expect(runtime.kernel.listPlugins()).toHaveLength(16);
      expect(runtime.workspaceId).toBe(DEFAULT_LOCAL_ORG_ID);
      expect(runtime.projectId).toBe(DEFAULT_LOCAL_PROJECT_ID);
      expect(runtime.userId).toBe(DEFAULT_LOCAL_USER_ID);
      expect(await runtime.sqliteInfo()).toEqual({
        dbPath: ':memory:',
        journalMode: 'memory',
        foreignKeys: true,
      });

      const session = getLocalSessionSnapshot(runtime);
      expect(session.user.id).toBe(DEFAULT_LOCAL_USER_ID);
      expect(session.session.activeOrganizationId).toBe(DEFAULT_LOCAL_ORG_ID);
      expect(session.session.id).toBe('local_session');
    } finally {
      await runtime.dispose();
      await executor.close();
    }
  });
});
