import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen as tauriListen } from '@tauri-apps/api/event';

export type TauriInvokeFn = (
  cmd: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

export interface TauriEventEnvelope<TPayload> {
  readonly payload: TPayload;
}

export type TauriUnlistenFn = () => void;

export type TauriListenFn = <TPayload = unknown>(
  event: string,
  handler: (event: TauriEventEnvelope<TPayload>) => void,
) => Promise<TauriUnlistenFn>;

export interface TauriIpcTransport {
  readonly invoke: TauriInvokeFn;
  readonly listen: TauriListenFn;
}

export interface SqliteInfo {
  readonly dbPath: string;
  readonly journalMode: string;
  readonly foreignKeys: boolean;
}

export interface DesktopStorageConfig {
  readonly dataDir: string;
  readonly defaultDataDir: string;
  readonly isCustomDataDir: boolean;
  readonly dbPath: string;
  readonly blobsDir: string;
  readonly vaultDir: string | null;
  readonly workspaceMirrorEnabled: boolean;
  readonly mcpEnabled: boolean;
  readonly mcpPort: number;
}

export interface DesktopMcpStatus {
  readonly enabled: boolean;
  readonly running: boolean;
  readonly port: number;
  readonly endpoint: string;
  readonly bridgeReady: boolean;
  readonly lastError: string | null;
}

export interface McpHttpRequestEvent {
  readonly requestId: string;
  readonly method: string;
  readonly path: string;
  readonly headers: Array<[string, string]>;
  readonly body: string;
}

export interface McpHttpResponseInput {
  readonly requestId: string;
  readonly status: number;
  readonly headers: Array<[string, string]>;
  readonly body: string;
}

export interface ConfigureMcpInput {
  readonly enabled: boolean;
  readonly port?: number;
}

export interface SetDataDirResult {
  readonly dataDir: string;
  readonly defaultDataDir: string;
  readonly isCustomDataDir: boolean;
  readonly dbPath: string;
  readonly blobsDir: string;
  readonly migratedFiles: number;
  readonly openedExisting: boolean;
}

export interface StoragePickDirectoryOptions {
  readonly title?: string;
  readonly defaultPath?: string;
}

export interface StorageSetDataDirOptions {
  readonly newDataDir: string | null;
  readonly migrateExisting?: boolean;
}

export interface BlobPutResult {
  readonly bucket: string;
  readonly key: string;
  readonly size: number;
  readonly url: string;
}

export interface BlobDeleteResult {
  readonly deleted: number;
}

export interface BlobInfo {
  readonly rootDir: string;
}

export interface VaultStatus {
  readonly vaultDir: string | null;
  readonly watching: boolean;
}

export interface VaultWriteNoteInput {
  readonly docId: string;
  readonly projectId: string;
  readonly folderId?: string | null;
  readonly title: string;
  readonly markdown: string;
  readonly updatedAt: string;
  readonly relativeDir?: string | null;
  readonly fileStem?: string | null;
}

export interface VaultWriteNoteResult {
  readonly relativePath: string;
}

export interface VaultDeleteNoteResult {
  readonly deleted: boolean;
}

export interface VaultMirrorAssetInput {
  readonly bucket: string;
  readonly key: string;
  readonly relativePath: string;
}

export interface VaultMirrorAssetResult {
  readonly relativePath: string;
  readonly bytes: number;
  readonly skipped: boolean;
}

export interface VaultPruneResult {
  readonly removedNotes: number;
  readonly removedAssets: number;
}

export interface VaultScannedNote {
  readonly docId: string | null;
  readonly projectId: string | null;
  readonly folderId: string | null;
  readonly title: string;
  readonly markdown: string;
  readonly relativePath: string;
  readonly updatedAt: string | null;
}

export interface VaultFileChangedEvent {
  readonly path: string;
  readonly relativePath: string;
  readonly kind: 'upsert' | 'delete';
  readonly docId: string | null;
  readonly projectId: string | null;
  readonly folderId: string | null;
  readonly title: string | null;
  readonly markdown: string | null;
}

export interface NetHttpRequestInput {
  readonly url: string;
  readonly method?: string;
  readonly headers?: ReadonlyArray<readonly [string, string]>;
  readonly body?: string | null;
}

export interface NetHttpResponsePayload {
  readonly status: number;
  readonly headers: Array<[string, string]>;
  readonly body: string;
}

export interface NetDownloadToBlobInput {
  readonly url: string;
  readonly bucket: string;
  readonly key: string;
  readonly headers?: ReadonlyArray<readonly [string, string]>;
  readonly contentType?: string;
}

export interface NetUploadBlobInput {
  readonly url: string;
  readonly bucket: string;
  readonly key: string;
  readonly method?: 'PUT' | 'POST';
  readonly headers?: ReadonlyArray<readonly [string, string]>;
  readonly contentType?: string;
}

export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}

