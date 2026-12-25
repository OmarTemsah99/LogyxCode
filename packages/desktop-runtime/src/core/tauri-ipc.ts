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
}

export interface VaultWriteNoteResult {
  readonly relativePath: string;
}

export interface VaultDeleteNoteResult {
  readonly deleted: boolean;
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
