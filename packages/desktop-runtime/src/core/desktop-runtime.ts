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
  type OutboxPort,
  type PluginStoragePort,
  type SyncOnceResult,
  type WorkspaceClaimResult,
  type WorkspaceClaimSnapshot,
} from '@logyx/core';
import { createId } from '@paralleldrive/cuid2';
import {
  connectWithApiKey,
  connectWithBearerToken,
  fetchRemoteWorkspacePlanStatus,
  fetchRemoteWorkspaces,
  isManagedCloudHost,
  normalizeBearerToken,
  normalizeServerOrigin,
  signInToCloudServer,
  type CloudAuthUser,
  type RemoteWorkspacePlanStatus,
  type RemoteWorkspaceSummary,
} from './cloud-auth.client.js';
import {
  DesktopSyncController,
  isUntouchedDefaultSnapshot,
} from './desktop-sync.controller.js';
import { DesktopBlobSyncBridge } from './desktop-blob-sync.js';
import {
  DesktopVaultBridge,
  type WorkspaceMirrorSummary,
} from './desktop-vault.bridge.js';
import {
  GraphQLSyncTransport,
  LOCAL_GRAPHQL_ENDPOINT,
} from './graphql-sync.transport.js';
import { TauriBlobStorageAdapter } from './tauri-blob.adapter.js';
import {
  createTauriFetch,
  createTauriIpcTransport,
  invokeBlobSaveToDisk,
  invokeMcpConfigure,
  invokeMcpStatus,
  invokeNetDownloadToBlob,
  invokeNetSaveUrlToDisk,
  invokeOpenExternalUrl,
  invokeSqliteInfo,
  invokeStorageGetConfig,
  invokeStoragePickDirectory,
  invokeStorageSetDataDir,
  invokeStorageSetWorkspaceMirror,
  isTauriRuntime,
  type ConfigureMcpInput,
  type DesktopMcpStatus,
  type DesktopStorageConfig,
  type SetDataDirResult,
  type SqliteInfo,
  type TauriIpcTransport,
  type VaultFileChangedEvent,
  type VaultStatus,
} from './tauri-ipc.js';
import { DesktopMcpBridge } from '../mcp/desktop-mcp.bridge.js';
import { DesktopPluginManager } from '../plugins/desktop-plugin.manager.js';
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
export const DESKTOP_DEVICE_ID_KEY = 'device-id';
export const DEFAULT_SYNC_TOKEN_ACCOUNT = 'cloud-sync-bearer-token';
export const DESKTOP_SYNC_CONFIG_PLUGIN_ID = 'desktop.runtime';
export const DESKTOP_SYNC_CONFIG_NAMESPACE = 'desktop:sync-config';
export const DESKTOP_SYNC_CONFIG_KEY = 'state';
export const DESKTOP_LOCAL_DATA_CHANGED_EVENT = 'desktop:local-data-changed';

export interface DesktopLocalDataChangedPayload {
  readonly source: 'mcp' | 'vault' | 'sync' | 'plugin';
  readonly workspaceId: string;
  readonly operation?: string;
  readonly entityTypes?: readonly string[];
}

const MIRRORED_ENTITY_TYPES = new Set([
  'project',
  'folder',
  'document',
  'upload',
]);

const LOCAL_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;
const UPLOADS_BACKFILL_VERSION = 'v2';

function formatUploadsBackfillMarker(cloudWorkspaceId: string): string {
  return `${cloudWorkspaceId}:${UPLOADS_BACKFILL_VERSION}`;
}

export interface DesktopSyncConfig {
  readonly serverUrl: string;
  readonly cloudWorkspaceId: string | null;
  readonly cloudWorkspaceName: string | null;
  readonly cloudWorkspaceLogo: string | null;
  readonly autoSyncEnabled: boolean;
  readonly accountUserId: string | null;
  readonly accountEmail: string | null;
  readonly accountName: string | null;
  readonly accountImage: string | null;
  readonly cachedCloudPlan: RemoteWorkspacePlanStatus | null;
  readonly uploadsBackfilledForWorkspaceId: string | null;
}

export interface SignInAndLoadWorkspacesInput {
  readonly serverUrl: string;
  readonly email: string;
  readonly password: string;
}

export interface ConnectWithApiKeyAndLoadWorkspacesInput {
  readonly serverUrl: string;
  readonly apiKey: string;
}

export interface ConnectWithBearerTokenAndLoadWorkspacesInput {
  readonly serverUrl: string;
  readonly token: string;
}

export interface GraphQLRemoteResult<TData = Record<string, unknown>> {
  readonly data?: TData | null;
  readonly errors?: ReadonlyArray<{ readonly message?: string; readonly extensions?: Record<string, unknown> }>;
}

export interface SignInAndLoadWorkspacesResult {
  readonly user: CloudAuthUser;
  readonly serverOrigin: string;
  readonly graphqlEndpoint: string;
  readonly workspaces: RemoteWorkspaceSummary[];
}

export interface LinkCloudWorkspaceOptions {
  readonly autoSync?: boolean;
  readonly workspace?: Pick<RemoteWorkspaceSummary, 'name' | 'slug' | 'logo'>;
}

