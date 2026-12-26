import {
  UPLOAD_BUCKET_MAP,
  UploadContext,
  type LoggerPort,
  type OutboundMutationTransformResult,
  type PluginStoragePort,
  type SyncChangeEntity,
  type SyncPushItemResult,
  type SyncPushMutationInput,
  type SyncPushResult,
  type WorkspaceClaimSnapshot,
} from '@logyx/core';
import { normalizeBearerToken } from './cloud-auth.client.js';
import type {
  GetRemoteUploadUrlInput,
  RemoteSignedUploadResult,
} from './graphql-sync.transport.js';
import type { TauriBlobStorageAdapter } from './tauri-blob.adapter.js';
import {
  invokeNetDownloadToBlob,
  invokeNetUploadBlob,
  isTauriRuntime,
  type TauriIpcTransport,
} from './tauri-ipc.js';

export const BLOB_URL_MAP_PLUGIN_ID = 'desktop.runtime';
export const BLOB_URL_MAP_NAMESPACE = 'desktop:blob-url-map';
export const BLOB_URL_MAP_KEY = 'map';

const DEFAULT_CONCURRENCY = 4;

export interface DesktopBlobSyncBridgeOptions {
  readonly blobs: TauriBlobStorageAdapter;
  readonly transport: TauriIpcTransport;
  readonly storage: PluginStoragePort;
  readonly workspaceId: string;
  readonly getServerUrl: () => Promise<string>;
  readonly getBearerToken: () => Promise<string | null>;
  readonly getRemoteUploadUrl: () =>
    | ((input: GetRemoteUploadUrlInput) => Promise<RemoteSignedUploadResult>)
    | undefined;
  readonly fetchImpl?: typeof fetch;
  readonly useTauriBlobHttp?: boolean;
  readonly logger?: LoggerPort;
  readonly concurrency?: number;
}

export function resolveUploadBucket(context: unknown): string {
  if (
    context === UploadContext.EDITOR_INLINE ||
    context === UploadContext.DOCUMENT_ATTACHMENT ||
    context === UploadContext.USER_AVATAR ||
    context === UploadContext.TICKET_ATTACHMENT ||
    context === UploadContext.BOARD_IMAGE
  ) {
    return UPLOAD_BUCKET_MAP[context];
  }
  return 'attachments';
}

export function parseLogyxBlobUrl(
  url: string,
): { bucket: string; key: string } | null {
  if (!url.startsWith('logyx-blob://')) {
    return null;
  }
  const withoutScheme = url.slice('logyx-blob://'.length);
  const queryStart = withoutScheme.indexOf('?');
  const hashStart = withoutScheme.indexOf('#');
  const cutPoints = [queryStart, hashStart].filter((idx) => idx >= 0);
  const pathPart =
    cutPoints.length > 0
      ? withoutScheme.slice(0, Math.min(...cutPoints))
      : withoutScheme;

  const firstSlash = pathPart.indexOf('/');
  if (firstSlash <= 0 || firstSlash === pathPart.length - 1) {
    return null;
  }

  try {
    const bucket = decodeURIComponent(pathPart.slice(0, firstSlash));
    const segments = pathPart
      .slice(firstSlash + 1)
      .split('/')
      .map((seg) => decodeURIComponent(seg));
    if (
      !bucket ||
      segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')
    ) {
      return null;
    }
    return { bucket, key: segments.join('/') };
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || Object.getPrototypeOf(proto) === null;
}

export function rewriteUrlsInValue<T>(
  value: T,
  replacements: ReadonlyMap<string, string>,
): T {
  if (replacements.size === 0 || value === null || value === undefined) {
    return value;
  }

  const ordered = Array.from(replacements.entries()).sort(
    ([a], [b]) => b.length - a.length,
  );

  const visit = (node: unknown): unknown => {
    if (typeof node === 'string') {
      const exact = replacements.get(node);
      if (exact !== undefined) {
        return exact;
      }
      let next = node;
      for (const [from, to] of ordered) {
        if (next.includes(from)) {
          next = next.split(from).join(to);
        }
      }
      return next;
    }
    if (Array.isArray(node)) {
      let changed = false;
      const mapped = node.map((item) => {
        const nextItem = visit(item);
        if (nextItem !== item) {
          changed = true;
        }
        return nextItem;
      });
      return changed ? mapped : node;
    }
    if (isPlainObject(node)) {
      let changed = false;
      const out: Record<string, unknown> = {};
      for (const [key, entry] of Object.entries(node)) {
        const nextEntry = visit(entry);
        if (nextEntry !== entry) {
          changed = true;
        }
        out[key] = nextEntry;
      }
      return changed ? out : node;
    }
    return node;
  };

  return visit(value) as T;
}

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        await worker(items[idx]!);
      }
    }),
  );
}