export function createTauriIpcTransport(): TauriIpcTransport {
  return {
    invoke: (cmd, args) => tauriInvoke(cmd, args),
    listen: <TPayload = unknown>(
      event: string,
      handler: (event: TauriEventEnvelope<TPayload>) => void,
    ) =>
      tauriListen<TPayload>(event, (tauriEvent) => {
        handler({ payload: tauriEvent.payload });
      }),
  };
}

export async function invokeSqliteInfo(
  invoke: TauriInvokeFn,
): Promise<SqliteInfo> {
  const result = await invoke('sqlite_info');
  if (!result || typeof result !== 'object') {
    throw new Error('sqlite_info IPC command returned an invalid payload');
  }
  const rec = result as Record<string, unknown>;
  return {
    dbPath: typeof rec.dbPath === 'string' ? rec.dbPath : '',
    journalMode: typeof rec.journalMode === 'string' ? rec.journalMode : '',
    foreignKeys: rec.foreignKeys === true,
  };
}

export async function invokeStorageGetConfig(
  invoke: TauriInvokeFn,
): Promise<DesktopStorageConfig> {
  const result = await invoke('storage_get_config');
  if (!result || typeof result !== 'object') {
    throw new Error(
      'storage_get_config IPC command returned an invalid payload',
    );
  }
  const rec = result as Record<string, unknown>;
  return {
    dataDir: typeof rec.dataDir === 'string' ? rec.dataDir : '',
    defaultDataDir:
      typeof rec.defaultDataDir === 'string' ? rec.defaultDataDir : '',
    isCustomDataDir: rec.isCustomDataDir === true,
    dbPath: typeof rec.dbPath === 'string' ? rec.dbPath : '',
    blobsDir: typeof rec.blobsDir === 'string' ? rec.blobsDir : '',
    vaultDir: typeof rec.vaultDir === 'string' ? rec.vaultDir : null,
    workspaceMirrorEnabled: rec.workspaceMirrorEnabled === true,
    mcpEnabled: rec.mcpEnabled === true,
    mcpPort:
      typeof rec.mcpPort === 'number' &&
      Number.isFinite(rec.mcpPort) &&
      rec.mcpPort >= 1024
        ? rec.mcpPort
        : 47321,
  };
}

function parseMcpStatus(result: unknown, commandName: string): DesktopMcpStatus {
  if (!result || typeof result !== 'object') {
    throw new Error(`${commandName} IPC command returned an invalid payload`);
  }
  const rec = result as Record<string, unknown>;
  const port =
    typeof rec.port === 'number' && Number.isFinite(rec.port)
      ? rec.port
      : 47321;
  return {
    enabled: rec.enabled === true,
    running: rec.running === true,
    port,
    endpoint:
      typeof rec.endpoint === 'string'
        ? rec.endpoint
        : `http://127.0.0.1:${port}/mcp`,
    bridgeReady: rec.bridgeReady === true,
    lastError: typeof rec.lastError === 'string' ? rec.lastError : null,
  };
}

export async function invokeMcpStatus(
  invoke: TauriInvokeFn,
): Promise<DesktopMcpStatus> {
  const result = await invoke('mcp_status');
  return parseMcpStatus(result, 'mcp_status');
}

export async function invokeMcpConfigure(
  invoke: TauriInvokeFn,
  input: ConfigureMcpInput,
): Promise<DesktopMcpStatus> {
  const args: Record<string, unknown> = { enabled: input.enabled };
  if (input.port !== undefined) {
    args.port = input.port;
  }
  const result = await invoke('mcp_configure', args);
  return parseMcpStatus(result, 'mcp_configure');
}

export async function invokeMcpHttpRespond(
  invoke: TauriInvokeFn,
  response: McpHttpResponseInput,
): Promise<boolean> {
  const result = await invoke('mcp_http_respond', { response });
  return result === true;
}

export async function invokeMcpSetBridgeReady(
  invoke: TauriInvokeFn,
  ready: boolean,
): Promise<DesktopMcpStatus> {
  const result = await invoke('mcp_set_bridge_ready', { ready });
  return parseMcpStatus(result, 'mcp_set_bridge_ready');
}