export interface LinkCloudWorkspaceResult {
  readonly claim: WorkspaceClaimResult;
  readonly importedCount: number;
  readonly sync: SyncOnceResult;
}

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
  readonly mcpBridge: DesktopMcpBridge;
  readonly pluginManager: DesktopPluginManager;
  readonly remoteFetch: typeof fetch;
  readonly actor: ActorContext;
  readonly workspaceId: string;
  readonly userId: string;
  readonly projectId: string;
  readonly folderId: string;
  readonly deviceId: string;
  sqliteInfo(): Promise<SqliteInfo>;
  updateSyncEndpoint(endpoint: string): GraphQLSyncTransport;
  getSyncConfig(): Promise<DesktopSyncConfig>;
  saveSyncConfig(patch: Partial<DesktopSyncConfig>): Promise<DesktopSyncConfig>;
  getRemoteCloudPlanStatus(): Promise<RemoteWorkspacePlanStatus | null>;
  signInAndLoadCloudWorkspaces(
    input: SignInAndLoadWorkspacesInput,
  ): Promise<SignInAndLoadWorkspacesResult>;
  connectWithApiKeyAndLoadWorkspaces(
    input: ConnectWithApiKeyAndLoadWorkspacesInput,
  ): Promise<SignInAndLoadWorkspacesResult>;
  connectWithBearerTokenAndLoadWorkspaces(
    input: ConnectWithBearerTokenAndLoadWorkspacesInput,
  ): Promise<SignInAndLoadWorkspacesResult>;
  ensureRemoteAccountIdentity(): Promise<string | null>;
  executeRemoteGraphQL<TData = Record<string, unknown>>(
    query: string,
    variables?: Record<string, unknown>,
    operationName?: string,
  ): Promise<GraphQLRemoteResult<TData>>;
  loadCloudWorkspaces(): Promise<RemoteWorkspaceSummary[]>;
  linkCloudWorkspace(
    cloudWorkspaceId: string,
    options?: LinkCloudWorkspaceOptions,
  ): Promise<LinkCloudWorkspaceResult>;
  disconnectCloudSync(): Promise<void>;
  storageConfig(): Promise<DesktopStorageConfig>;
  pickDirectory(title?: string, defaultPath?: string): Promise<string | null>;
  setDataDir(
    newDataDir: string | null,
    migrateExisting?: boolean,
  ): Promise<SetDataDirResult>;
  setWorkspaceMirrorEnabled(enabled: boolean): Promise<{
    status: VaultStatus;
    summary: WorkspaceMirrorSummary | null;
  }>;
  syncWorkspaceMirrorNow(): Promise<WorkspaceMirrorSummary>;
  getMcpStatus(): Promise<DesktopMcpStatus>;
  configureMcp(input: ConfigureMcpInput): Promise<DesktopMcpStatus>;
  getLocalMcpToken(): Promise<string>;
  regenerateLocalMcpToken(): Promise<string>;
  openExternalUrl(url: string): Promise<void>;
  saveBlobToDisk(
    bucket: string,
    key: string,
    suggestedFilename: string,
  ): Promise<string | null>;
  saveUrlToDisk(
    url: string,
    suggestedFilename: string,
  ): Promise<string | null>;
  cacheRemoteAssetToBlob(
    url: string,
    mimeType?: string,
  ): Promise<{ bucket: string; key: string; url: string }>;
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

const SINGLE_DOC_MIRROR_COMMANDS = new Set<string>([
  'documents.create',
  'documents.update',
  'documents.rename',
  'documents.move',
  'documents.syncBlocks',
]);

const WORKSPACE_MIRROR_COMMANDS = [
  'documents.softDelete',
  'documents.restore',
  'projects.create',
  'projects.update',
  'projects.rename',
  'projects.delete',
  'projects.restore',
  'folders.create',
  'folders.update',
  'folders.rename',
  'folders.move',
  'folders.delete',
  'folders.restore',
  'uploads.confirmUpload',
  'uploads.update',
  'uploads.delete',
  'uploads.hardDelete',
  'uploads.hardDeleteDocument',
  'uploads.hardDeleteFolder',
  'uploads.hardDeleteProject',
  'uploads.emptyTrash',
  'uploads.restore',
] as const;

function extractDocumentIdFromHookEvent(
  input: unknown,
  output: unknown,
): string | null {
  if (output && typeof output === 'object' && !Array.isArray(output)) {
    const outId = (output as Record<string, unknown>).id;
    if (typeof outId === 'string' && outId.length > 0) {
      return outId;
    }
  }
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const inRec = input as Record<string, unknown>;
    if (typeof inRec.id === 'string' && inRec.id.length > 0) {
      return inRec.id;
    }
    if (typeof inRec.docId === 'string' && inRec.docId.length > 0) {
      return inRec.docId;
    }
  }
  return null;
}

function registerFirstPartyPlugins(
  kernel: LogyxKernel,
  getMasterSecret: () => string | undefined,
  onMirrorMutation: () => void,
  onSingleDocMirrorMutation: (docId: string | null) => void,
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
  kernel.registerPlugin({
    id: 'desktop.workspace-mirror',
    name: 'Desktop Workspace Mirror Hooks',
    version: '0.1.0',
    permissions: ['hooks'],
    setup(ctx): void {
      for (const command of SINGLE_DOC_MIRROR_COMMANDS) {
        ctx.registerHook(`after:${command}`, (event) => {
          const docId = extractDocumentIdFromHookEvent(event.input, event.output);
          onSingleDocMirrorMutation(docId);
        });
      }
      for (const command of WORKSPACE_MIRROR_COMMANDS) {
        ctx.registerHook(`after:${command}`, () => {
          onMirrorMutation();
        });
      }
    },
  });
}

function buildDefaultSyncConfig(defaultServerUrl: string): DesktopSyncConfig {
  return {
    serverUrl: defaultServerUrl,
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
  };
}