function getOriginOrNull(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function isHttpUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (value.startsWith('http://') || value.startsWith('https://'))
  );
}

export class DesktopBlobSyncBridge {
  private readonly useTauriBlobHttp: boolean;
  private readonly concurrency: number;

  constructor(private readonly options: DesktopBlobSyncBridgeOptions) {
    this.useTauriBlobHttp =
      options.useTauriBlobHttp ?? (isTauriRuntime() && !options.fetchImpl);
    this.concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  }

  private get fetchFn(): typeof fetch {
    return this.options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private get mapScope() {
    return {
      workspaceId: this.options.workspaceId,
      pluginId: BLOB_URL_MAP_PLUGIN_ID,
      namespace: BLOB_URL_MAP_NAMESPACE,
    };
  }

  private async readLocalToRemoteMap(): Promise<Record<string, string>> {
    const raw = await this.options.storage.get<Record<string, unknown>>(
      this.mapScope,
      BLOB_URL_MAP_KEY,
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string' && v.length > 0) {
        map[k] = v;
      }
    }
    return map;
  }

  private async recordLocalToRemoteMappings(
    entries: ReadonlyMap<string, string>,
  ): Promise<void> {
    if (entries.size === 0) {
      return;
    }
    const current = await this.readLocalToRemoteMap();
    let changed = false;
    for (const [localUrl, remoteUrl] of entries.entries()) {
      if (current[localUrl] !== remoteUrl) {
        current[localUrl] = remoteUrl;
        changed = true;
      }
    }
    if (changed) {
      await this.options.storage.set(this.mapScope, BLOB_URL_MAP_KEY, current);
    }
  }

