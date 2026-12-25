import {
  createSqlitePersistence,
  type SqliteExecutor,
  type SqlitePersistence,
} from '@logyx/adapter-sqlite';
import { TauriIpcSqliteExecutor } from '@logyx/adapter-sqlite/tauri';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { InMemoryEventBusAdapter } from '@logyx/adapters-infra/events/memory';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import {
  LogyxKernel,
  createApiKeysPlugin,
  createBoardElementsPlugin,
  createBookmarksPlugin,
  createDocumentsPlugin,
  createFokeraPlugin,
  createFoldersPlugin,
  createKanbanPlugin,
  createNotificationsPlugin,
  createOrganizationsPlugin,
  createProjectsPlugin,
  createRepositoryNotificationDispatch,
  createRepositoryPluginStorage,
  createSearchPlugin,
  createSyncPlugin,
  createThoughtBubblePlugin,
  createThoughtsBoardPlugin,
  createUploadsPlugin,
  createUsersPlugin,
  type ActorContext,
  type ClockPort,
  type CryptoPort,
  type DocumentFormatPort,
  type EventBusPort,
  type IdGeneratorPort,
  type LoggerPort,
  type WorkspaceClaimSnapshot,
} from '@logyx/core';
import { createId } from '@paralleldrive/cuid2';
import { DesktopSyncController } from './desktop-sync.controller.js';
import { DesktopVaultBridge } from './desktop-vault.bridge.js';
import {
  GraphQLSyncTransport,
  LOCAL_GRAPHQL_ENDPOINT,
} from './graphql-sync.transport.js';
import { TauriBlobStorageAdapter } from './tauri-blob.adapter.js';
import {
  createTauriIpcTransport,
  invokeSqliteInfo,
  type SqliteInfo,
  type TauriIpcTransport,
  type VaultFileChangedEvent,
} from './tauri-ipc.js';
import {
  DEFAULT_MASTER_KEY_ACCOUNT,
  TauriKeychainStore,
  WebCryptoAesGcmAdapter,
} from './tauri-keychain.adapter.js';

export const DEFAULT_LOCAL_USER_ID = 'local_owner';
export const DEFAULT_LOCAL_ORG_ID = 'local_ws';
export const DEFAULT_LOCAL_PROJECT_ID = 'local_proj';
export const DEFAULT_LOCAL_FOLDER_ID = 'local_folder';
export const DEFAULT_DEVICE_ID_ACCOUNT = 'desktop-device-id';
export const DEFAULT_SYNC_TOKEN_ACCOUNT = 'cloud-sync-bearer-token';

const LOCAL_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;

export interface DesktopRuntimeOptions {
  readonly transport?: TauriIpcTransport;
  readonly executor?: SqliteExecutor;
  readonly crypto?: CryptoPort;
  readonly docFormat?: DocumentFormatPort;
  readonly graphqlEndpoint?: string;
  readonly fetchImpl?: typeof fetch;
  readonly clock?: ClockPort;
  readonly ids?: IdGeneratorPort;
  readonly logger?: LoggerPort;
  readonly workspaceId?: string;
  readonly userId?: string;
  readonly projectId?: string;
  readonly folderId?: string;
  readonly deviceId?: string;
  readonly pollIntervalMs?: number;
  readonly onVaultEvent?: (event: VaultFileChangedEvent) => void;
}

export interface DesktopRuntime {
  readonly kernel: LogyxKernel;
  readonly persistence: SqlitePersistence;
  readonly executor: SqliteExecutor;
  readonly transport: TauriIpcTransport;
  readonly blobs: TauriBlobStorageAdapter;
  readonly keychain: TauriKeychainStore;
  readonly crypto: CryptoPort;
  readonly docFormat: DocumentFormatPort;
  readonly events: EventBusPort;
  readonly syncTransport: GraphQLSyncTransport;
  readonly syncController: DesktopSyncController;
  readonly vaultBridge: DesktopVaultBridge;
  readonly actor: ActorContext;
  readonly workspaceId: string;
  readonly userId: string;
  readonly projectId: string;
  readonly folderId: string;
  readonly deviceId: string;
  sqliteInfo(): Promise<SqliteInfo>;
  updateSyncEndpoint(endpoint: string): GraphQLSyncTransport;
  dispose(): Promise<void>;
}

export interface LocalSessionSnapshot {
  readonly user: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly emailVerified: true;
    readonly image: null;
    readonly createdAt: Date;
    readonly updatedAt: Date;
  };
  readonly session: {
    readonly id: 'local_session';
    readonly userId: string;
    readonly activeOrganizationId: string;
    readonly token: 'local';
    readonly expiresAt: Date;
    readonly createdAt: Date;
    readonly updatedAt: Date;
  };
}