export async function invokeStorageSetWorkspaceMirror(
  invoke: TauriInvokeFn,
  enabled: boolean,
): Promise<VaultStatus> {
  const result = await invoke('storage_set_workspace_mirror', { enabled });
  if (!result || typeof result !== 'object') {
    throw new Error(
      'storage_set_workspace_mirror IPC command returned an invalid payload',
    );
  }
  const rec = result as Record<string, unknown>;
  return {
    vaultDir: typeof rec.vaultDir === 'string' ? rec.vaultDir : null,
    watching: rec.watching === true,
  };
}

export async function invokeStoragePickDirectory(
  invoke: TauriInvokeFn,
  options: StoragePickDirectoryOptions = {},
): Promise<string | null> {
  const args: Record<string, unknown> = {};
  if (options.title !== undefined) {
    args.title = options.title;
  }
  if (options.defaultPath !== undefined) {
    args.defaultPath = options.defaultPath;
  }
  const result = await invoke('storage_pick_directory', args);
  if (result === null || result === undefined) {
    return null;
  }
  if (typeof result !== 'string') {
    throw new Error(
      'storage_pick_directory IPC command must return a string or null',
    );
  }
  return result.length > 0 ? result : null;
}

export async function invokeStorageSetDataDir(
  invoke: TauriInvokeFn,
  options: StorageSetDataDirOptions,
): Promise<SetDataDirResult> {
  const args: Record<string, unknown> = {
    newDataDir: options.newDataDir,
  };
  if (options.migrateExisting !== undefined) {
    args.migrateExisting = options.migrateExisting;
  }
  const result = await invoke('storage_set_data_dir', args);
  if (!result || typeof result !== 'object') {
    throw new Error(
      'storage_set_data_dir IPC command returned an invalid payload',
    );
  }
  const rec = result as Record<string, unknown>;
  return {
    dataDir: typeof rec.dataDir === 'string' ? rec.dataDir : '',
    defaultDataDir:
      typeof rec.defaultDataDir === 'string' ? rec.defaultDataDir : '',
    isCustomDataDir: rec.isCustomDataDir === true,
    dbPath: typeof rec.dbPath === 'string' ? rec.dbPath : '',
    blobsDir: typeof rec.blobsDir === 'string' ? rec.blobsDir : '',
    migratedFiles:
      typeof rec.migratedFiles === 'number' && Number.isFinite(rec.migratedFiles)
        ? rec.migratedFiles
        : 0,
    openedExisting: rec.openedExisting === true,
  };
}

const NULL_BODY_STATUSES = new Set([204, 205, 304]);

function normalizeFetchHeaders(
  headers?: HeadersInit,
): Array<[string, string]> {
  if (!headers) {
    return [];
  }
  if (headers instanceof Headers) {
    return Array.from(headers.entries());
  }
  if (Array.isArray(headers)) {
    return headers.map(([name, value]) => [String(name), String(value)]);
  }
  return Object.entries(headers).map(([name, value]) => [name, String(value)]);
}

export async function invokeNetHttpRequest(
  invoke: TauriInvokeFn,
  input: NetHttpRequestInput,
): Promise<NetHttpResponsePayload> {
  const result = await invoke('net_http_request', {
    url: input.url,
    method: (input.method ?? 'GET').toUpperCase(),
    headers: input.headers ? input.headers.map(([k, v]) => [k, v]) : [],
    body: input.body ?? null,
  });
  if (!result || typeof result !== 'object') {
    throw new Error('net_http_request IPC command returned an invalid payload');
  }
  const rec = result as Record<string, unknown>;
  if (
    typeof rec.status !== 'number' ||
    !Number.isFinite(rec.status) ||
    !Array.isArray(rec.headers) ||
    typeof rec.body !== 'string'
  ) {
    throw new Error('net_http_request IPC command returned an invalid payload');
  }
  const headers: Array<[string, string]> = [];
  for (const entry of rec.headers) {
    if (
      Array.isArray(entry) &&
      entry.length >= 2 &&
      typeof entry[0] === 'string' &&
      typeof entry[1] === 'string'
    ) {
      headers.push([entry[0], entry[1]]);
    }
  }
  return {
    status: rec.status,
    headers,
    body: rec.body,
  };
}