  public async downloadRemoteBlob(
    remoteUrl: string,
    bucket: string,
    key: string,
    mimeType?: string,
  ): Promise<string> {
    const localUrl = this.options.blobs.getPublicUrl(bucket, key);
    if (await this.options.blobs.exists(bucket, key)) {
      return localUrl;
    }

    const headers: Array<[string, string]> = [];
    const [serverUrl, token] = await Promise.all([
      this.options.getServerUrl(),
      this.options.getBearerToken(),
    ]);
    const serverOrigin = getOriginOrNull(serverUrl);
    const targetOrigin = getOriginOrNull(remoteUrl);
    const normalizedToken = token ? normalizeBearerToken(token) : '';
    if (
      normalizedToken.length > 0 &&
      serverOrigin &&
      targetOrigin &&
      serverOrigin === targetOrigin
    ) {
      headers.push(['Authorization', `Bearer ${normalizedToken}`]);
    }

    if (this.useTauriBlobHttp) {
      const put = await invokeNetDownloadToBlob(this.options.transport.invoke, {
        url: remoteUrl,
        bucket,
        key,
        headers,
        ...(mimeType ? { contentType: mimeType } : {}),
      });
      return put.url;
    }

    const response = await this.fetchFn(remoteUrl, {
      method: 'GET',
      headers,
    });
    if (!response.ok) {
      throw new Error(`Failed to download blob (HTTP ${response.status}).`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const effectiveMime =
      mimeType ??
      response.headers.get('content-type')?.split(';')[0]?.trim() ??
      undefined;
    const put = await this.options.blobs.putObjectWithResult(
      bucket,
      key,
      bytes,
      effectiveMime,
    );
    return put.url;
  }

  public async uploadLocalBlob(
    uploadUrl: string,
    bucket: string,
    key: string,
    mimeType: string,
  ): Promise<void> {
    if (this.useTauriBlobHttp) {
      const res = await invokeNetUploadBlob(this.options.transport.invoke, {
        url: uploadUrl,
        bucket,
        key,
        method: 'PUT',
        contentType: mimeType,
      });
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`Failed to upload blob (HTTP ${res.status}).`);
      }
      return;
    }

    const bytes = await this.options.blobs.downloadObject(bucket, key);
    const response = await this.fetchFn(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType },
      body: new Blob([Uint8Array.from(bytes)], { type: mimeType }),
    });
    if (!response.ok) {
      throw new Error(`Failed to upload blob (HTTP ${response.status}).`);
    }
  }

  public async prepareSnapshotForLocalImport(
    snapshot: WorkspaceClaimSnapshot,
  ): Promise<{
    readonly snapshot: WorkspaceClaimSnapshot;
    readonly remoteToLocal: Map<string, string>;
    readonly failedDownloads: number;
  }> {
    const remoteToLocal = new Map<string, string>();
    const localToRemote = new Map<string, string>();
    const uploads = snapshot.uploads ?? [];
    let failedDownloads = 0;

    await runWithConcurrency(uploads, this.concurrency, async (upload) => {
      const remoteUrl = upload.url;
      const key = typeof upload.key === 'string' ? upload.key : '';
      if (!isHttpUrl(remoteUrl) || !key) {
        return;
      }
      const bucket = resolveUploadBucket(upload.context);
      const mimeType =
        typeof upload.mimeType === 'string' && upload.mimeType.trim().length > 0
          ? upload.mimeType.trim()
          : undefined;
      try {
        const localUrl = await this.downloadRemoteBlob(
          remoteUrl,
          bucket,
          key,
          mimeType,
        );
        remoteToLocal.set(remoteUrl, localUrl);
        localToRemote.set(localUrl, remoteUrl);
      } catch (error) {
        failedDownloads += 1;
        this.options.logger?.warn('Failed to download synced blob; keeping remote URL', {
          key,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    await this.recordLocalToRemoteMappings(localToRemote);

    if (remoteToLocal.size === 0) {
      return { snapshot, remoteToLocal, failedDownloads };
    }

    const nextSnapshot: WorkspaceClaimSnapshot = {
      ...snapshot,
      uploads: uploads.map((upload) => rewriteUrlsInValue(upload, remoteToLocal)),
      documents: snapshot.documents?.map((doc) =>
        rewriteUrlsInValue(doc, remoteToLocal),
      ),
      boardElements: snapshot.boardElements?.map((el) =>
        rewriteUrlsInValue(el, remoteToLocal),
      ),
      kanbanTickets: snapshot.kanbanTickets?.map((ticket) =>
        rewriteUrlsInValue(ticket, remoteToLocal),
      ),
    };

    return { snapshot: nextSnapshot, remoteToLocal, failedDownloads };
  }

  public async prepareInboundChanges(
    changes: readonly SyncChangeEntity[],
  ): Promise<SyncChangeEntity[]> {
    const remoteToLocal = new Map<string, string>();
    const localToRemote = new Map<string, string>();

    const uploadChanges = changes.filter(
      (change) => change.entityType === 'upload' && change.operation === 'upsert',
    );
    await runWithConcurrency(uploadChanges, this.concurrency, async (change) => {
      const remoteUrl = change.payload.url;
      const key = typeof change.payload.key === 'string' ? change.payload.key : '';
      if (!isHttpUrl(remoteUrl) || !key) {
        return;
      }
      const bucket = resolveUploadBucket(change.payload.context);
      const mimeType =
        typeof change.payload.mimeType === 'string' &&
        change.payload.mimeType.trim().length > 0
          ? change.payload.mimeType.trim()
          : undefined;
      try {
        const localUrl = await this.downloadRemoteBlob(
          remoteUrl,
          bucket,
          key,
          mimeType,
        );
        remoteToLocal.set(remoteUrl, localUrl);
        localToRemote.set(localUrl, remoteUrl);
      } catch (error) {
        this.options.logger?.warn('Failed to download inbound blob; keeping remote URL', {
          key,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    await this.recordLocalToRemoteMappings(localToRemote);

    if (remoteToLocal.size === 0) {
      return [...changes];
    }

    return changes.map((change) => {
      if (
        change.entityType === 'upload' ||
        change.entityType === 'document' ||
        change.entityType === 'boardElement' ||
        change.entityType === 'kanbanTicket'
      ) {
        return {
          ...change,
          payload: rewriteUrlsInValue(change.payload, remoteToLocal),
        };
      }
      return change;
    });
  }

  public async prepareOutboundMutations(
    mutations: readonly SyncPushMutationInput[],
    pushSubset: (subset: SyncPushMutationInput[]) => Promise<SyncPushResult>,
    targetWorkspaceId: string,
  ): Promise<OutboundMutationTransformResult> {
    const getRemoteUploadUrl = this.options.getRemoteUploadUrl();
    const persistedMap = await this.readLocalToRemoteMap();
    const localToRemote = new Map<string, string>(Object.entries(persistedMap));
    const newlyMapped = new Map<string, string>();

    const uploadMutationsToPrePush: Array<{
      readonly localUrl: string;
      readonly mutation: SyncPushMutationInput;
    }> = [];
    const remaining: SyncPushMutationInput[] = [];

    for (const mutation of mutations) {
      const url = mutation.payload.url;
      if (
        mutation.entityType === 'upload' &&
        mutation.operation === 'upsert' &&
        typeof url === 'string' &&
        url.startsWith('logyx-blob://') &&
        getRemoteUploadUrl
      ) {
        const existingRemote = localToRemote.get(url);
        if (existingRemote) {
          remaining.push({
            ...mutation,
            payload: { ...mutation.payload, url: existingRemote },
          });
          continue;
        }
        const parsed = parseLogyxBlobUrl(url);
        const filename =
          typeof mutation.payload.filename === 'string' &&
          mutation.payload.filename.trim().length > 0
            ? mutation.payload.filename
            : parsed?.key.split('/').pop() ?? 'file';
        const mimeType =
          typeof mutation.payload.mimeType === 'string' &&
          mutation.payload.mimeType.trim().length > 0
            ? mutation.payload.mimeType
            : 'application/octet-stream';
        const size =
          typeof mutation.payload.size === 'number' &&
          Number.isFinite(mutation.payload.size)
            ? mutation.payload.size
            : 0;
        const context =
          typeof mutation.payload.context === 'string' &&
          mutation.payload.context.length > 0
            ? mutation.payload.context
            : UploadContext.DOCUMENT_ATTACHMENT;

        if (!parsed) {
          remaining.push(mutation);
          continue;
        }

        const signed = await getRemoteUploadUrl({
          filename,
          mimeType,
          size,
          context,
          workspaceId: targetWorkspaceId,
        });
        await this.uploadLocalBlob(
          signed.uploadUrl,
          parsed.bucket,
          parsed.key,
          mimeType,
        );
        uploadMutationsToPrePush.push({
          localUrl: url,
          mutation: {
            ...mutation,
            payload: {
              ...mutation.payload,
              key: signed.key,
              url: '',
            },
          },
        });
        continue;
      }

      remaining.push(mutation);
    }

    let prePushedCount = 0;
    const prePushedConflicts = new Map<string, SyncPushItemResult>();

    if (uploadMutationsToPrePush.length > 0) {
      const subsetResult = await pushSubset(
        uploadMutationsToPrePush.map((entry) => entry.mutation),
      );
      prePushedCount = uploadMutationsToPrePush.length;
      for (const item of subsetResult.results) {
        const match = uploadMutationsToPrePush.find(
          (entry) => entry.mutation.mutationId === item.mutationId,
        );
        const resolvedUrl = item.resolvedPayload?.url;
        if (match && typeof resolvedUrl === 'string' && resolvedUrl.length > 0) {
          localToRemote.set(match.localUrl, resolvedUrl);
          newlyMapped.set(match.localUrl, resolvedUrl);
        }
        if (item.status === 'conflict_resolved' && item.resolvedPayload) {
          prePushedConflicts.set(`${item.entityType}:${item.entityId}`, item);
        }
      }
      await this.recordLocalToRemoteMappings(newlyMapped);
    }

    const rewrittenRemaining =
      localToRemote.size > 0
        ? remaining.map((mutation) => {
            if (
              mutation.entityType === 'document' ||
              mutation.entityType === 'boardElement' ||
              mutation.entityType === 'kanbanTicket' ||
              mutation.entityType === 'upload'
            ) {
              return {
                ...mutation,
                payload: rewriteUrlsInValue(mutation.payload, localToRemote),
              };
            }
            return mutation;
          })
        : remaining;

    return {
      mutations: rewrittenRemaining,
      prePushedCount,
      prePushedConflicts,
    };
  }

  public async prepareSnapshotForClaim(
    snapshot: WorkspaceClaimSnapshot,
    targetWorkspaceId: string,
  ): Promise<WorkspaceClaimSnapshot> {
    const getRemoteUploadUrl = this.options.getRemoteUploadUrl();
    const persistedMap = await this.readLocalToRemoteMap();
    const localToRemote = new Map<string, string>(Object.entries(persistedMap));
    const uploads = snapshot.uploads ?? [];
    if (uploads.length === 0 || !getRemoteUploadUrl) {
      return localToRemote.size > 0
        ? {
            ...snapshot,
            documents: snapshot.documents?.map((doc) =>
              rewriteUrlsInValue(doc, localToRemote),
            ),
            boardElements: snapshot.boardElements?.map((el) =>
              rewriteUrlsInValue(el, localToRemote),
            ),
            kanbanTickets: snapshot.kanbanTickets?.map((ticket) =>
              rewriteUrlsInValue(ticket, localToRemote),
            ),
          }
        : snapshot;
    }

    const nextUploads: Array<Record<string, unknown>> = [];
    for (const upload of uploads) {
      const url = upload.url;
      if (typeof url === 'string' && url.startsWith('logyx-blob://')) {
        const mapped = localToRemote.get(url);
        if (mapped) {
          nextUploads.push({ ...upload, url: mapped });
          continue;
        }
        const parsed = parseLogyxBlobUrl(url);
        if (!parsed) {
          nextUploads.push(upload);
          continue;
        }
        const filename =
          typeof upload.filename === 'string' && upload.filename.trim().length > 0
            ? upload.filename
            : parsed.key.split('/').pop() ?? 'file';
        const mimeType =
          typeof upload.mimeType === 'string' && upload.mimeType.trim().length > 0
            ? upload.mimeType
            : 'application/octet-stream';
        const size =
          typeof upload.size === 'number' && Number.isFinite(upload.size)
            ? upload.size
            : 0;
        const context =
          typeof upload.context === 'string' && upload.context.length > 0
            ? upload.context
            : UploadContext.DOCUMENT_ATTACHMENT;
        const signed = await getRemoteUploadUrl({
          filename,
          mimeType,
          size,
          context,
          workspaceId: targetWorkspaceId,
        });
        await this.uploadLocalBlob(
          signed.uploadUrl,
          parsed.bucket,
          parsed.key,
          mimeType,
        );
        nextUploads.push({ ...upload, key: signed.key, url: '' });
      } else {
        nextUploads.push(upload);
      }
    }

    return {
      ...snapshot,
      uploads: nextUploads,
      documents: snapshot.documents?.map((doc) =>
        rewriteUrlsInValue(doc, localToRemote),
      ),
      boardElements: snapshot.boardElements?.map((el) =>
        rewriteUrlsInValue(el, localToRemote),
      ),
      kanbanTickets: snapshot.kanbanTickets?.map((ticket) =>
        rewriteUrlsInValue(ticket, localToRemote),
      ),
    };
  }
}
