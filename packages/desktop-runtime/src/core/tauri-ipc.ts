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
