import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import type {
  ApplyBoardOpsResult,
  BoardElementEntity,
  DocumentEntity,
  SyncPullResult,
  SyncPushResult,
  ThoughtsBoardEntity,
  WorkspaceSearchResult,
} from '@logyx/core';
import {
  DEFAULT_LOCAL_ORG_ID,
  DEFAULT_LOCAL_PROJECT_ID,
  DEFAULT_LOCAL_USER_ID,
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  DESKTOP_SYNC_CONFIG_KEY,
  DESKTOP_SYNC_CONFIG_NAMESPACE,
  DESKTOP_SYNC_CONFIG_PLUGIN_ID,
  acquireSharedDesktopRuntime,
  createDesktopRuntime,
  getLocalSessionSnapshot,
  resetSharedDesktopRuntimeForTests,
  type DesktopRuntime,
} from '../desktop-runtime.js';
import {
  invokeStorageGetConfig,
  invokeStoragePickDirectory,
  invokeStorageSetDataDir,
  type TauriIpcTransport,
} from '../tauri-ipc.js';
import {
  isEncryptedJsonEnvelope,
  isEncryptedStringEnvelope,
} from '../tauri-keychain.adapter.js';

interface MockTauriHost {
  readonly rawSqlite: NodeSqliteExecutor;
  readonly transport: TauriIpcTransport;
  readonly blobs: Map<string, number[]>;
  readonly keychain: Map<string, string>;
}