function parseCachedCloudPlan(
  raw: unknown,
): RemoteWorkspacePlanStatus | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.workspaceId !== 'string' ||
    typeof rec.tier !== 'string' ||
    typeof rec.isFounderUnlimited !== 'boolean' ||
    typeof rec.isTrialActive !== 'boolean' ||
    typeof rec.trialDaysRemaining !== 'number' ||
    typeof rec.maxProjects !== 'number' ||
    typeof rec.maxDocuments !== 'number' ||
    typeof rec.maxCanvasElements !== 'number' ||
    typeof rec.mcpWriteEnabled !== 'boolean'
  ) {
    return null;
  }
  return {
    workspaceId: rec.workspaceId,
    tier: rec.tier,
    isFounderUnlimited: rec.isFounderUnlimited,
    isTrialActive: rec.isTrialActive,
    trialDaysRemaining: rec.trialDaysRemaining,
    trialEndsAt:
      typeof rec.trialEndsAt === 'string' ? rec.trialEndsAt : null,
    maxProjects: rec.maxProjects,
    maxDocuments: rec.maxDocuments,
    maxCanvasElements: rec.maxCanvasElements,
    mcpWriteEnabled: rec.mcpWriteEnabled,
  };
}

function asNullableTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveCanonicalServerUrl(
  rawUrl: string | undefined,
  fallback: string,
): string {
  if (rawUrl === undefined) {
    return fallback;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '';
  }
  return normalizeServerOrigin(trimmed).graphqlEndpoint;
}

function mergeSyncConfig(
  current: DesktopSyncConfig,
  patch: Partial<DesktopSyncConfig>,
): DesktopSyncConfig {
  return {
    serverUrl: resolveCanonicalServerUrl(patch.serverUrl, current.serverUrl),
    cloudWorkspaceId:
      patch.cloudWorkspaceId !== undefined
        ? asNullableTrimmedString(patch.cloudWorkspaceId)
        : current.cloudWorkspaceId,
    cloudWorkspaceName:
      patch.cloudWorkspaceName !== undefined
        ? asNullableTrimmedString(patch.cloudWorkspaceName)
        : current.cloudWorkspaceName,
    cloudWorkspaceLogo:
      patch.cloudWorkspaceLogo !== undefined
        ? asNullableTrimmedString(patch.cloudWorkspaceLogo)
        : current.cloudWorkspaceLogo,
    autoSyncEnabled:
      patch.autoSyncEnabled !== undefined
        ? patch.autoSyncEnabled === true
        : current.autoSyncEnabled,
    accountUserId:
      patch.accountUserId !== undefined
        ? asNullableTrimmedString(patch.accountUserId)
        : current.accountUserId,
    accountEmail:
      patch.accountEmail !== undefined
        ? asNullableTrimmedString(patch.accountEmail)
        : current.accountEmail,
    accountName:
      patch.accountName !== undefined
        ? asNullableTrimmedString(patch.accountName)
        : current.accountName,
    accountImage:
      patch.accountImage !== undefined
        ? asNullableTrimmedString(patch.accountImage)
        : current.accountImage,
    cachedCloudPlan:
      patch.cachedCloudPlan !== undefined
        ? patch.cachedCloudPlan
        : current.cachedCloudPlan,
    uploadsBackfilledForWorkspaceId:
      patch.uploadsBackfilledForWorkspaceId !== undefined
        ? asNullableTrimmedString(patch.uploadsBackfilledForWorkspaceId)
        : current.uploadsBackfilledForWorkspaceId,
  };
}

async function readStoredSyncConfig(
  storage: PluginStoragePort,
  workspaceId: string,
  defaultServerUrl: string,
): Promise<DesktopSyncConfig> {
  const raw = await storage.get<Partial<DesktopSyncConfig>>(
    {
      workspaceId,
      pluginId: DESKTOP_SYNC_CONFIG_PLUGIN_ID,
      namespace: DESKTOP_SYNC_CONFIG_NAMESPACE,
    },
    DESKTOP_SYNC_CONFIG_KEY,
  );
  const defaults = buildDefaultSyncConfig(defaultServerUrl);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const rawServerUrl =
    typeof raw.serverUrl === 'string' && raw.serverUrl.trim().length > 0
      ? raw.serverUrl
      : defaults.serverUrl;
  let normalizedServerUrl = rawServerUrl;
  if (rawServerUrl.trim().length > 0) {
    try {
      normalizedServerUrl = resolveCanonicalServerUrl(
        rawServerUrl,
        defaults.serverUrl,
      );
    } catch {
      normalizedServerUrl = rawServerUrl;
    }
  }
  return {
    serverUrl: normalizedServerUrl,
    cloudWorkspaceId: asNullableTrimmedString(raw.cloudWorkspaceId),
    cloudWorkspaceName: asNullableTrimmedString(raw.cloudWorkspaceName),
    cloudWorkspaceLogo: asNullableTrimmedString(raw.cloudWorkspaceLogo),
    autoSyncEnabled: raw.autoSyncEnabled === true,
    accountUserId: asNullableTrimmedString(raw.accountUserId),
    accountEmail: asNullableTrimmedString(raw.accountEmail),
    accountName: asNullableTrimmedString(raw.accountName),
    accountImage: asNullableTrimmedString(raw.accountImage),
    cachedCloudPlan: parseCachedCloudPlan(raw.cachedCloudPlan),
    uploadsBackfilledForWorkspaceId: asNullableTrimmedString(
      raw.uploadsBackfilledForWorkspaceId,
    ),
  };
}

async function writeStoredSyncConfig(
  storage: PluginStoragePort,
  workspaceId: string,
  config: DesktopSyncConfig,
): Promise<void> {
  await storage.set(
    {
      workspaceId,
      pluginId: DESKTOP_SYNC_CONFIG_PLUGIN_ID,
      namespace: DESKTOP_SYNC_CONFIG_NAMESPACE,
    },
    DESKTOP_SYNC_CONFIG_KEY,
    config,
  );
}