export async function invokeNetDownloadToBlob(
  invoke: TauriInvokeFn,
  input: NetDownloadToBlobInput,
): Promise<BlobPutResult> {
  const args: Record<string, unknown> = {
    url: input.url,
    bucket: input.bucket,
    key: input.key,
    headers: input.headers ? input.headers.map(([k, v]) => [k, v]) : [],
  };
  if (input.contentType) {
    args.contentType = input.contentType;
  }
  const result = await invoke('net_download_to_blob', args);
  if (!result || typeof result !== 'object') {
    throw new Error(
      'net_download_to_blob IPC command returned an invalid payload',
    );
  }
  const rec = result as Record<string, unknown>;
  if (
    typeof rec.bucket !== 'string' ||
    typeof rec.key !== 'string' ||
    typeof rec.size !== 'number' ||
    typeof rec.url !== 'string'
  ) {
    throw new Error(
      'net_download_to_blob IPC command returned an invalid payload',
    );
  }
  return {
    bucket: rec.bucket,
    key: rec.key,
    size: rec.size,
    url: rec.url,
  };
}

export async function invokeNetUploadBlob(
  invoke: TauriInvokeFn,
  input: NetUploadBlobInput,
): Promise<NetHttpResponsePayload> {
  const args: Record<string, unknown> = {
    url: input.url,
    bucket: input.bucket,
    key: input.key,
    method: input.method ?? 'PUT',
    headers: input.headers ? input.headers.map(([k, v]) => [k, v]) : [],
  };
  if (input.contentType) {
    args.contentType = input.contentType;
  }
  const result = await invoke('net_upload_blob', args);
  if (!result || typeof result !== 'object') {
    throw new Error('net_upload_blob IPC command returned an invalid payload');
  }
  const rec = result as Record<string, unknown>;
  if (
    typeof rec.status !== 'number' ||
    !Number.isFinite(rec.status) ||
    !Array.isArray(rec.headers) ||
    typeof rec.body !== 'string'
  ) {
    throw new Error('net_upload_blob IPC command returned an invalid payload');
  }
  const headers: Array<[string, string]> = [];
  for (const entry of rec.headers) {
    if (
      Array.isArray(entry) &&
      entry.length >= 2 &&
      typeof entry[0] === 'string' &&
      typeof entry[1] === 'string'
    ) {
      headers.push([entry[0], entry[1]]);
    }
  }
  return {
    status: rec.status,
    headers,
    body: rec.body,
  };
}

export interface PluginManifestPayload {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly author: string;
  readonly category: string;
  readonly homepage?: string | null;
  readonly permissions: string[];
  readonly entry: string;
  readonly commands?: unknown;
  readonly queries?: unknown;
  readonly uiContributions?: unknown;
}

export interface InstalledPluginRecord {
  readonly id: string;
  readonly manifest: PluginManifestPayload;
  readonly enabled: boolean;
  readonly approvedPermissions: string[];
  readonly unverifiedRiskAccepted?: boolean;
  readonly needsReapproval: boolean;
  readonly installedAt: string;
  readonly source: string;
  readonly pluginDir: string;
}

export interface PluginEntryPayload {
  readonly id: string;
  readonly manifest: PluginManifestPayload;
  readonly entryCode: string;
  readonly enabled: boolean;
  readonly approvedPermissions: string[];
  readonly unverifiedRiskAccepted?: boolean;
  readonly needsReapproval: boolean;
  readonly source: string;
}

export interface InspectedPluginFolder {
  readonly manifest: PluginManifestPayload;
  readonly entryPath: string;
  readonly entrySizeBytes: number;
  readonly alreadyInstalled: boolean;
}

export interface InstallPluginBundleInput {
  readonly manifestJson: string;
  readonly entryCode: string;
  readonly source: string;
  readonly approvedPermissions: readonly string[];
  readonly enableAfterInstall: boolean;
  readonly unverifiedRiskAccepted?: boolean;
}

export interface InstallPluginFromFolderInput {
  readonly folderPath: string;
  readonly approvedPermissions: readonly string[];
  readonly enableAfterInstall: boolean;
  readonly unverifiedRiskAccepted?: boolean;
}

export interface SetPluginEnabledIpcInput {
  readonly pluginId: string;
  readonly enabled: boolean;
  readonly approvedPermissions?: readonly string[];
  readonly unverifiedRiskAccepted?: boolean;
}

export interface RemovedUnsafeNoticeRecord {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly version: string;
  readonly advisoryId: string;
  readonly reason: string;
  readonly removedAt: string;
}

export interface PurgeUnsafePluginInput {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly version: string;
  readonly advisoryId: string;
  readonly reason: string;
}