const defaultLogger: LoggerPort = {
  debug: () => undefined,
  info: (message, meta) => console.info(message, meta ?? ''),
  warn: (message, meta) => console.warn(message, meta ?? ''),
  error: (message, meta) => console.error(message, meta ?? ''),
};

let sharedRuntimePromise: Promise<DesktopRuntime> | null = null;
let sharedRuntimeInstance: DesktopRuntime | null = null;
let sharedRuntimeGeneration = 0;

function createDefaultIds(): IdGeneratorPort {
  return {
    cuid: () => createId(),
    uuid: () => globalThis.crypto.randomUUID(),
  };
}

function registerFirstPartyPlugins(
  kernel: LogyxKernel,
  getMasterSecret: () => string | undefined,
): void {
  kernel.registerPlugin(createUploadsPlugin());
  kernel.registerPlugin(createBookmarksPlugin());
  kernel.registerPlugin(createDocumentsPlugin());
  kernel.registerPlugin(createUsersPlugin());
  kernel.registerPlugin(createApiKeysPlugin());
  kernel.registerPlugin(createOrganizationsPlugin({ getMasterSecret }));
  kernel.registerPlugin(createProjectsPlugin());
  kernel.registerPlugin(createFoldersPlugin());
  kernel.registerPlugin(createThoughtsBoardPlugin());
  kernel.registerPlugin(createBoardElementsPlugin());
  kernel.registerPlugin(createFokeraPlugin());
  kernel.registerPlugin(createThoughtBubblePlugin());
  kernel.registerPlugin(createKanbanPlugin());
  kernel.registerPlugin(createNotificationsPlugin());
  kernel.registerPlugin(createSearchPlugin());
  kernel.registerPlugin(createSyncPlugin());
}

async function resolveDeviceId(
  keychain: TauriKeychainStore,
  ids: IdGeneratorPort,
  explicitDeviceId?: string,
): Promise<string> {
  if (explicitDeviceId) {
    return explicitDeviceId;
  }
  const existing = await keychain.get(DEFAULT_DEVICE_ID_ACCOUNT);
  if (existing && existing.trim().length > 0) {
    return existing.trim();
  }
  const generated = `desktop-${ids.uuid()}`;
  await keychain.set(DEFAULT_DEVICE_ID_ACCOUNT, generated);
  return generated;
}