async function shouldAutoStartSync(
  runtime: DesktopRuntime,
): Promise<boolean> {
  const config = await runtime.getSyncConfig();
  const hasCloudWorkspace = Boolean(
    config.cloudWorkspaceId && config.cloudWorkspaceId.trim().length > 0,
  );
  if (!config.autoSyncEnabled || !hasCloudWorkspace) {
    return false;
  }
  const token = await runtime.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
  return Boolean(token && token.trim().length > 0);
}

async function resolveDeviceId(
  storage: PluginStoragePort,
  workspaceId: string,
  ids: IdGeneratorPort,
  explicitDeviceId?: string,
): Promise<string> {
  if (explicitDeviceId) {
    return explicitDeviceId;
  }
  const scope = {
    workspaceId,
    pluginId: DESKTOP_SYNC_CONFIG_PLUGIN_ID,
    namespace: DESKTOP_SYNC_CONFIG_NAMESPACE,
  };
  const existing = await storage.get<string>(scope, DESKTOP_DEVICE_ID_KEY);
  if (typeof existing === 'string' && existing.trim().length > 0) {
    return existing.trim();
  }
  const generated = `desktop-${ids.uuid()}`;
  await storage.set(scope, DESKTOP_DEVICE_ID_KEY, generated);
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

  const storedUser = await persistence.repositories.users.findById(userId);
  let currentActor: ActorContext = {
    userId,
    name: storedUser?.name ?? 'Local Owner',
    email: storedUser?.email ?? 'local@logyxcode.desktop',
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

  let syncControllerRef: DesktopSyncController | null = null;
  const outboxProxy: OutboxPort = {
    append: async (entry) => {
      const saved = await persistence.outbox.append(entry);
      const delayMs = entry.entityType === 'boardElement' ? 2000 : 250;
      syncControllerRef?.schedulePushSoon(delayMs);
      return saved;
    },
    listPending: (wsId, limit) => persistence.outbox.listPending(wsId, limit),
    markSynced: (idsList, syncedAt) => persistence.outbox.markSynced(idsList, syncedAt),
    markFailed: (idsList, error) => persistence.outbox.markFailed(idsList, error),
    countPending: (wsId) => persistence.outbox.countPending(wsId),
    countFailed: (wsId) =>
      persistence.outbox.countFailed
        ? persistence.outbox.countFailed(wsId)
        : Promise.resolve(0),
    requeueFailed: (wsId) =>
      persistence.outbox.requeueFailed
        ? persistence.outbox.requeueFailed(wsId)
        : Promise.resolve(0),
  };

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
    outbox: outboxProxy,
    config: { appUrl: 'logyx-desktop://local' },
  });

  let onMirrorMutation: (() => void) | null = null;
  let onSingleDocMirrorMutation: ((docId: string | null) => void) | null = null;
  registerFirstPartyPlugins(
    kernel,
    () => masterKeyHex,
    () => {
      onMirrorMutation?.();
    },
    (docId) => {
      onSingleDocMirrorMutation?.(docId);
    },
  );
  await kernel.boot();

  const defaultServerUrl = options.graphqlEndpoint ?? LOCAL_GRAPHQL_ENDPOINT;
  const initialSyncConfig = await readStoredSyncConfig(
    storage,
    workspaceId,
    defaultServerUrl,
  );
  const initialEndpoint =
    initialSyncConfig.serverUrl.trim().length > 0
      ? initialSyncConfig.serverUrl
      : defaultServerUrl;

  const deviceId = await resolveDeviceId(
    storage,
    workspaceId,
    ids,
    options.deviceId,
  );
  const effectiveFetch =
    options.fetchImpl ??
    (isTauriRuntime() ? createTauriFetch(transport.invoke) : undefined);
  const remoteFetch: typeof fetch =
    effectiveFetch ?? globalThis.fetch.bind(globalThis);

  const buildSyncTransport = (endpoint: string): GraphQLSyncTransport =>
    new GraphQLSyncTransport({
      endpoint,
      getBearerToken: () => keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
      fetchImpl: effectiveFetch,
    });

  let syncTransport = buildSyncTransport(initialEndpoint);
  const blobSync = new DesktopBlobSyncBridge({
    blobs,
    transport,
    storage,
    workspaceId,
    getServerUrl: async () => (await getSyncConfig()).serverUrl,
    getBearerToken: () => keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
    getRemoteUploadUrl: () => (input) => syncTransport.getUploadUrl(input),
    fetchImpl: effectiveFetch,
    useTauriBlobHttp: isTauriRuntime() && !options.fetchImpl,
    logger,
  });

  let backfillCooldownMarker: string | null = null;
  let backfillDownloadFailures = 0;
  let backfillUnsupportedCount = 0;
  let backfillRetryAfterMs = 0;
  const BACKFILL_COOLDOWN_MS = 5 * 60_000;
  const syncController: DesktopSyncController = new DesktopSyncController({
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
        currentActor,
      ),
    crypto,
    clock,
    blobSync,
    beforeSyncCycle: async () => {
      const cfg = await getSyncConfig();
      if (!cfg.cloudWorkspaceId) {
        return;
      }
      const marker = formatUploadsBackfillMarker(cfg.cloudWorkspaceId);
      if (cfg.uploadsBackfilledForWorkspaceId === marker) {
        return;
      }
      if (backfillCooldownMarker !== marker) {
        backfillCooldownMarker = marker;
        backfillDownloadFailures = 0;
        backfillUnsupportedCount = 0;
        backfillRetryAfterMs = 0;
      }
      const nowMs = clock.now().getTime();
      if (backfillRetryAfterMs > nowMs) {
        return;
      }
      const backfill = await syncController.backfillRemoteUploads(
        cfg.cloudWorkspaceId,
      );
      if (backfill.supported && backfill.failedDownloads === 0) {
        await saveSyncConfig({
          uploadsBackfilledForWorkspaceId: marker,
        });
        backfillDownloadFailures = 0;
        backfillUnsupportedCount = 0;
        backfillRetryAfterMs = 0;
      } else if (backfill.supported && backfill.failedDownloads > 0) {
        backfillDownloadFailures += 1;
        if (backfillDownloadFailures >= 2) {
          backfillRetryAfterMs = nowMs + BACKFILL_COOLDOWN_MS;
        }
      } else {
        backfillUnsupportedCount += 1;
        if (backfillUnsupportedCount >= 2) {
          backfillRetryAfterMs = nowMs + BACKFILL_COOLDOWN_MS;
        }
      }
    },
    onAfterSyncApplied: (appliedEntityTypes) => {
      const shouldMirror =
        !appliedEntityTypes ||
        appliedEntityTypes.length === 0 ||
        appliedEntityTypes.some((type) => MIRRORED_ENTITY_TYPES.has(type));
      if (shouldMirror) {
        onMirrorMutation?.();
      }
      void events
        .publish(DESKTOP_LOCAL_DATA_CHANGED_EVENT, {
          source: 'sync',
          workspaceId,
          ...(appliedEntityTypes ? { entityTypes: appliedEntityTypes } : {}),
        } satisfies DesktopLocalDataChangedPayload)
        .catch(() => undefined);
    },
    pollIntervalMs: options.pollIntervalMs,
  });
  syncControllerRef = syncController;
  if (initialSyncConfig.cloudWorkspaceId) {
    syncController.setWorkspaceTarget(initialSyncConfig.cloudWorkspaceId);
  }

  const updateSyncEndpoint = (endpoint: string): GraphQLSyncTransport => {
    syncTransport = buildSyncTransport(endpoint);
    syncController.setRemote(syncTransport);
    return syncTransport;
  };

  const getSyncConfig = (): Promise<DesktopSyncConfig> =>
    readStoredSyncConfig(storage, workspaceId, defaultServerUrl);

  const saveSyncConfig = async (
    patch: Partial<DesktopSyncConfig>,
  ): Promise<DesktopSyncConfig> => {
    const current = await getSyncConfig();
    const next = mergeSyncConfig(current, patch);
    await writeStoredSyncConfig(storage, workspaceId, next);
    if (next.serverUrl.trim().length > 0) {
      updateSyncEndpoint(next.serverUrl);
    }
    syncController.setWorkspaceTarget(next.cloudWorkspaceId ?? workspaceId);
    if (!next.autoSyncEnabled) {
      syncController.stop();
    } else if (next.cloudWorkspaceId) {
      const token = await keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
      if (token && token.trim().length > 0) {
        syncController.start();
      }
    }
    return next;
  };

  const getRemoteCloudPlanStatus =
    async (): Promise<RemoteWorkspacePlanStatus | null> => {
      const config = await getSyncConfig();
      if (
        !config.cloudWorkspaceId ||
        !isManagedCloudHost(config.serverUrl)
      ) {
        return null;
      }
      const token = await keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
      if (!token || token.trim().length === 0) {
        return config.cachedCloudPlan;
      }
      try {
        const remotePlan = await fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: config.serverUrl,
          token,
          workspaceId: config.cloudWorkspaceId,
          fetchImpl: effectiveFetch,
        });
        await saveSyncConfig({ cachedCloudPlan: remotePlan });
        return remotePlan;
      } catch {
        return config.cachedCloudPlan;
      }
    };

  const signInAndLoadCloudWorkspaces = async (
    input: SignInAndLoadWorkspacesInput,
  ): Promise<SignInAndLoadWorkspacesResult> => {
    const authResult = await signInToCloudServer({
      serverUrl: input.serverUrl,
      email: input.email,
      password: input.password,
      fetchImpl: effectiveFetch,
    });
    await keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, authResult.token);
    await saveSyncConfig({
      serverUrl: authResult.graphqlEndpoint,
      accountUserId: authResult.user.id || null,
      accountEmail: authResult.user.email,
      accountName: authResult.user.name,
      accountImage: authResult.user.image,
    });
    const workspaces = await fetchRemoteWorkspaces({
      graphqlEndpoint: authResult.graphqlEndpoint,
      token: authResult.token,
      fetchImpl: effectiveFetch,
    });
    return {
      user: authResult.user,
      serverOrigin: authResult.serverOrigin,
      graphqlEndpoint: authResult.graphqlEndpoint,
      workspaces,
    };
  };

  const connectWithApiKeyAndLoadWorkspaces = async (
    input: ConnectWithApiKeyAndLoadWorkspacesInput,
  ): Promise<SignInAndLoadWorkspacesResult> => {
    const result = await connectWithApiKey({
      serverUrl: input.serverUrl,
      apiKey: input.apiKey,
      fetchImpl: effectiveFetch,
    });
    await keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, result.token);
    await saveSyncConfig({
      serverUrl: result.graphqlEndpoint,
      accountUserId: result.user.id || null,
      accountEmail: result.user.email,
      accountName: result.user.name,
      accountImage: result.user.image,
    });
    return {
      user: result.user,
      serverOrigin: result.serverOrigin,
      graphqlEndpoint: result.graphqlEndpoint,
      workspaces: result.workspaces,
    };
  };

  const connectWithBearerTokenAndLoadWorkspaces = async (
    input: ConnectWithBearerTokenAndLoadWorkspacesInput,
  ): Promise<SignInAndLoadWorkspacesResult> => {
    const result = await connectWithBearerToken({
      serverUrl: input.serverUrl,
      token: input.token,
      fetchImpl: effectiveFetch,
    });
    await keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, result.token);
    await saveSyncConfig({
      serverUrl: result.graphqlEndpoint,
      accountUserId: result.user.id || null,
      accountEmail: result.user.email,
      accountName: result.user.name,
      accountImage: result.user.image,
    });
    return {
      user: result.user,
      serverOrigin: result.serverOrigin,
      graphqlEndpoint: result.graphqlEndpoint,
      workspaces: result.workspaces,
    };
  };

  const ensureRemoteAccountIdentity = async (): Promise<string | null> => {
    const config = await getSyncConfig();
    if (config.accountUserId) {
      return config.accountUserId;
    }
    const token = await keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
    const normalizedToken = token ? normalizeBearerToken(token) : '';
    if (!normalizedToken || !config.serverUrl.trim()) {
      return null;
    }
    try {
      const result = await connectWithBearerToken({
        serverUrl: config.serverUrl,
        token: normalizedToken,
        fetchImpl: effectiveFetch,
      });
      const resolvedId = result.user.id || null;
      await saveSyncConfig({
        accountUserId: resolvedId,
        accountEmail: config.accountEmail ?? result.user.email,
        accountName: config.accountName ?? result.user.name,
        accountImage: config.accountImage ?? result.user.image,
      });
      return resolvedId;
    } catch {
      return null;
    }
  };

  const executeRemoteGraphQL = async <TData = Record<string, unknown>>(
    query: string,
    variables?: Record<string, unknown>,
    operationName?: string,
  ): Promise<GraphQLRemoteResult<TData>> => {
    const [config, token] = await Promise.all([
      getSyncConfig(),
      keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
    ]);
    const normalizedToken = token ? normalizeBearerToken(token) : '';
    if (!normalizedToken) {
      throw new Error('No bearer token configured for remote server.');
    }
    if (!config.serverUrl.trim()) {
      throw new Error('No remote server URL configured.');
    }
    const { graphqlEndpoint } = normalizeServerOrigin(config.serverUrl);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${normalizedToken}`,
    };
    if (config.cloudWorkspaceId) {
      headers['x-workspace-id'] = config.cloudWorkspaceId;
    }
    const response = await remoteFetch(graphqlEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query,
        ...(variables ? { variables } : {}),
        ...(operationName ? { operationName } : {}),
      }),
    });
    if (!response.ok) {
      throw new Error(`Remote GraphQL request failed with HTTP ${response.status}.`);
    }
    const body = (await response.json()) as GraphQLRemoteResult<TData>;
    return {
      data: body?.data ?? null,
      ...(body?.errors ? { errors: body.errors } : {}),
    };
  };

  const loadCloudWorkspaces = async (): Promise<RemoteWorkspaceSummary[]> => {
    const [config, token] = await Promise.all([
      getSyncConfig(),
      keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
    ]);
    if (!token || token.trim().length === 0) {
      throw new Error('Please connect an account before loading workspaces.');
    }
    if (!config.serverUrl || config.serverUrl.trim().length === 0) {
      throw new Error('Configure a server URL before loading workspaces.');
    }
    return fetchRemoteWorkspaces({
      graphqlEndpoint: config.serverUrl,
      token,
      fetchImpl: effectiveFetch,
    });
  };

  const applyLinkedIdentity = async (
    config: DesktopSyncConfig,
    workspaceMeta?: Pick<RemoteWorkspaceSummary, 'name' | 'slug' | 'logo'>,
  ): Promise<void> => {
    const userPatch: {
      name?: string;
      email?: string;
      image?: string | null;
    } = {};
    if (config.accountName) userPatch.name = config.accountName;
    if (config.accountEmail) userPatch.email = config.accountEmail;
    if (config.accountImage !== null) userPatch.image = config.accountImage;

    if (Object.keys(userPatch).length > 0) {
      await persistence.repositories.users.update(userId, userPatch);
      if (userPatch.email) {
        await executor.execute(
          'UPDATE "Member" SET "email" = ? WHERE "userId" = ?',
          [userPatch.email, userId],
        );
      }
      currentActor = {
        ...currentActor,
        ...(userPatch.name !== undefined ? { name: userPatch.name } : {}),
        ...(userPatch.email !== undefined ? { email: userPatch.email } : {}),
      };
    }

    if (workspaceMeta?.name) {
      await executor.execute(
        'UPDATE "Organization" SET "name" = ?, "logo" = ? WHERE "id" = ?',
        [workspaceMeta.name, workspaceMeta.logo ?? null, workspaceId],
      );
    }
  };

  const linkCloudWorkspace = async (
    cloudWorkspaceId: string,
    linkOptions: LinkCloudWorkspaceOptions = {},
  ): Promise<LinkCloudWorkspaceResult> => {
    const trimmedWorkspaceId = cloudWorkspaceId.trim();
    if (!trimmedWorkspaceId) {
      throw new Error('Cloud workspace ID is required.');
    }
    const token = await keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
    if (!token || token.trim().length === 0) {
      throw new Error(
        'Please sign in to a cloud server before linking a workspace.',
      );
    }
    const currentConfig = await getSyncConfig();
    const localSnapshot = await kernel.executeQuery<WorkspaceClaimSnapshot>(
      'sync.exportWorkspaceSnapshot',
      { workspaceId },
      currentActor,
    );
    const wasUntouchedDefault = isUntouchedDefaultSnapshot(
      localSnapshot,
      projectId,
      folderId,
    );

    const claim = wasUntouchedDefault
      ? {
          localWorkspaceId: workspaceId,
          cloudWorkspaceId: trimmedWorkspaceId,
          localUserId: userId,
          cloudUserId: '',
          deviceId,
          cursorSeq: 0,
          remappedCounts: {},
        }
      : await syncController.claimWorkspace({
          cloudWorkspaceId: trimmedWorkspaceId,
        });

    const importRes =
      await syncController.importRemoteWorkspaceSnapshot(trimmedWorkspaceId);
    const { importedCount } = importRes;

    if (wasUntouchedDefault && importedCount > 0) {
      const activeProjects = await persistence.repositories.projects.list({
        organizationId: workspaceId,
        includeDeleted: false,
      });
      if (activeProjects.some((proj) => proj.id !== projectId)) {
        const defaultFolder = await persistence.repositories.folders.findById(
          folderId,
          { includeDeleted: true },
        );
        if (defaultFolder && defaultFolder.deletedAt === null) {
          await persistence.repositories.folders.softDelete(
            folderId,
            clock.now(),
          );
        }
        const defaultProject = await persistence.repositories.projects.findById(
          projectId,
          { includeDeleted: true },
        );
        if (defaultProject && defaultProject.deletedAt === null) {
          await persistence.repositories.projects.softDelete(
            projectId,
            clock.now(),
          );
        }
      }
    }

    await applyLinkedIdentity(currentConfig, linkOptions.workspace);
    await saveSyncConfig({
      cloudWorkspaceId: trimmedWorkspaceId,
      cloudWorkspaceName:
        linkOptions.workspace?.name ?? currentConfig.cloudWorkspaceName,
      cloudWorkspaceLogo:
        linkOptions.workspace !== undefined
          ? (linkOptions.workspace.logo ?? null)
          : currentConfig.cloudWorkspaceLogo,
      autoSyncEnabled: linkOptions.autoSync ?? true,
      cachedCloudPlan:
        currentConfig.cloudWorkspaceId === trimmedWorkspaceId
          ? currentConfig.cachedCloudPlan
          : null,
      uploadsBackfilledForWorkspaceId:
        importRes.supported && importRes.failedDownloads === 0
          ? formatUploadsBackfillMarker(trimmedWorkspaceId)
          : null,
    });
    const sync = await syncController.syncNow();
    return { claim, importedCount, sync };
  };

  const disconnectCloudSync = async (): Promise<void> => {
    syncController.stop();
    await keychain.delete(DEFAULT_SYNC_TOKEN_ACCOUNT);
    await saveSyncConfig({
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
    syncController.resetToIdle();
  };

  const vaultBridge = new DesktopVaultBridge({
    transport,
    kernel,
    getActor: () => currentActor,
    defaultProjectId: projectId,
    workspaceId,
    events,
    logger,
    docFormat,
    onEvent: options.onVaultEvent,
  });
  onMirrorMutation = () => {
    vaultBridge.scheduleWorkspaceMirror(workspaceId);
  };
  onSingleDocMirrorMutation = (docId) => {
    if (docId) {
      vaultBridge.scheduleDocumentMirror(workspaceId, docId);
    } else {
      vaultBridge.scheduleWorkspaceMirror(workspaceId);
    }
  };

  const setWorkspaceMirrorEnabled = async (
    enabled: boolean,
  ): Promise<{
    status: VaultStatus;
    summary: WorkspaceMirrorSummary | null;
  }> => {
    const status = await invokeStorageSetWorkspaceMirror(
      transport.invoke,
      enabled,
    );
    vaultBridge.setAutoMirrorEnabled(enabled);
    if (!enabled) {
      return { status, summary: null };
    }
    const summary = await vaultBridge.syncWorkspaceMirror(workspaceId);
    return { status, summary };
  };

  const syncWorkspaceMirrorNow = (): Promise<WorkspaceMirrorSummary> =>
    vaultBridge.syncWorkspaceMirror(workspaceId);

  let mcpBridgeRef: DesktopMcpBridge | null = null;
  let pluginManagerRef: DesktopPluginManager | null = null;

  const runtime: DesktopRuntime = {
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
    get mcpBridge(): DesktopMcpBridge {
      return mcpBridgeRef!;
    },
    get pluginManager(): DesktopPluginManager {
      return pluginManagerRef!;
    },
    remoteFetch,
    get actor(): ActorContext {
      return currentActor;
    },
    workspaceId,
    userId,
    projectId,
    folderId,
    deviceId,
    sqliteInfo: () => invokeSqliteInfo(transport.invoke),
    updateSyncEndpoint,
    getSyncConfig,
    saveSyncConfig,
    getRemoteCloudPlanStatus,
    signInAndLoadCloudWorkspaces,
    connectWithApiKeyAndLoadWorkspaces,
    connectWithBearerTokenAndLoadWorkspaces,
    ensureRemoteAccountIdentity,
    executeRemoteGraphQL,
    loadCloudWorkspaces,
    linkCloudWorkspace,
    disconnectCloudSync,
    storageConfig: () => invokeStorageGetConfig(transport.invoke),
    pickDirectory: (title?: string, defaultPath?: string) =>
      invokeStoragePickDirectory(transport.invoke, { title, defaultPath }),
    setDataDir: async (newDataDir: string | null, migrateExisting?: boolean) => {
      const result = await invokeStorageSetDataDir(transport.invoke, {
        newDataDir,
        migrateExisting,
      });
      if (vaultBridge.isAutoMirrorEnabled()) {
        vaultBridge.scheduleWorkspaceMirror(workspaceId);
      }
      return result;
    },
    setWorkspaceMirrorEnabled,
    syncWorkspaceMirrorNow,
    getMcpStatus: () => invokeMcpStatus(transport.invoke),
    configureMcp: (input: ConfigureMcpInput) =>
      invokeMcpConfigure(transport.invoke, input),
    getLocalMcpToken: () => mcpBridgeRef!.getOrCreateLocalToken(),
    regenerateLocalMcpToken: () => mcpBridgeRef!.regenerateLocalToken(),
    openExternalUrl: async (url: string): Promise<void> => {
      if (!url.startsWith('https://')) {
        throw new Error("External URL must start with 'https://'.");
      }
      if (isTauriRuntime()) {
        await invokeOpenExternalUrl(transport.invoke, url);
        return;
      }
      globalThis.open?.(url, '_blank', 'noopener,noreferrer');
    },
    saveBlobToDisk: (bucket: string, key: string, suggestedFilename: string) =>
      invokeBlobSaveToDisk(transport.invoke, {
        bucket,
        key,
        suggestedFilename,
      }),
    saveUrlToDisk: async (url: string, suggestedFilename: string) => {
      const headers: Array<[string, string]> = [];
      try {
        const cfg = await getSyncConfig();
        const rawToken = await keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
        const token = rawToken ? normalizeBearerToken(rawToken) : '';
        if (token && cfg.serverUrl.trim()) {
          const targetOrigin = new URL(url).origin;
          const serverOrigin = new URL(cfg.serverUrl).origin;
          if (targetOrigin === serverOrigin) {
            headers.push(['Authorization', `Bearer ${token}`]);
          }
        }
      } catch {
        // Proceed without auth header if URL/config cannot be parsed.
      }
      return invokeNetSaveUrlToDisk(transport.invoke, {
        url,
        suggestedFilename,
        headers,
      });
    },
    cacheRemoteAssetToBlob: async (url: string, mimeType?: string) => {
      const bucket = 'preview-cache';
      const key = await buildPreviewCacheKey(url, mimeType);
      if (await blobs.exists(bucket, key)) {
        return { bucket, key, url: blobs.getPublicUrl(bucket, key) };
      }

      const headers: Array<[string, string]> = [];
      try {
        const cfg = await getSyncConfig();
        const rawToken = await keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT);
        const token = rawToken ? normalizeBearerToken(rawToken) : '';
        if (token && cfg.serverUrl.trim()) {
          const targetOrigin = new URL(url).origin;
          const serverOrigin = new URL(cfg.serverUrl).origin;
          if (targetOrigin === serverOrigin) {
            headers.push(['Authorization', `Bearer ${token}`]);
          }
        }
      } catch {
        // Proceed without auth header if URL/config cannot be parsed.
      }

      if (isTauriRuntime()) {
        const put = await invokeNetDownloadToBlob(transport.invoke, {
          url,
          bucket,
          key,
          headers,
          ...(mimeType ? { contentType: mimeType } : {}),
        });
        return { bucket, key, url: put.url };
      }

      const response = await (options.fetchImpl ?? globalThis.fetch.bind(globalThis))(url, {
        method: 'GET',
        headers,
      });
      if (!response.ok) {
        throw new Error(`Failed to cache remote asset (HTTP ${response.status}).`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const effectiveMime =
        mimeType ??
        response.headers.get('content-type')?.split(';')[0]?.trim() ??
        undefined;
      const put = await blobs.putObjectWithResult(bucket, key, bytes, effectiveMime);
      return { bucket, key, url: put.url };
    },
    dispose: async (): Promise<void> => {
      syncController.dispose();
      vaultBridge.stopWatching();
      await mcpBridgeRef?.dispose();
      await kernel.shutdown();
    },
  };

  mcpBridgeRef = new DesktopMcpBridge({ runtime, logger });
  pluginManagerRef = new DesktopPluginManager({
    kernel,
    invoke: transport.invoke,
    logger,
    onChanged: (operation) => {
      void events.publish(DESKTOP_LOCAL_DATA_CHANGED_EVENT, {
        source: 'plugin',
        workspaceId,
        operation,
      });
    },
  });
  return runtime;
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
      try {
        const storage = await created.storageConfig();
        if (storage.workspaceMirrorEnabled) {
          created.vaultBridge.setAutoMirrorEnabled(true);
          created.vaultBridge.scheduleWorkspaceMirror(created.workspaceId);
        }
      } catch {
        // Minimal mock transports in unit tests may omit storage_get_config.
      }
      try {
        await created.pluginManager.loadInstalledPlugins();
      } catch {
        // Minimal mock transports in unit tests may omit plugins_list_installed.
      }
      try {
        await created.mcpBridge.start();
      } catch {
        // Minimal mock transports in unit tests may omit mcp_set_bridge_ready.
      }
      if (await shouldAutoStartSync(created)) {
        created.syncController.start();
      }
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

const PREVIEW_MIME_EXT_MAP: Readonly<Record<string, string>> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'image/svg+xml': '.svg',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/ogg': '.ogv',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/ogg': '.ogg',
  'application/pdf': '.pdf',
  'text/html': '.html',
  'text/markdown': '.md',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/json': '.json',
};

function inferPreviewExtension(url: string, mimeType?: string): string {
  try {
    const pathname = new URL(url).pathname;
    const match = /\.([a-zA-Z0-9]{1,8})$/.exec(pathname);
    if (match?.[1]) {
      return `.${match[1].toLowerCase()}`;
    }
  } catch {
    // Fall through to MIME lookup.
  }
  const normalizedMime = mimeType?.split(';')[0]?.trim().toLowerCase() ?? '';
  return PREVIEW_MIME_EXT_MAP[normalizedMime] ?? '';
}

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function buildPreviewCacheKey(
  url: string,
  mimeType?: string,
): Promise<string> {
  let digestHex: string;
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const encoded = new TextEncoder().encode(url);
    const buffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    digestHex = Array.from(new Uint8Array(buffer), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
  } else {
    digestHex = fnv1aHex(url);
  }
  return `${digestHex}${inferPreviewExtension(url, mimeType)}`;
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