export async function invokePluginsListInstalled(
  invoke: TauriInvokeFn,
): Promise<InstalledPluginRecord[]> {
  const result = await invoke('plugins_list_installed');
  return Array.isArray(result) ? (result as InstalledPluginRecord[]) : [];
}

export async function invokePluginsReadEntry(
  invoke: TauriInvokeFn,
  pluginId: string,
): Promise<PluginEntryPayload> {
  const result = await invoke('plugins_read_entry', { pluginId });
  if (!result || typeof result !== 'object') {
    throw new Error('plugins_read_entry IPC command returned an invalid payload');
  }
  return result as PluginEntryPayload;
}

export async function invokePluginsInstallBundle(
  invoke: TauriInvokeFn,
  input: InstallPluginBundleInput,
): Promise<InstalledPluginRecord> {
  const result = await invoke('plugins_install_bundle', {
    manifestJson: input.manifestJson,
    entryCode: input.entryCode,
    source: input.source,
    approvedPermissions: [...input.approvedPermissions],
    enableAfterInstall: input.enableAfterInstall,
    ...(input.unverifiedRiskAccepted !== undefined
      ? { unverifiedRiskAccepted: input.unverifiedRiskAccepted }
      : {}),
  });
  if (!result || typeof result !== 'object') {
    throw new Error(
      'plugins_install_bundle IPC command returned an invalid payload',
    );
  }
  return result as InstalledPluginRecord;
}

export async function invokePluginsInspectFolder(
  invoke: TauriInvokeFn,
  folderPath: string,
): Promise<InspectedPluginFolder> {
  const result = await invoke('plugins_inspect_folder', { folderPath });
  if (!result || typeof result !== 'object') {
    throw new Error(
      'plugins_inspect_folder IPC command returned an invalid payload',
    );
  }
  return result as InspectedPluginFolder;
}

export async function invokePluginsInstallFromFolder(
  invoke: TauriInvokeFn,
  input: InstallPluginFromFolderInput,
): Promise<InstalledPluginRecord> {
  const result = await invoke('plugins_install_from_folder', {
    folderPath: input.folderPath,
    approvedPermissions: [...input.approvedPermissions],
    enableAfterInstall: input.enableAfterInstall,
    ...(input.unverifiedRiskAccepted !== undefined
      ? { unverifiedRiskAccepted: input.unverifiedRiskAccepted }
      : {}),
  });
  if (!result || typeof result !== 'object') {
    throw new Error(
      'plugins_install_from_folder IPC command returned an invalid payload',
    );
  }
  return result as InstalledPluginRecord;
}

export async function invokePluginsSetEnabled(
  invoke: TauriInvokeFn,
  input: SetPluginEnabledIpcInput,
): Promise<InstalledPluginRecord> {
  const result = await invoke('plugins_set_enabled', {
    pluginId: input.pluginId,
    enabled: input.enabled,
    ...(input.approvedPermissions
      ? { approvedPermissions: [...input.approvedPermissions] }
      : {}),
    ...(input.unverifiedRiskAccepted !== undefined
      ? { unverifiedRiskAccepted: input.unverifiedRiskAccepted }
      : {}),
  });
  if (!result || typeof result !== 'object') {
    throw new Error(
      'plugins_set_enabled IPC command returned an invalid payload',
    );
  }
  return result as InstalledPluginRecord;
}

export async function invokePluginsUninstall(
  invoke: TauriInvokeFn,
  pluginId: string,
): Promise<boolean> {
  return (await invoke('plugins_uninstall', { pluginId })) === true;
}

export async function invokePluginsPurgeUnsafe(
  invoke: TauriInvokeFn,
  input: PurgeUnsafePluginInput,
): Promise<boolean> {
  return (
    (await invoke('plugins_purge_unsafe', {
      pluginId: input.pluginId,
      pluginName: input.pluginName,
      version: input.version,
      advisoryId: input.advisoryId,
      reason: input.reason,
    })) === true
  );
}

export async function invokePluginsListRemovedUnsafe(
  invoke: TauriInvokeFn,
): Promise<RemovedUnsafeNoticeRecord[]> {
  const result = await invoke('plugins_list_removed_unsafe');
  return Array.isArray(result) ? (result as RemovedUnsafeNoticeRecord[]) : [];
}

export async function invokePluginsDismissRemovedNotice(
  invoke: TauriInvokeFn,
  pluginId: string,
): Promise<boolean> {
  return (
    (await invoke('plugins_dismiss_removed_notice', { pluginId })) === true
  );
}