const TEST_MASTER_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createMockTauriHost(dbPath: string): MockTauriHost {
  const rawSqlite = new NodeSqliteExecutor(dbPath);
  const blobs = new Map<string, number[]>();
  const keychain = new Map<string, string>([
    ['master-encryption-key', TEST_MASTER_KEY],
  ]);

  const transport: TauriIpcTransport = {
    invoke: async (cmd, rawArgs) => {
      const args = rawArgs ? jsonClone(rawArgs) : {};
      switch (cmd) {
        case 'sqlite_query': {
          const rows = await rawSqlite.query(
            String(args.sql),
            (args.params ?? []) as Array<string | number | boolean | null | Uint8Array>,
          );
          return jsonClone(rows);
        }
        case 'sqlite_execute': {
          const result = await rawSqlite.execute(
            String(args.sql),
            (args.params ?? []) as Array<string | number | boolean | null | Uint8Array>,
          );
          return jsonClone({
            changes: result.changes,
            lastInsertRowid:
              typeof result.lastInsertRowid === 'bigint'
                ? Number(result.lastInsertRowid)
                : (result.lastInsertRowid ?? 0),
          });
        }
        case 'sqlite_begin':
          await rawSqlite.execute('BEGIN IMMEDIATE;');
          return undefined;
        case 'sqlite_commit':
          await rawSqlite.execute('COMMIT;');
          return undefined;
        case 'sqlite_rollback':
          await rawSqlite.execute('ROLLBACK;');
          return undefined;
        case 'sqlite_info':
          return { dbPath, journalMode: 'wal', foreignKeys: true };
        case 'blob_put': {
          const key = `${String(args.bucket)}/${String(args.key)}`;
          const data = args.data as number[];
          blobs.set(key, data);
          return {
            bucket: args.bucket,
            key: args.key,
            size: data.length,
            url: `logyx-blob://${String(args.bucket)}/${String(args.key)}`,
          };
        }
        case 'blob_get':
          return blobs.get(`${String(args.bucket)}/${String(args.key)}`) ?? [];
        case 'blob_delete': {
          let deleted = 0;
          for (const item of (args.keys as string[]) ?? []) {
            if (blobs.delete(`${String(args.bucket)}/${item}`)) {
              deleted += 1;
            }
          }
          return { deleted };
        }
        case 'blob_exists':
          return blobs.has(`${String(args.bucket)}/${String(args.key)}`);
        case 'blob_info':
          return { rootDir: '/mock/blobs' };
        case 'keychain_set':
          keychain.set(String(args.account), String(args.secret));
          return undefined;
        case 'keychain_get':
          return keychain.get(String(args.account)) ?? null;
        case 'keychain_delete':
          return keychain.delete(String(args.account));
        case 'keychain_get_or_create_master_key': {
          const acct = String(args.account ?? 'master-encryption-key');
          if (!keychain.has(acct)) {
            keychain.set(acct, TEST_MASTER_KEY);
          }
          return keychain.get(acct);
        }
        case 'storage_get_config':
          return {
            dataDir: '/mock/data',
            defaultDataDir: '/mock/default',
            isCustomDataDir: true,
            dbPath: '/mock/data/.logyx/logyxcode.sqlite',
            blobsDir: '/mock/data/.logyx/blobs',
            vaultDir: '/mock/vault',
            workspaceMirrorEnabled: false,
          };
        case 'storage_set_workspace_mirror':
          return {
            vaultDir: args.enabled ? '/mock/data' : null,
            watching: args.enabled === true,
          };
        case 'vault_status':
          return { vaultDir: '/mock/data', watching: true };
        case 'vault_write_note':
          return {
            relativePath: `${String(args.relativeDir ?? '')}/${String(args.fileStem ?? args.title)}.md`.replace(/^\//, ''),
          };
        case 'vault_mirror_asset':
          return {
            relativePath: String(args.relativePath),
            bytes: (blobs.get(`${String(args.bucket)}/${String(args.key)}`) ?? []).length,
            skipped: false,
          };
        case 'vault_prune_stale':
          return { removedNotes: 0, removedAssets: 0 };
        case 'storage_pick_directory':
          return args.title === 'Cancel' ? null : '/mock/picked-dir';
        case 'storage_set_data_dir':
          return {
            dataDir:
              typeof args.newDataDir === 'string'
                ? args.newDataDir
                : '/mock/default',
            defaultDataDir: '/mock/default',
            isCustomDataDir: typeof args.newDataDir === 'string',
            dbPath: `${typeof args.newDataDir === 'string' ? args.newDataDir : '/mock/default'}/logyxcode.sqlite`,
            blobsDir: `${typeof args.newDataDir === 'string' ? args.newDataDir : '/mock/default'}/blobs`,
            migratedFiles: args.migrateExisting ? 3 : 0,
            openedExisting: false,
          };
        default:
          throw new Error(`Unhandled mock IPC command: ${cmd}`);
      }
    },
    listen: async () => () => undefined,
  };

  return { rawSqlite, transport, blobs, keychain };
}

function createCloudHubFetch(hub: DesktopRuntime): typeof fetch {
  return async (_input, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      query: string;
      variables: Record<string, unknown>;
    };

    if (body.query.includes('pushSyncMutations')) {
      const result = await hub.kernel.executeCommand<SyncPushResult>(
        'sync.push',
        body.variables.input,
        hub.actor,
      );
      return new Response(
        JSON.stringify({ data: { pushSyncMutations: result } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }

    if (body.query.includes('pullSyncChanges')) {
      const result = await hub.kernel.executeQuery<SyncPullResult>(
        'sync.pull',
        body.variables,
        hub.actor,
      );
      return new Response(
        JSON.stringify({ data: { pullSyncChanges: result } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }

    throw new Error(`Unexpected GraphQL query: ${body.query}`);
  };
}

const silentLogger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

describe('DesktopRuntime E2E over JSON-serialized Tauri IPC boundary', () => {
  let tmpDir: string;
  let hostA: MockTauriHost;
  let hostB: MockTauriHost;
  let hostHub: MockTauriHost;
  let deviceA: DesktopRuntime;
  let deviceB: DesktopRuntime;
  let hub: DesktopRuntime;

  beforeAll(async () => {
    tmpDir = mkdtempSync(path.join(tmpdir(), 'logyx-desktop-e2e-'));
    hostHub = createMockTauriHost(path.join(tmpDir, 'hub.db'));
    hub = await createDesktopRuntime({
      transport: hostHub.transport,
      deviceId: 'cloud-hub',
      logger: silentLogger,
    });

    const cloudFetch = createCloudHubFetch(hub);

    hostA = createMockTauriHost(path.join(tmpDir, 'device-a.db'));
    deviceA = await createDesktopRuntime({
      transport: hostA.transport,
      deviceId: 'desktop-a',
      fetchImpl: cloudFetch,
      logger: silentLogger,
    });

    hostB = createMockTauriHost(path.join(tmpDir, 'device-b.db'));
    deviceB = await createDesktopRuntime({
      transport: hostB.transport,
      deviceId: 'desktop-b',
      fetchImpl: cloudFetch,
      logger: silentLogger,
    });
  });

  afterEach(async () => {
    await resetSharedDesktopRuntimeForTests();
  });

  afterAll(async () => {
    await resetSharedDesktopRuntimeForTests();
    await deviceA?.dispose();
    await deviceB?.dispose();
    await hub?.dispose();
    await hostA?.rawSqlite.close();
    await hostB?.rawSqlite.close();
    await hostHub?.rawSqlite.close();
    if (tmpDir) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('boots all 17 first-party plugins (incl. workspace mirror hooks) and reports sqlite_info over IPC', async () => {
    const plugins = deviceA.kernel.listPlugins().map((plugin) => plugin.id);
    expect(plugins).toHaveLength(17);
    expect(plugins).toEqual(
      expect.arrayContaining([
        'core.uploads',
        'core.bookmarks',
        'core.documents',
        'core.users',
        'core.api-keys',
        'desktop.workspace-mirror',
        'core.organizations',
        'core.projects',
        'core.folders',
        'core.thoughts-board',
        'core.board-elements',
        'core.fokera',
        'core.thought-bubble',
        'core.kanban',
        'core.notifications',
        'core.search',
        'core.sync',
      ]),
    );
    expect(await deviceA.sqliteInfo()).toEqual({
      dbPath: path.join(tmpDir, 'device-a.db'),
      journalMode: 'wal',
      foreignKeys: true,
    });
  });

  it('returns a Better Auth-compatible local session snapshot', () => {
    const snapshot = getLocalSessionSnapshot(deviceA);
    expect(snapshot.user).toMatchObject({
      id: DEFAULT_LOCAL_USER_ID,
      name: 'Local Owner',
      email: 'local@logyxcode.desktop',
      emailVerified: true,
      image: null,
    });
    expect(snapshot.user.createdAt).toBeInstanceOf(Date);
    expect(snapshot.user.updatedAt).toBeInstanceOf(Date);
    expect(snapshot.session).toMatchObject({
      id: 'local_session',
      userId: DEFAULT_LOCAL_USER_ID,
      activeOrganizationId: DEFAULT_LOCAL_ORG_ID,
      token: 'local',
    });
    expect(snapshot.session.createdAt).toBeInstanceOf(Date);
    expect(snapshot.session.updatedAt).toBeInstanceOf(Date);
    expect(snapshot.session.expiresAt.getTime()).toBeGreaterThan(
      snapshot.session.createdAt.getTime(),
    );
  });

  it('deduplicates concurrent acquireSharedDesktopRuntime calls and resets on error', async () => {
    const failingHost = createMockTauriHost(path.join(tmpDir, 'shared-fail.db'));
    const failingTransport: TauriIpcTransport = {
      invoke: async (cmd, args) => {
        if (cmd === 'keychain_get_or_create_master_key') {
          throw new Error('Keychain unavailable');
        }
        return failingHost.transport.invoke(cmd, args);
      },
      listen: failingHost.transport.listen,
    };

    try {
      await expect(
        acquireSharedDesktopRuntime({
          transport: failingTransport,
          logger: silentLogger,
          pollIntervalMs: 60_000,
        }),
      ).rejects.toThrow('Keychain unavailable');
    } finally {
      await failingHost.rawSqlite.close();
    }

    const sharedHost = createMockTauriHost(path.join(tmpDir, 'shared-ok.db'));
    const listenSpy = jest.fn<TauriIpcTransport['listen']>(async () => () => undefined);
    const sharedTransport: TauriIpcTransport = {
      invoke: sharedHost.transport.invoke,
      listen: listenSpy,
    };

    try {
      const [first, second] = await Promise.all([
        acquireSharedDesktopRuntime({
          transport: sharedTransport,
          deviceId: 'shared-device',
          logger: silentLogger,
          pollIntervalMs: 60_000,
        }),
        acquireSharedDesktopRuntime({
          transport: sharedTransport,
          deviceId: 'shared-device-ignored',
          logger: silentLogger,
          pollIntervalMs: 60_000,
        }),
      ]);

      expect(first).toBe(second);
      expect(first.deviceId).toBe('shared-device');
      expect(listenSpy).toHaveBeenCalledTimes(2);
      expect(first.syncController.getState().running).toBe(false);
      expect(first.syncController.getState().status).toBe('idle');

      await first.keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, 'linked-token');
      await first.saveSyncConfig({
        cloudWorkspaceId: 'cloud_linked_1',
        autoSyncEnabled: true,
      });
      await resetSharedDesktopRuntimeForTests();
      expect(first.syncController.getState().running).toBe(false);

      const third = await acquireSharedDesktopRuntime({
        transport: sharedTransport,
        deviceId: 'shared-device-restarted',
        logger: silentLogger,
        pollIntervalMs: 60_000,
      });
      expect(third).not.toBe(first);
      expect(third.deviceId).toBe('shared-device-restarted');
      expect(third.syncController.getState().running).toBe(true);
      expect(listenSpy).toHaveBeenCalledTimes(4);
    } finally {
      await resetSharedDesktopRuntimeForTests();
      await sharedHost.rawSqlite.close();
    }
  });

  it('does not read device ID or sync token from keychain when unlinked', async () => {
    const unlinkedHost = createMockTauriHost(path.join(tmpDir, 'unlinked-keychain.db'));
    const requestedAccounts: string[] = [];
    const spyingTransport: TauriIpcTransport = {
      invoke: async (cmd, args) => {
        if (cmd === 'keychain_get' && args && typeof args === 'object' && 'account' in args) {
          requestedAccounts.push(String((args as { account: unknown }).account));
        }
        return unlinkedHost.transport.invoke(cmd, args);
      },
      listen: unlinkedHost.transport.listen,
    };

    try {
      const rt = await acquireSharedDesktopRuntime({
        transport: spyingTransport,
        logger: silentLogger,
        pollIntervalMs: 60_000,
      });
      expect(rt.deviceId.startsWith('desktop-')).toBe(true);
      expect(requestedAccounts).not.toContain('desktop-device-id');
      expect(requestedAccounts).not.toContain(DEFAULT_SYNC_TOKEN_ACCOUNT);
    } finally {
      await resetSharedDesktopRuntimeForTests();
      await unlinkedHost.rawSqlite.close();
    }
  });

  it('encrypts documents at rest, decrypts reads, and indexes titles in FTS5', async () => {
    const secretText = 'Top secret desktop blueprint content';
    const created = await deviceA.kernel.executeCommand<DocumentEntity>(
      'documents.create',
      {
        name: 'Desktop Blueprint Specification',
        rawContent: secretText,
        projectId: DEFAULT_LOCAL_PROJECT_ID,
      },
      deviceA.actor,
    );

    const rawRows = await hostA.rawSqlite.query<{
      rawContent: string | null;
      content: string | null;
    }>('SELECT "rawContent", "content" FROM "Document" WHERE "id" = ?', [created.id]);
    expect(rawRows).toHaveLength(1);
    expect(isEncryptedStringEnvelope(rawRows[0]?.rawContent)).toBe(true);
    expect(rawRows[0]?.rawContent).not.toContain(secretText);
    expect(isEncryptedJsonEnvelope(JSON.parse(rawRows[0]?.content ?? '{}'))).toBe(true);

    const readBack = await deviceA.kernel.executeQuery<DocumentEntity>(
      'documents.findOne',
      { id: created.id },
      deviceA.actor,
    );
    expect(readBack.rawContent).toBe(secretText);

    const hits = await deviceA.kernel.executeQuery<WorkspaceSearchResult[]>(
      'search.workspace',
      {
        query: 'Blueprint',
        workspaceId: DEFAULT_LOCAL_ORG_ID,
        type: 'document',
        limit: 10,
      },
      deviceA.actor,
    );
    expect(hits.some((hit) => hit.id === created.id)).toBe(true);
  });

  it('encrypts and decrypts board elements through WebCryptoAesGcmAdapter', async () => {
    const board = await deviceA.kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreateTeam',
      { projectId: DEFAULT_LOCAL_PROJECT_ID },
      deviceA.actor,
    );

    const applied = await deviceA.kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        ops: [
          {
            id: 'elem_secret_1',
            type: 'card',
            index: 'a0',
            data: { title: 'Confidential Node', text: 'Encrypted canvas body', x: 10, y: 20 },
            version: 1,
            versionNonce: 101,
            isDeleted: false,
          },
        ],
      },
      deviceA.actor,
    );
    expect(applied.accepted).toHaveLength(1);

    const rawElements = await hostA.rawSqlite.query<{ data: string }>(
      'SELECT "data" FROM "BoardElement" WHERE "id" = ?',
      ['elem_secret_1'],
    );
    const parsedRaw = JSON.parse(rawElements[0]?.data ?? '{}') as unknown;
    expect(isEncryptedJsonEnvelope(parsedRaw)).toBe(true);
    expect(rawElements[0]?.data).not.toContain('Confidential Node');

    const listed = await deviceA.kernel.executeQuery<BoardElementEntity[]>(
      'boardElements.list',
      { boardId: board.id },
      deviceA.actor,
    );
    const elem = listed.find((item) => item.id === 'elem_secret_1');
    expect(elem?.data.title).toBe('Confidential Node');
  });

  it('roundtrips native blobs via mock Tauri IPC', async () => {
    const payload = new TextEncoder().encode('hello logyx native blob');
    const stored = await deviceA.blobs.putObjectWithResult(
      'attachments',
      `${DEFAULT_LOCAL_USER_ID}/note.txt`,
      payload,
      'text/plain',
    );
    expect(stored.url).toBe(`logyx-blob://attachments/${DEFAULT_LOCAL_USER_ID}/note.txt`);
    expect(await deviceA.blobs.exists('attachments', `${DEFAULT_LOCAL_USER_ID}/note.txt`)).toBe(
      true,
    );
    const fetched = await deviceA.blobs.downloadObject(
      'attachments',
      `${DEFAULT_LOCAL_USER_ID}/note.txt`,
    );
    expect(new TextDecoder().decode(fetched)).toBe('hello logyx native blob');
    await deviceA.blobs.deleteObjects('attachments', [`${DEFAULT_LOCAL_USER_ID}/note.txt`]);
    expect(await deviceA.blobs.exists('attachments', `${DEFAULT_LOCAL_USER_ID}/note.txt`)).toBe(
      false,
    );
  });

  it('replicates changes across two desktop devices via GraphQLSyncTransport + SyncReplicator', async () => {
    const docOnA = await deviceA.kernel.executeCommand<DocumentEntity>(
      'documents.create',
      {
        name: 'Synced Across Devices',
        rawContent: 'Created offline on Device A',
        projectId: DEFAULT_LOCAL_PROJECT_ID,
      },
      deviceA.actor,
    );

    const pushSyncA = await deviceA.syncController.syncNow();
    expect(pushSyncA.failedCount).toBe(0);
    expect(pushSyncA.pushedCount).toBeGreaterThanOrEqual(1);
    expect(await deviceA.persistence.outbox.countPending(DEFAULT_LOCAL_ORG_ID)).toBe(0);

    const pullSyncB = await deviceB.syncController.syncNow();
    expect(pullSyncB.failedCount).toBe(0);
    expect(pullSyncB.appliedCount).toBeGreaterThanOrEqual(1);

    const docOnB = await deviceB.kernel.executeQuery<DocumentEntity>(
      'documents.findOne',
      { id: docOnA.id },
      deviceB.actor,
    );
    expect(docOnB.name).toBe('Synced Across Devices');
    expect(docOnB.rawContent).toBe('Created offline on Device A');
  });

  it('wraps storage config IPC commands and validates invalid payloads', async () => {
    expect(await deviceA.storageConfig()).toEqual({
      dataDir: '/mock/data',
      defaultDataDir: '/mock/default',
      isCustomDataDir: true,
      dbPath: '/mock/data/.logyx/logyxcode.sqlite',
      blobsDir: '/mock/data/.logyx/blobs',
      vaultDir: '/mock/vault',
      workspaceMirrorEnabled: false,
      mcpEnabled: false,
      mcpPort: 47321,
    });
    expect(await deviceA.pickDirectory('Choose Folder', '/mock')).toBe(
      '/mock/picked-dir',
    );
    expect(await deviceA.pickDirectory('Cancel')).toBeNull();
    expect(await deviceA.setDataDir('/custom/dir', true)).toEqual({
      dataDir: '/custom/dir',
      defaultDataDir: '/mock/default',
      isCustomDataDir: true,
      dbPath: '/custom/dir/logyxcode.sqlite',
      blobsDir: '/custom/dir/blobs',
      migratedFiles: 3,
      openedExisting: false,
    });
    expect(await deviceA.setDataDir(null, false)).toMatchObject({
      dataDir: '/mock/default',
      isCustomDataDir: false,
      migratedFiles: 0,
    });

    const badInvoke = async () => 'invalid';
    const badPickInvoke = async () => 123;
    await expect(invokeStorageGetConfig(badInvoke)).rejects.toThrow(
      'invalid payload',
    );
    await expect(invokeStoragePickDirectory(badPickInvoke)).rejects.toThrow(
      'string or null',
    );
    await expect(
      invokeStorageSetDataDir(badInvoke, { newDataDir: '/x' }),
    ).rejects.toThrow('invalid payload');
  });

  it('completes sign-in -> link -> sync -> disconnect without storing bearer tokens in pluginRecords', async () => {
    const cloudHost = createMockTauriHost(path.join(tmpDir, 'cloud-flow.db'));
    const capturedAuthHeaders: Array<string | null> = [];
    const seenSyncWorkspaces: string[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      if (url.endsWith('/api/auth/sign-in/email')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'cloud_u_1',
              name: 'Cloud User',
              email: 'cloud@example.com',
              image: null,
            },
          }),
          {
            status: 200,
            headers: {
              'content-type': 'application/json',
              'set-auth-token': 'tok_super_secret',
            },
          },
        );
      }
      capturedAuthHeaders.push(headers.get('authorization'));
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        query: string;
        variables?: Record<string, unknown>;
      };
      if (body.query.includes('GetMyOrganizations')) {
        return new Response(
          JSON.stringify({
            data: {
              myOrganizations: [
                {
                  id: 'cloud_org_1',
                  name: 'Cloud Org',
                  slug: 'cloud-org',
                  logo: null,
                },
              ],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('ExportWorkspaceSnapshot')) {
        return new Response(
          JSON.stringify({
            data: {
              exportWorkspaceSnapshot: {
                projects: [],
                folders: [],
                documents: [],
                bookmarks: [],
                thoughtsBoards: [],
                thoughtBubbles: [],
                fokeras: [],
                boardElements: [],
                kanbanColumns: [],
                kanbanTickets: [],
                pluginRecords: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('claimLocalWorkspace')) {
        return new Response(
          JSON.stringify({
            data: {
              claimLocalWorkspace: {
                localWorkspaceId: DEFAULT_LOCAL_ORG_ID,
                cloudWorkspaceId: 'cloud_org_1',
                localUserId: DEFAULT_LOCAL_USER_ID,
                cloudUserId: 'cloud_u_1',
                deviceId: 'flow-device',
                cursorSeq: 3,
                remappedCounts: { documents: 1 },
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pushSyncMutations')) {
        const inputPayload = body.variables?.input as { workspaceId: string };
        seenSyncWorkspaces.push(`push:${inputPayload.workspaceId}`);
        return new Response(
          JSON.stringify({
            data: {
              pushSyncMutations: {
                workspaceId: inputPayload.workspaceId,
                deviceId: 'flow-device',
                cursorSeq: 4,
                results: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pullSyncChanges')) {
        seenSyncWorkspaces.push(`pull:${String(body.variables?.workspaceId)}`);
        return new Response(
          JSON.stringify({
            data: {
              pullSyncChanges: {
                workspaceId: String(body.variables?.workspaceId),
                deviceId: 'flow-device',
                nextSeq: 4,
                hasMore: false,
                changes: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    };

    const flowRuntime = await createDesktopRuntime({
      transport: cloudHost.transport,
      deviceId: 'flow-device',
      fetchImpl: mockFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      await expect(
        flowRuntime.linkCloudWorkspace('cloud_org_1'),
      ).rejects.toThrow('Please sign in');

      const signInRes = await flowRuntime.signInAndLoadCloudWorkspaces({
        serverUrl: 'https://selfhosted.example.com/',
        email: 'cloud@example.com',
        password: 'pw',
      });
      expect(signInRes.graphqlEndpoint).toBe(
        'https://selfhosted.example.com/graphql',
      );
      expect(signInRes.workspaces).toHaveLength(1);
      expect(cloudHost.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT)).toBe(
        'tok_super_secret',
      );
      expect(flowRuntime.syncController.getState().running).toBe(false);
      expect(flowRuntime.syncController.getState().status).toBe('idle');

      const storedRecord =
        await flowRuntime.persistence.repositories.pluginRecords.get({
          workspaceId: DEFAULT_LOCAL_ORG_ID,
          pluginId: DESKTOP_SYNC_CONFIG_PLUGIN_ID,
          namespace: DESKTOP_SYNC_CONFIG_NAMESPACE,
          key: DESKTOP_SYNC_CONFIG_KEY,
        });
      expect(JSON.stringify(storedRecord?.value)).not.toContain(
        'tok_super_secret',
      );
      expect(storedRecord?.value).toEqual({
        serverUrl: 'https://selfhosted.example.com/graphql',
        cloudWorkspaceId: null,
        cloudWorkspaceName: null,
        cloudWorkspaceLogo: null,
        autoSyncEnabled: false,
        accountUserId: 'cloud_u_1',
        accountEmail: 'cloud@example.com',
        accountName: 'Cloud User',
        accountImage: null,
        cachedCloudPlan: null,
        uploadsBackfilledForWorkspaceId: null,
      });

      await expect(flowRuntime.linkCloudWorkspace('  ')).rejects.toThrow(
        'required',
      );
      await flowRuntime.kernel.executeCommand(
        'documents.create',
        {
          name: 'Offline Local Note',
          rawContent: 'Authored before linking',
          projectId: DEFAULT_LOCAL_PROJECT_ID,
        },
        flowRuntime.actor,
      );
      const linked = await flowRuntime.linkCloudWorkspace('cloud_org_1');
      expect(linked.claim.cloudWorkspaceId).toBe('cloud_org_1');
      expect(linked.sync.failedCount).toBe(0);
      expect(flowRuntime.syncController.getState().running).toBe(true);
      expect(capturedAuthHeaders).toContain('Bearer tok_super_secret');
      expect(seenSyncWorkspaces).toContain('pull:cloud_org_1');

      await flowRuntime.disconnectCloudSync();
      expect(cloudHost.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT)).toBeUndefined();
      expect(flowRuntime.syncController.getState()).toMatchObject({
        running: false,
        status: 'idle',
        consecutiveFailures: 0,
        lastError: null,
      });
      expect(await flowRuntime.getSyncConfig()).toEqual({
        serverUrl: 'https://selfhosted.example.com/graphql',
        cloudWorkspaceId: null,
        cloudWorkspaceName: null,
        cloudWorkspaceLogo: null,
        autoSyncEnabled: false,
        accountUserId: null,
        accountEmail: null,
        accountName: null,
        accountImage: null,
        cachedCloudPlan: null,
        uploadsBackfilledForWorkspaceId: null,
      });
    } finally {
      await flowRuntime.dispose();
      await cloudHost.rawSqlite.close();
    }
  });

  it('connects with API key without persisting secret in pluginRecords and pulls unknown cloud authors into SQLite with FK ON', async () => {
    const apiHost = createMockTauriHost(path.join(tmpDir, 'api-key-flow.db'));
    const remoteMockFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        query: string;
        variables?: Record<string, unknown>;
      };
      if (body.query.includes('ConnectWithApiKey')) {
        return new Response(
          JSON.stringify({
            data: {
              me: {
                id: 'cloud_gh_user',
                email: 'gh@example.com',
                name: 'GitHub User',
                image: null,
              },
              myOrganizations: [
                {
                  id: 'cloud_org_gh',
                  name: 'GH Workspace',
                  slug: 'gh-ws',
                  logo: null,
                },
              ],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('GetMyOrganizations')) {
        return new Response(
          JSON.stringify({
            data: {
              myOrganizations: [
                {
                  id: 'cloud_org_gh',
                  name: 'GH Workspace',
                  slug: 'gh-ws',
                  logo: null,
                },
              ],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('ExportWorkspaceSnapshot')) {
        return new Response(
          JSON.stringify({
            data: {
              exportWorkspaceSnapshot: {
                projects: [],
                folders: [],
                documents: [],
                bookmarks: [],
                thoughtsBoards: [],
                thoughtBubbles: [],
                fokeras: [],
                boardElements: [],
                kanbanColumns: [],
                kanbanTickets: [],
                pluginRecords: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('claimLocalWorkspace')) {
        return new Response(
          JSON.stringify({
            data: {
              claimLocalWorkspace: {
                localWorkspaceId: DEFAULT_LOCAL_ORG_ID,
                cloudWorkspaceId: 'cloud_org_gh',
                localUserId: DEFAULT_LOCAL_USER_ID,
                cloudUserId: 'cloud_gh_user',
                deviceId: 'api-key-device',
                cursorSeq: 0,
                remappedCounts: {},
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pushSyncMutations')) {
        return new Response(
          JSON.stringify({
            data: {
              pushSyncMutations: {
                workspaceId: 'cloud_org_gh',
                deviceId: 'api-key-device',
                cursorSeq: 1,
                results: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pullSyncChanges')) {
        return new Response(
          JSON.stringify({
            data: {
              pullSyncChanges: {
                workspaceId: 'cloud_org_gh',
                deviceId: 'api-key-device',
                nextSeq: 1,
                hasMore: false,
                changes: [
                  {
                    id: 'chg_remote_author',
                    workspaceId: 'cloud_org_gh',
                    seq: 1,
                    entityType: 'document',
                    entityId: 'doc_from_web_author',
                    operation: 'upsert',
                    payload: {
                      id: 'doc_from_web_author',
                      projectId: DEFAULT_LOCAL_PROJECT_ID,
                      name: 'Web Authored Note',
                      authorId: 'cloud_author_99',
                      rawContent: 'Authored on web',
                    },
                    mutationId: 'mut_remote_author',
                    deviceId: 'web_client',
                    actorId: 'cloud_author_99',
                    baseVersion: null,
                    serverVersion: 1,
                    createdAt: new Date().toISOString(),
                  },
                ],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected query: ${body.query}`);
    };

    const rt = await createDesktopRuntime({
      transport: apiHost.transport,
      deviceId: 'api-key-device',
      fetchImpl: remoteMockFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      const connectRes = await rt.connectWithApiKeyAndLoadWorkspaces({
        serverUrl: 'https://api.logyxcode.dev',
        apiKey: 'lyx_live_gh_secret',
      });
      expect(connectRes.user.email).toBe('gh@example.com');
      expect(connectRes.workspaces).toHaveLength(1);
      expect(apiHost.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT)).toBe(
        'lyx_live_gh_secret',
      );

      const storedRecord = await rt.persistence.repositories.pluginRecords.get({
        workspaceId: DEFAULT_LOCAL_ORG_ID,
        pluginId: DESKTOP_SYNC_CONFIG_PLUGIN_ID,
        namespace: DESKTOP_SYNC_CONFIG_NAMESPACE,
        key: DESKTOP_SYNC_CONFIG_KEY,
      });
      expect(JSON.stringify(storedRecord?.value)).not.toContain(
        'lyx_live_gh_secret',
      );

      const loaded = await rt.loadCloudWorkspaces();
      expect(loaded).toEqual([
        { id: 'cloud_org_gh', name: 'GH Workspace', slug: 'gh-ws', logo: null },
      ]);

      const linked = await rt.linkCloudWorkspace('cloud_org_gh');
      expect(linked.sync.appliedCount).toBe(1);

      const pulledDoc = await rt.kernel.executeQuery<DocumentEntity>(
        'documents.findOne',
        { id: 'doc_from_web_author' },
        rt.actor,
      );
      expect(pulledDoc.name).toBe('Web Authored Note');
      expect(pulledDoc.authorId).toBe('cloud_author_99');

      const stubUsers = await apiHost.rawSqlite.query<{
        id: string;
        email: string;
      }>('SELECT "id", "email" FROM "User" WHERE "id" = ?', ['cloud_author_99']);
      expect(stubUsers).toEqual([
        {
          id: 'cloud_author_99',
          email: 'cloud_author_99@synced.logyxcode.local',
        },
      ]);

      await rt.disconnectCloudSync();
      expect(apiHost.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT)).toBeUndefined();
    } finally {
      await rt.dispose();
      await apiHost.rawSqlite.close();
    }
  });

  it('skips claiming empty placeholder, imports and re-encrypts cloud snapshot, and switches local account/workspace identity', async () => {
    const snapHost = createMockTauriHost(path.join(tmpDir, 'snapshot-link.db'));
    let claimCalled = false;

    const cloudFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        query: string;
      };
      if (body.query.includes('ConnectWithApiKey')) {
        return new Response(
          JSON.stringify({
            data: {
              me: {
                id: 'cloud_omar',
                email: 'omar@logyxcode.dev',
                name: 'Omar Temsah',
                image: 'https://cdn.logyxcode.dev/omar.png',
              },
              myOrganizations: [
                {
                  id: 'org_real_cloud',
                  name: 'Logyx Engineering',
                  slug: 'logyx-eng',
                  logo: 'https://cdn.logyxcode.dev/org.png',
                },
              ],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('claimLocalWorkspace')) {
        claimCalled = true;
        throw new Error('Should not claim untouched empty Desktop Project');
      }
      if (body.query.includes('ExportWorkspaceSnapshot')) {
        return new Response(
          JSON.stringify({
            data: {
              exportWorkspaceSnapshot: {
                projects: [
                  {
                    id: 'proj_cloud_1',
                    name: 'Production Roadmap',
                    authorId: 'cloud_teammate',
                    position: 0,
                  },
                ],
                folders: [
                  {
                    id: 'fold_cloud_1',
                    name: 'Specs',
                    projectId: 'proj_cloud_1',
                    parentId: null,
                    authorId: 'cloud_teammate',
                  },
                ],
                documents: [
                  {
                    id: 'doc_cloud_roadmap',
                    name: 'Q1 Plan',
                    projectId: 'proj_cloud_1',
                    folderId: 'fold_cloud_1',
                    authorId: 'cloud_teammate',
                    rawContent: 'Plaintext cloud markdown',
                    content: [{ id: 'b1', type: 'paragraph' }],
                  },
                ],
                bookmarks: [],
                thoughtsBoards: [
                  {
                    id: 'tb_cloud_1',
                    type: 'TEAM',
                    projectId: 'proj_cloud_1',
                    isPublic: false,
                    seq: 1,
                    engineVersion: 2,
                  },
                ],
                thoughtBubbles: [],
                fokeras: [],
                boardElements: [
                  {
                    id: 'be_cloud_1',
                    thoughtsBoardId: 'tb_cloud_1',
                    type: 'card',
                    parentId: null,
                    index: 'a0',
                    data: { title: 'Cloud Card' },
                    version: 1,
                    versionNonce: 1,
                    seq: 1,
                    isDeleted: false,
                    createdById: 'cloud_teammate',
                  },
                ],
                kanbanColumns: [],
                kanbanTickets: [],
                pluginRecords: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pushSyncMutations')) {
        return new Response(
          JSON.stringify({
            data: {
              pushSyncMutations: {
                workspaceId: 'org_real_cloud',
                deviceId: 'snap-device',
                cursorSeq: 0,
                results: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pullSyncChanges')) {
        return new Response(
          JSON.stringify({
            data: {
              pullSyncChanges: {
                workspaceId: 'org_real_cloud',
                deviceId: 'snap-device',
                nextSeq: 0,
                hasMore: false,
                changes: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected query: ${body.query}`);
    };

    const rt = await createDesktopRuntime({
      transport: snapHost.transport,
      deviceId: 'snap-device',
      fetchImpl: cloudFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      const connectRes = await rt.connectWithApiKeyAndLoadWorkspaces({
        serverUrl: 'https://api.logyxcode.dev',
        apiKey: 'lyx_live_snap_key',
      });
      const linked = await rt.linkCloudWorkspace('org_real_cloud', {
        autoSync: false,
        workspace: connectRes.workspaces[0],
      });

      expect(claimCalled).toBe(false);
      expect(linked.importedCount).toBe(5);

      const projects = await rt.persistence.repositories.projects.list({
        organizationId: DEFAULT_LOCAL_ORG_ID,
        includeDeleted: false,
      });
      expect(projects.map((p) => p.name)).toEqual(['Production Roadmap']);

      const rawDocRows = await snapHost.rawSqlite.query<{
        rawContent: string | null;
      }>('SELECT "rawContent" FROM "Document" WHERE "id" = ?', [
        'doc_cloud_roadmap',
      ]);
      expect(isEncryptedStringEnvelope(rawDocRows[0]?.rawContent)).toBe(true);

      const doc = await rt.kernel.executeQuery<DocumentEntity>(
        'documents.findOne',
        { id: 'doc_cloud_roadmap' },
        rt.actor,
      );
      expect(doc.rawContent).toBe('Plaintext cloud markdown');

      const elements = await rt.kernel.executeQuery<BoardElementEntity[]>(
        'boardElements.list',
        { boardId: 'tb_cloud_1' },
        rt.actor,
      );
      expect(elements[0]?.data).toEqual({ title: 'Cloud Card' });

      const user = await rt.persistence.repositories.users.findById(
        DEFAULT_LOCAL_USER_ID,
      );
      expect(user).toMatchObject({
        name: 'Omar Temsah',
        email: 'omar@logyxcode.dev',
        image: 'https://cdn.logyxcode.dev/omar.png',
      });
      expect(rt.actor.name).toBe('Omar Temsah');
      expect(rt.actor.email).toBe('omar@logyxcode.dev');

      const org = await rt.persistence.repositories.organizations.findById(
        DEFAULT_LOCAL_ORG_ID,
      );
      expect(org).toMatchObject({
        name: 'Logyx Engineering',
        logo: 'https://cdn.logyxcode.dev/org.png',
      });
    } finally {
      await rt.dispose();
      await snapHost.rawSqlite.close();
    }
  });

  it('fetches, caches, and falls back for getRemoteCloudPlanStatus only on managed LogyxCode Cloud hosts', async () => {
    const planHost = createMockTauriHost(path.join(tmpDir, 'cloud-plan.db'));
    let shouldFail = false;
    const founderPlan = {
      workspaceId: 'org_cloud_founder',
      tier: 'PRO',
      isFounderUnlimited: true,
      isTrialActive: false,
      trialDaysRemaining: 0,
      trialEndsAt: null,
      maxProjects: 1_000_000,
      maxDocuments: 1_000_000,
      maxCanvasElements: 1_000_000,
      mcpWriteEnabled: true,
    };
    const mockFetch: typeof fetch = async (_input, init) => {
      if (shouldFail) {
        throw new TypeError('offline');
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { query: string };
      if (body.query.includes('GetRemoteWorkspacePlanStatus')) {
        return new Response(
          JSON.stringify({ data: { workspacePlanStatus: founderPlan } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected query: ${body.query}`);
    };

    const rt = await createDesktopRuntime({
      transport: planHost.transport,
      deviceId: 'plan-device',
      fetchImpl: mockFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      expect(await rt.getRemoteCloudPlanStatus()).toBeNull();

      await rt.keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, 'tok_plan_test');
      await rt.saveSyncConfig({
        serverUrl: 'http://localhost:8000/graphql',
        cloudWorkspaceId: 'org_self_hosted',
      });
      expect(await rt.getRemoteCloudPlanStatus()).toBeNull();

      await rt.saveSyncConfig({
        serverUrl: 'https://api.logyxcode.dev/graphql',
        cloudWorkspaceId: 'org_cloud_founder',
      });
      expect(await rt.getRemoteCloudPlanStatus()).toEqual(founderPlan);
      expect((await rt.getSyncConfig()).cachedCloudPlan).toEqual(founderPlan);

      shouldFail = true;
      expect(await rt.getRemoteCloudPlanStatus()).toEqual(founderPlan);

      await rt.disconnectCloudSync();
      expect((await rt.getSyncConfig()).cachedCloudPlan).toBeNull();
      expect(await rt.getRemoteCloudPlanStatus()).toBeNull();
    } finally {
      await rt.dispose();
      await planHost.rawSqlite.close();
    }
  });

  it('syncs snapshot uploads, backfills existing linked workspaces without clobbering local docs, and pushes local blobs outbound', async () => {
    const mediaHost = createMockTauriHost(path.join(tmpDir, 'media-sync.db'));
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const remoteBase = 'https://storage.test/object/public';
    const uploadedPuts: Array<{ url: string; contentType: string; bytes: Uint8Array }> = [];
    const pushedMutationsLog: Array<{ entityType: string; entityId: string; payload: Record<string, unknown> }> = [];
    let snapshotIncludesSecondUpload = false;

    const mediaFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url === `${remoteBase}/attachments/u_cloud/1314645.jpg`) {
        return new Response(jpgBytes, {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      }
      if (url === `${remoteBase}/editor-uploads/u_cloud/download.png`) {
        return new Response(pngBytes, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      if (url === `${remoteBase}/attachments/u_cloud/ticket-shot.png`) {
        return new Response(pngBytes, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      if (method === 'PUT' && url.startsWith('https://upload.signed.test/')) {
        const bodyBlob = init?.body as Blob;
        const ab = await bodyBlob.arrayBuffer();
        const hdrs = new Headers(init?.headers);
        uploadedPuts.push({
          url,
          contentType: hdrs.get('content-type') ?? '',
          bytes: new Uint8Array(ab),
        });
        return new Response('ok', { status: 200 });
      }

      const body = JSON.parse(String(init?.body ?? '{}')) as {
        query: string;
        variables?: Record<string, unknown>;
      };
      if (body.query.includes('ConnectWithApiKey')) {
        return new Response(
          JSON.stringify({
            data: {
              me: { id: 'u_cloud', email: 'media@logyxcode.dev', name: 'Media User', image: null },
              myOrganizations: [{ id: 'org_media', name: 'Media WS', slug: 'media-ws', logo: null }],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('ExportWorkspaceSnapshot')) {
        const uploads: Array<Record<string, unknown>> = [
          {
            id: 'up_jpg',
            key: 'u_cloud/1314645.jpg',
            url: `${remoteBase}/attachments/u_cloud/1314645.jpg`,
            filename: '1314645.jpg',
            mimeType: 'image/jpeg',
            size: jpgBytes.byteLength,
            type: 'IMAGE',
            context: 'DOCUMENT_ATTACHMENT',
            uploadedBy: 'u_cloud',
            projectId: 'proj_media',
          },
          {
            id: 'up_inline',
            key: 'u_cloud/download.png',
            url: `${remoteBase}/editor-uploads/u_cloud/download.png`,
            filename: 'download.png',
            mimeType: 'image/png',
            size: pngBytes.byteLength,
            type: 'IMAGE',
            context: 'EDITOR_INLINE',
            uploadedBy: 'u_cloud',
            projectId: 'proj_media',
            documentId: 'doc_media',
          },
        ];
        if (snapshotIncludesSecondUpload) {
          uploads.push({
            id: 'up_backfill',
            key: 'u_cloud/ticket-shot.png',
            url: `${remoteBase}/attachments/u_cloud/ticket-shot.png`,
            filename: 'ticket-shot.png',
            mimeType: 'image/png',
            size: pngBytes.byteLength,
            type: 'IMAGE',
            context: 'DOCUMENT_ATTACHMENT',
            uploadedBy: 'u_cloud',
            projectId: 'proj_media',
          });
        }
        return new Response(
          JSON.stringify({
            data: {
              exportWorkspaceSnapshot: {
                projects: [{ id: 'proj_media', name: 'Media Proj', authorId: 'u_cloud', position: 0 }],
                folders: [],
                documents: [
                  {
                    id: 'doc_media',
                    name: 'Cloud Doc',
                    projectId: 'proj_media',
                    authorId: 'u_cloud',
                    rawContent: `![img](${remoteBase}/editor-uploads/u_cloud/download.png)`,
                    content: [
                      {
                        id: 'b_img',
                        type: 'image',
                        props: { url: `${remoteBase}/editor-uploads/u_cloud/download.png` },
                      },
                    ],
                  },
                ],
                uploads,
                bookmarks: [],
                thoughtsBoards: [],
                thoughtBubbles: [],
                fokeras: [],
                boardElements: [],
                kanbanColumns: [{ id: 'col_m', name: 'Todo', projectId: 'proj_media', position: 0 }],
                kanbanTickets: [
                  {
                    id: 't_m',
                    title: 'Ticket',
                    projectId: 'proj_media',
                    status: 'col_m',
                    authorId: 'u_cloud',
                  },
                ],
                ticketAttachments: snapshotIncludesSecondUpload
                  ? [{ id: 'ta_1', ticketId: 't_m', uploadId: 'up_backfill' }]
                  : [],
                pluginRecords: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('GetRemoteUploadUrl')) {
        return new Response(
          JSON.stringify({
            data: {
              getUploadUrl: {
                uploadUrl: 'https://upload.signed.test/put/local-new.png',
                key: 'u_cloud/remote-new.png',
                token: 'signed-tok',
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pushSyncMutations')) {
        const input = body.variables?.input as {
          workspaceId: string;
          deviceId: string;
          mutations: Array<{
            mutationId: string;
            entityType: string;
            entityId: string;
            payload: Record<string, unknown>;
          }>;
        };
        for (const m of input.mutations) {
          pushedMutationsLog.push({
            entityType: m.entityType,
            entityId: m.entityId,
            payload: m.payload,
          });
        }
        return new Response(
          JSON.stringify({
            data: {
              pushSyncMutations: {
                workspaceId: input.workspaceId,
                deviceId: input.deviceId,
                cursorSeq: pushedMutationsLog.length,
                results: input.mutations.map((m, idx) => ({
                  mutationId: m.mutationId,
                  entityType: m.entityType,
                  entityId: m.entityId,
                  status: 'applied',
                  resolution: 'applied',
                  seq: idx + 1,
                  serverVersion: 1,
                  resolvedPayload:
                    m.entityType === 'upload'
                      ? { ...m.payload, url: `${remoteBase}/attachments/${String(m.payload.key)}` }
                      : m.payload,
                })),
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pullSyncChanges')) {
        return new Response(
          JSON.stringify({
            data: {
              pullSyncChanges: {
                workspaceId: 'org_media',
                deviceId: 'media-device',
                nextSeq: 0,
                hasMore: false,
                changes: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${url} ${body.query}`);
    };

    const rt = await createDesktopRuntime({
      transport: mediaHost.transport,
      deviceId: 'media-device',
      fetchImpl: mediaFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      const connected = await rt.connectWithApiKeyAndLoadWorkspaces({
        serverUrl: 'https://api.logyxcode.dev',
        apiKey: 'lyx_live_media',
      });
      await rt.linkCloudWorkspace('org_media', {
        autoSync: false,
        workspace: connected.workspaces[0],
      });

      // 1. Snapshot downloaded binary bytes into blobs/ and rewrote Upload & Document URLs
      const projectAttachments = await rt.kernel.executeQuery<Array<{ id: string; url: string }>>(
        'uploads.projectAttachments',
        { projectId: 'proj_media' },
        rt.actor,
      );
      expect(projectAttachments.map((a) => a.id).sort()).toEqual(['up_inline', 'up_jpg']);
      expect(projectAttachments.map((a) => a.url).sort()).toEqual([
        'logyx-blob://attachments/u_cloud/1314645.jpg',
        'logyx-blob://editor-uploads/u_cloud/download.png',
      ]);
      expect(mediaHost.blobs.has('attachments/u_cloud/1314645.jpg')).toBe(true);
      expect(mediaHost.blobs.has('editor-uploads/u_cloud/download.png')).toBe(true);

      const docAfterImport = await rt.kernel.executeQuery<DocumentEntity>(
        'documents.findOne',
        { id: 'doc_media' },
        rt.actor,
      );
      expect(docAfterImport.rawContent).toContain('logyx-blob://editor-uploads/u_cloud/download.png');
      expect(JSON.stringify(docAfterImport.content)).toContain(
        'logyx-blob://editor-uploads/u_cloud/download.png',
      );

      // 2. One-time backfill on already-linked workspace imports missing upload/attachment without overwriting local edits
      await rt.kernel.executeCommand(
        'documents.update',
        {
          id: 'doc_media',
          name: 'Local Edited Title',
          rawContent: `![img](${remoteBase}/editor-uploads/u_cloud/download.png) local edit`,
          content: [
            {
              id: 'b_img',
              type: 'image',
              props: { url: `${remoteBase}/editor-uploads/u_cloud/download.png` },
            },
          ],
        },
        rt.actor,
      );
      snapshotIncludesSecondUpload = true;
      await rt.saveSyncConfig({ uploadsBackfilledForWorkspaceId: null });
      await rt.syncController.syncNow();

      expect((await rt.getSyncConfig()).uploadsBackfilledForWorkspaceId).toBe('org_media:v2');
      const backfilledDoc = await rt.kernel.executeQuery<DocumentEntity>(
        'documents.findOne',
        { id: 'doc_media' },
        rt.actor,
      );
      expect(backfilledDoc.name).toBe('Local Edited Title');
      expect(backfilledDoc.rawContent).toContain('local edit');
      expect(backfilledDoc.rawContent).toContain('logyx-blob://editor-uploads/u_cloud/download.png');
      expect(mediaHost.blobs.has('attachments/u_cloud/ticket-shot.png')).toBe(true);

      // 3. Outbound local upload pushes binary bytes via getUploadUrl + PUT and rewrites doc mutation URL
      const localKey = `${rt.userId}/local-new.png`;
      await rt.blobs.putObject('attachments', localKey, pngBytes, 'image/png');
      const localUpload = await rt.persistence.repositories.uploads.create({
        key: localKey,
        url: `logyx-blob://attachments/${localKey}`,
        filename: 'local-new.png',
        mimeType: 'image/png',
        size: pngBytes.byteLength,
        type: 'IMAGE',
        context: 'DOCUMENT_ATTACHMENT',
        uploadedBy: rt.userId,
        projectId: 'proj_media',
      });
      await rt.persistence.outbox.append({
        workspaceId: rt.workspaceId,
        entityType: 'upload',
        entityId: localUpload.id,
        operation: 'upsert',
        payload: { ...localUpload },
      });
      await rt.persistence.outbox.append({
        workspaceId: rt.workspaceId,
        entityType: 'document',
        entityId: 'doc_local_out',
        operation: 'upsert',
        payload: {
          id: 'doc_local_out',
          projectId: 'proj_media',
          name: 'Doc With Local Img',
          rawContent: `![](logyx-blob://attachments/${localKey})`,
          content: [{ id: 'b1', type: 'image', props: { url: `logyx-blob://attachments/${localKey}` } }],
        },
      });

      pushedMutationsLog.length = 0;
      await rt.syncController.syncNow();
      expect(uploadedPuts).toHaveLength(1);
      expect(uploadedPuts[0]?.contentType).toBe('image/png');
      expect(Array.from(uploadedPuts[0]!.bytes)).toEqual(Array.from(pngBytes));

      const pushedDoc = pushedMutationsLog.find((m) => m.entityType === 'document' && m.entityId === 'doc_local_out');
      expect(pushedDoc?.payload.rawContent).toContain(`${remoteBase}/attachments/u_cloud/remote-new.png`);
      expect(JSON.stringify(pushedDoc?.payload.content)).toContain(
        `${remoteBase}/attachments/u_cloud/remote-new.png`,
      );
    } finally {
      await rt.dispose();
      await mediaHost.rawSqlite.close();
    }
  });

  it('does not lock in uploadsBackfilledForWorkspaceId when remote omits uploads or a download fails', async () => {
    const retryHost = createMockTauriHost(path.join(tmpDir, 'backfill-retry.db'));
    let stage: 'no-uploads' | 'download-404' | 'ready' = 'no-uploads';
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const remoteUrl = 'https://storage.test/object/public/attachments/u_cloud/retry.png';

    const retryFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url === remoteUrl) {
        if (stage === 'download-404') {
          return new Response('missing', { status: 404 });
        }
        return new Response(pngBytes, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { query: string };
      if (body.query.includes('ExportWorkspaceSnapshot')) {
        const snapshot: Record<string, unknown> = {
          projects: [{ id: 'proj_retry', name: 'Retry Proj', authorId: 'u_cloud', position: 0 }],
        };
        if (stage !== 'no-uploads') {
          snapshot.uploads = [
            {
              id: 'up_retry',
              key: 'u_cloud/retry.png',
              url: remoteUrl,
              filename: 'retry.png',
              mimeType: 'image/png',
              size: pngBytes.byteLength,
              type: 'IMAGE',
              context: 'DOCUMENT_ATTACHMENT',
              uploadedBy: 'u_cloud',
              projectId: 'proj_retry',
            },
          ];
        }
        return new Response(
          JSON.stringify({ data: { exportWorkspaceSnapshot: snapshot } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pushSyncMutations')) {
        return new Response(
          JSON.stringify({
            data: {
              pushSyncMutations: {
                workspaceId: 'org_retry',
                deviceId: 'retry-device',
                cursorSeq: 0,
                results: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('pullSyncChanges')) {
        return new Response(
          JSON.stringify({
            data: {
              pullSyncChanges: {
                workspaceId: 'org_retry',
                deviceId: 'retry-device',
                nextSeq: 0,
                hasMore: false,
                changes: [],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    };

    const rt = await createDesktopRuntime({
      transport: retryHost.transport,
      deviceId: 'retry-device',
      fetchImpl: retryFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      await rt.persistence.repositories.projects.create({
        id: 'proj_retry',
        name: 'Retry Proj',
        authorId: rt.userId,
        organizationId: rt.workspaceId,
      });
      await rt.keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, 'tok_retry');
      await rt.saveSyncConfig({
        serverUrl: 'https://api.logyxcode.dev/graphql',
        cloudWorkspaceId: 'org_retry',
        uploadsBackfilledForWorkspaceId: 'org_retry',
      });

      // Stage 1: old server omitting `uploads` -> marker must NOT update to :v2
      await rt.syncController.syncNow();
      expect((await rt.getSyncConfig()).uploadsBackfilledForWorkspaceId).toBe('org_retry');

      // Stage 2: download returns 404 -> marker must NOT update to :v2
      stage = 'download-404';
      await rt.syncController.syncNow();
      expect((await rt.getSyncConfig()).uploadsBackfilledForWorkspaceId).toBe('org_retry');
      expect(retryHost.blobs.has('attachments/u_cloud/retry.png')).toBe(false);

      // Stage 3: server & blob available -> downloads, rewrites, and locks marker to :v2
      stage = 'ready';
      await rt.syncController.syncNow();
      expect((await rt.getSyncConfig()).uploadsBackfilledForWorkspaceId).toBe('org_retry:v2');
      expect(retryHost.blobs.has('attachments/u_cloud/retry.png')).toBe(true);
    } finally {
      await rt.dispose();
      await retryHost.rawSqlite.close();
    }
  });

  it('enables readable workspace mirror, mirrors existing docs/blobs, and auto-mirrors on subsequent mutations', async () => {
    const mirrorHost = createMockTauriHost(path.join(tmpDir, 'mirror-flow.db'));
    const writtenNotes: Array<Record<string, unknown>> = [];
    const mirroredAssets: Array<Record<string, unknown>> = [];
    const baseInvoke = mirrorHost.transport.invoke;

    const mirrorTransport: TauriIpcTransport = {
      listen: mirrorHost.transport.listen,
      invoke: async (cmd, args) => {
        if (cmd === 'vault_write_note' && args) {
          writtenNotes.push(args);
        }
        if (cmd === 'vault_mirror_asset' && args) {
          mirroredAssets.push(args);
        }
        return baseInvoke(cmd, args);
      },
    };

    const rt = await createDesktopRuntime({
      transport: mirrorTransport,
      deviceId: 'mirror-device',
      logger: silentLogger,
    });

    try {
      await rt.kernel.executeCommand<DocumentEntity>(
        'documents.create',
        {
          name: 'Welcome Note',
          rawContent: '# Hello Mirror',
          projectId: DEFAULT_LOCAL_PROJECT_ID,
        },
        rt.actor,
      );
      const uploaded = await rt.blobs.putObjectWithResult(
        'attachments',
        `${DEFAULT_LOCAL_USER_ID}/cover.png`,
        new Uint8Array([1, 2, 3, 4]),
        'image/png',
      );
      await rt.persistence.repositories.uploads.create({
        id: 'upl_mirror_1',
        key: `${DEFAULT_LOCAL_USER_ID}/cover.png`,
        url: uploaded.url,
        filename: 'cover.png',
        mimeType: 'image/png',
        size: 4,
        context: 'DOCUMENT_ATTACHMENT',
        type: 'IMAGE',
        uploadedBy: rt.userId,
        projectId: DEFAULT_LOCAL_PROJECT_ID,
        documentId: null,
        folderId: null,
      });

      const enabled = await rt.setWorkspaceMirrorEnabled(true);
      expect(enabled.status.watching).toBe(true);
      expect(enabled.summary?.notesMirrored).toBeGreaterThanOrEqual(1);
      expect(enabled.summary?.assetsMirrored).toBe(1);
      expect(
        writtenNotes.some(
          (call) =>
            call.relativeDir === 'Desktop Project' &&
            call.fileStem === 'Welcome Note',
        ),
      ).toBe(true);
      expect(mirroredAssets).toEqual([
        expect.objectContaining({
          bucket: 'attachments',
          key: `${DEFAULT_LOCAL_USER_ID}/cover.png`,
          relativePath: 'Desktop Project/assets/cover.png',
        }),
      ]);

      // Subsequent mutation auto-triggers debounced workspace mirror via after:* hook plugin.
      writtenNotes.length = 0;
      const autoDoc = await rt.kernel.executeCommand<DocumentEntity>(
        'documents.create',
        {
          name: 'Auto Mirrored',
          rawContent: 'Saved automatically',
          projectId: DEFAULT_LOCAL_PROJECT_ID,
        },
        rt.actor,
      );
      await rt.kernel.executeCommand(
        'documents.rename',
        {
          id: autoDoc.id,
          name: 'Auto Mirrored Renamed',
        },
        rt.actor,
      );
      await new Promise((resolve) => setTimeout(resolve, 700));

      expect(
        writtenNotes.some(
          (call) =>
            call.docId === autoDoc.id &&
            call.fileStem === 'Auto Mirrored Renamed',
        ),
      ).toBe(true);
    } finally {
      await rt.dispose();
      await mirrorHost.rawSqlite.close();
    }
  });

  it('connects with bearer token, persists accountUserId, backfills identity, and executes remote GraphQL', async () => {
    const bearerHost = createMockTauriHost(path.join(tmpDir, 'bearer-flow.db'));
    const seenHeaders: Array<{ url: string; auth: string | null; ws: string | null }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      seenHeaders.push({
        url,
        auth: headers.get('authorization'),
        ws: headers.get('x-workspace-id'),
      });
      const body = JSON.parse(String(init?.body ?? '{}')) as { query: string };
      if (body.query.includes('ConnectWithApiKey')) {
        return new Response(
          JSON.stringify({
            data: {
              me: {
                id: 'u_remote_member',
                email: 'crossdragox@gmail.com',
                name: 'CrossDragox',
                image: null,
              },
              myOrganizations: [
                { id: 'org_remote_1', name: 'Team WS', slug: 'team-ws', logo: null },
              ],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (body.query.includes('generateWsToken')) {
        return new Response(
          JSON.stringify({ data: { generateWsToken: 'ws_tok_123' } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected remote GraphQL query: ${body.query}`);
    };

    const rt = await createDesktopRuntime({
      transport: bearerHost.transport,
      deviceId: 'bearer-device',
      fetchImpl: mockFetch,
      logger: silentLogger,
      pollIntervalMs: 60_000,
    });

    try {
      const connected = await rt.connectWithBearerTokenAndLoadWorkspaces({
        serverUrl: 'https://api.logyxcode.dev',
        token: 'Bearer sess_tok_abc',
      });
      expect(connected.user.id).toBe('u_remote_member');
      expect(connected.graphqlEndpoint).toBe('https://api.logyxcode.dev/graphql');
      expect(bearerHost.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT)).toBe('sess_tok_abc');
      expect((await rt.getSyncConfig()).accountUserId).toBe('u_remote_member');

      // Simulate legacy config missing accountUserId and verify backfill
      await rt.saveSyncConfig({
        accountUserId: null,
        cloudWorkspaceId: 'org_remote_1',
        autoSyncEnabled: false,
      });
      const backfilled = await rt.ensureRemoteAccountIdentity();
      expect(backfilled).toBe('u_remote_member');
      expect((await rt.getSyncConfig()).accountUserId).toBe('u_remote_member');

      const wsTokRes = await rt.executeRemoteGraphQL<{ generateWsToken: string }>(
        'mutation { generateWsToken }',
      );
      expect(wsTokRes.data?.generateWsToken).toBe('ws_tok_123');
      expect(seenHeaders[seenHeaders.length - 1]).toEqual({
        url: 'https://api.logyxcode.dev/graphql',
        auth: 'Bearer sess_tok_abc',
        ws: 'org_remote_1',
      });
    } finally {
      await rt.dispose();
      await bearerHost.rawSqlite.close();
    }
  });
});