export async function createDesktopRuntime(
  options: DesktopRuntimeOptions = {},
): Promise<DesktopRuntime> {
  const transport = options.transport ?? createTauriIpcTransport();
  const clock = options.clock ?? { now: () => new Date() };
  const ids = options.ids ?? createDefaultIds();
  const logger = options.logger ?? defaultLogger;

  const workspaceId = options.workspaceId ?? DEFAULT_LOCAL_ORG_ID;
  const userId = options.userId ?? DEFAULT_LOCAL_USER_ID;
  const projectId = options.projectId ?? DEFAULT_LOCAL_PROJECT_ID;
  const folderId = options.folderId ?? DEFAULT_LOCAL_FOLDER_ID;

  const executor = options.executor ?? new TauriIpcSqliteExecutor(transport.invoke);
  const persistence = createSqlitePersistence(executor, { clock, ids });
  await persistence.runMigrations();
  await persistence.seedWorkspace({
    workspaceId,
    projectId,
    folderId,
    userId,
    role: 'owner',
    userEmail: 'local@logyxcode.desktop',
    userName: 'Local Owner',
    workspaceName: 'Local Workspace',
    projectName: 'Desktop Project',
    folderName: 'General',
  });

  const actor: ActorContext = {
    userId,
    name: 'Local Owner',
    email: 'local@logyxcode.desktop',
    emailVerified: true,
    activeOrganizationId: workspaceId,
    mode: 'local',
    readOnly: false,
  };

  const blobs = new TauriBlobStorageAdapter(transport.invoke);
  const keychain = new TauriKeychainStore(transport.invoke);
  const masterKeyHex = options.crypto
    ? undefined
    : await keychain.getOrCreateMasterKey(DEFAULT_MASTER_KEY_ACCOUNT);
  const crypto =
    options.crypto ?? new WebCryptoAesGcmAdapter({ masterKeyHex });
  const docFormat = options.docFormat ?? new PlainMarkdownFormatAdapter();
  const events = new InMemoryEventBusAdapter();
  const storage = createRepositoryPluginStorage(
    persistence.repositories.pluginRecords,
    clock,
  );
  const notifications = createRepositoryNotificationDispatch({
    repos: persistence.repositories,
    events,
    ids,
    clock,
  });

  const kernel = new LogyxKernel({
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    ids,
    clock,
    logger,
    blobs,
    mail: new NoopConsoleMailAdapter({ logger }),
    events,
    docFormat,
    crypto,
    storage,
    notifications,
    outbox: persistence.outbox,
    config: { appUrl: 'logyx-desktop://local' },
  });

  registerFirstPartyPlugins(kernel, () => masterKeyHex);
  await kernel.boot();

  const deviceId = await resolveDeviceId(keychain, ids, options.deviceId);
  const buildSyncTransport = (endpoint: string): GraphQLSyncTransport =>
    new GraphQLSyncTransport({
      endpoint,
      getBearerToken: () => keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
      fetchImpl: options.fetchImpl,
    });

  let syncTransport = buildSyncTransport(
    options.graphqlEndpoint ?? LOCAL_GRAPHQL_ENDPOINT,
  );
  const syncController = new DesktopSyncController({
    workspaceId,
    deviceId,
    userId,
    outbox: persistence.outbox,
    unitOfWork: persistence.unitOfWork,
    syncRepo: persistence.repositories.sync,
    remote: syncTransport,
    exportSnapshot: () =>
      kernel.executeQuery<WorkspaceClaimSnapshot>(
        'sync.exportWorkspaceSnapshot',
        { workspaceId },
        actor,
      ),
    clock,
    pollIntervalMs: options.pollIntervalMs,
  });

  const vaultBridge = new DesktopVaultBridge({
    transport,
    kernel,
    getActor: () => actor,
    defaultProjectId: projectId,
    docFormat,
    onEvent: options.onVaultEvent,
  });

  return {
    kernel,
    persistence,
    executor,
    transport,
    blobs,
    keychain,
    crypto,
    docFormat,
    events,
    get syncTransport(): GraphQLSyncTransport {
      return syncTransport;
    },
    syncController,
    vaultBridge,
    actor,
    workspaceId,
    userId,
    projectId,
    folderId,
    deviceId,
    sqliteInfo: () => invokeSqliteInfo(transport.invoke),
    updateSyncEndpoint: (endpoint: string): GraphQLSyncTransport => {
      syncTransport = buildSyncTransport(endpoint);
      syncController.setRemote(syncTransport);
      return syncTransport;
    },
    dispose: async (): Promise<void> => {
      syncController.dispose();
      vaultBridge.stopWatching();
      await kernel.shutdown();
    },
  };
}

export function acquireSharedDesktopRuntime(
  options: DesktopRuntimeOptions = {},
): Promise<DesktopRuntime> {
  if (sharedRuntimePromise) {
    return sharedRuntimePromise;
  }

  const generation = sharedRuntimeGeneration;
  const pending = (async (): Promise<DesktopRuntime> => {
    const created = await createDesktopRuntime(options);
    try {
      if (generation !== sharedRuntimeGeneration) {
        throw new Error('Shared desktop runtime was reset during initialization');
      }
      await created.vaultBridge.startWatching();
      created.syncController.start();
      if (generation !== sharedRuntimeGeneration) {
        throw new Error('Shared desktop runtime was reset during initialization');
      }
      sharedRuntimeInstance = created;
      return created;
    } catch (error) {
      await created.dispose();
      throw error;
    }
  })().catch((error: unknown) => {
    if (generation === sharedRuntimeGeneration) {
      sharedRuntimePromise = null;
      sharedRuntimeInstance = null;
    }
    throw error;
  });

  sharedRuntimePromise = pending;
  return pending;
}

export async function resetSharedDesktopRuntimeForTests(): Promise<void> {
  sharedRuntimeGeneration += 1;
  const pending = sharedRuntimePromise;
  const existing = sharedRuntimeInstance;
  sharedRuntimePromise = null;
  sharedRuntimeInstance = null;

  if (existing) {
    await existing.dispose();
    return;
  }
  if (pending) {
    try {
      const resolved = await pending;
      await resolved.dispose();
    } catch {
      // Initialization failed or was superseded during reset.
    }
  }
}

export function getLocalSessionSnapshot(
  runtime: DesktopRuntime,
): LocalSessionSnapshot {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + LOCAL_SESSION_TTL_MS);
  const userId = runtime.userId;

  return {
    user: {
      id: userId,
      name: runtime.actor.name ?? 'Local Owner',
      email: runtime.actor.email ?? 'local@logyxcode.desktop',
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: 'local_session',
      userId,
      activeOrganizationId: runtime.workspaceId,
      token: 'local',
      expiresAt,
      createdAt: now,
      updatedAt: now,
    },
  };
}