export const UPDATER_PROGRESS_EVENT = 'updater:download-progress';

export type UpdaterProgressStage = 'downloading' | 'installing' | 'restarting';

export interface AppUpdateInfo {
  readonly currentVersion: string;
  readonly updateAvailable: boolean;
  readonly version: string | null;
  readonly date: string | null;
  readonly body: string | null;
}

export interface UpdaterProgressEvent {
  readonly stage: UpdaterProgressStage;
  readonly downloadedBytes: number;
  readonly totalBytes: number | null;
  readonly percent: number | null;
}

export async function invokeUpdaterCurrentVersion(
  invoke: TauriInvokeFn,
): Promise<string> {
  const result = await invoke('updater_current_version');
  if (typeof result !== 'string' || !result) {
    throw new Error('updater_current_version IPC command returned an invalid version');
  }
  return result;
}

export async function invokeUpdaterCheck(
  invoke: TauriInvokeFn,
): Promise<AppUpdateInfo> {
  const result = await invoke('updater_check');
  if (!result || typeof result !== 'object') {
    throw new Error('updater_check IPC command returned an invalid payload');
  }
  return result as AppUpdateInfo;
}

export async function invokeUpdaterInstallAndRelaunch(
  invoke: TauriInvokeFn,
): Promise<boolean> {
  return (await invoke('updater_install_and_relaunch')) === true;
}

export async function getDesktopAppVersion(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invokeUpdaterCurrentVersion(tauriInvoke);
}

export async function checkDesktopAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invokeUpdaterCheck(tauriInvoke);
}

export async function installDesktopAppUpdate(
  onProgress?: (event: UpdaterProgressEvent) => void,
  transport?: TauriIpcTransport,
): Promise<boolean> {
  if (!transport && !isTauriRuntime()) {
    return false;
  }
  const invoke = transport?.invoke ?? tauriInvoke;
  const listen = transport?.listen ?? (tauriListen as TauriListenFn);
  let unlisten: TauriUnlistenFn | null = null;
  if (onProgress) {
    unlisten = await listen<UpdaterProgressEvent>(
      UPDATER_PROGRESS_EVENT,
      (envelope) => {
        onProgress(envelope.payload);
      },
    );
  }
  try {
    return await invokeUpdaterInstallAndRelaunch(invoke);
  } finally {
    unlisten?.();
  }
}

export async function invokeOpenExternalUrl(
  invoke: TauriInvokeFn,
  url: string,
): Promise<void> {
  await invoke('open_external_url', { url });
}

export async function invokeBlobSaveToDisk(
  invoke: TauriInvokeFn,
  args: {
    readonly bucket: string;
    readonly key: string;
    readonly suggestedFilename: string;
  },
): Promise<string | null> {
  const result = await invoke('blob_save_to_disk', {
    bucket: args.bucket,
    key: args.key,
    suggestedFilename: args.suggestedFilename,
  });
  return typeof result === 'string' && result.length > 0 ? result : null;
}

export async function invokeNetSaveUrlToDisk(
  invoke: TauriInvokeFn,
  args: {
    readonly url: string;
    readonly suggestedFilename: string;
    readonly headers?: Array<[string, string]>;
  },
): Promise<string | null> {
  const result = await invoke('net_save_url_to_disk', {
    args: {
      url: args.url,
      suggestedFilename: args.suggestedFilename,
      headers: args.headers ?? [],
    },
  });
  return typeof result === 'string' && result.length > 0 ? result : null;
}

export function createTauriFetch(invoke: TauriInvokeFn): typeof fetch {
  return async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const isRequestObj =
      typeof Request !== 'undefined' && input instanceof Request;
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const method = (
      init?.method ?? (isRequestObj ? input.method : 'GET')
    ).toUpperCase();
    const headers = normalizeFetchHeaders(
      init?.headers ?? (isRequestObj ? input.headers : undefined),
    );
    let body: string | null = null;
    if (init?.body !== undefined && init.body !== null) {
      if (typeof init.body !== 'string') {
        throw new Error(
          'Tauri HTTP bridge only supports string request bodies.',
        );
      }
      body = init.body;
    }

    const res = await invokeNetHttpRequest(invoke, {
      url,
      method,
      headers,
      body,
    });
    return new Response(NULL_BODY_STATUSES.has(res.status) ? null : res.body, {
      status: res.status,
      headers: res.headers,
    });
  };
}
