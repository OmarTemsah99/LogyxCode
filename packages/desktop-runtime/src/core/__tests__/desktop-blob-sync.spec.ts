import { describe, expect, it, jest } from '@jest/globals';
import {
  DesktopBlobSyncBridge,
  parseLogyxBlobUrl,
  resolveUploadBucket,
  rewriteUrlsInValue,
} from '../desktop-blob-sync.js';
import type { TauriBlobStorageAdapter } from '../tauri-blob.adapter.js';
import type { PluginStoragePort } from '@logyx/core';

function createMemoryStorage(): PluginStoragePort {
  const store = new Map<string, unknown>();
  const keyOf = (scope: { workspaceId: string; pluginId: string; namespace: string }, key: string) =>
    `${scope.workspaceId}:${scope.pluginId}:${scope.namespace}:${key}`;
  return {
    get: async <T>(scope: { workspaceId: string; pluginId: string; namespace: string }, key: string) =>
      (store.get(keyOf(scope, key)) as T | undefined) ?? null,
    set: async (scope, key, value) => {
      store.set(keyOf(scope, key), value);
    },
    delete: async (scope, key) => {
      store.delete(keyOf(scope, key));
    },
    list: async () => [],
  };
}

describe('desktop-blob-sync', () => {
  it('resolves upload buckets and parses valid/invalid logyx-blob URLs', () => {
    expect(resolveUploadBucket('EDITOR_INLINE')).toBe('editor-uploads');
    expect(resolveUploadBucket('DOCUMENT_ATTACHMENT')).toBe('attachments');
    expect(resolveUploadBucket('TICKET_ATTACHMENT')).toBe('ticket-attachment');
    expect(resolveUploadBucket('USER_AVATAR')).toBe('avatars');
    expect(resolveUploadBucket('UNKNOWN')).toBe('attachments');

    expect(parseLogyxBlobUrl('logyx-blob://attachments/u_1/my%20photo.png?v=1')).toEqual({
      bucket: 'attachments',
      key: 'u_1/my photo.png',
    });
    expect(parseLogyxBlobUrl('https://example.com/a.png')).toBeNull();
    expect(parseLogyxBlobUrl('logyx-blob://attachments/../secret')).toBeNull();
    expect(parseLogyxBlobUrl('logyx-blob://no-key')).toBeNull();
  });

  it('rewrites URLs recursively across strings, arrays, and plain objects without mutating originals', () => {
    const map = new Map([
      ['https://cdn.test/a.png', 'logyx-blob://attachments/a.png'],
      ['https://cdn.test/a.png?v=2', 'logyx-blob://attachments/a-v2.png'],
    ]);
    const now = new Date('2026-01-01T00:00:00.000Z');
    const input = {
      url: 'https://cdn.test/a.png?v=2',
      md: '![one](https://cdn.test/a.png) and ![two](https://cdn.test/a.png?v=2)',
      blocks: [{ type: 'image', props: { url: 'https://cdn.test/a.png' } }],
      createdAt: now,
    };

    const output = rewriteUrlsInValue(input, map);
    expect(output.url).toBe('logyx-blob://attachments/a-v2.png');
    expect(output.md).toBe(
      '![one](logyx-blob://attachments/a.png) and ![two](logyx-blob://attachments/a-v2.png)',
    );
    expect(output.blocks[0]?.props.url).toBe('logyx-blob://attachments/a.png');
    expect(output.createdAt).toBe(now);
    expect(input.url).toBe('https://cdn.test/a.png?v=2');
  });

  it('attaches Bearer token only on same-origin requests and skips failed downloads gracefully', async () => {
    const seenHeaders: Array<{ url: string; auth: string | null }> = [];
    const blobs = {
      getPublicUrl: (bucket: string, key: string) => `logyx-blob://${bucket}/${key}`,
      exists: jest.fn(async () => false),
      putObjectWithResult: jest.fn(async (bucket: string, key: string, bytes: Uint8Array) => ({
        bucket,
        key,
        size: bytes.byteLength,
        url: `logyx-blob://${bucket}/${key}`,
      })),
      downloadObject: jest.fn(async () => new Uint8Array([1, 2, 3])),
    } as unknown as TauriBlobStorageAdapter;

    const warn = jest.fn();
    const fetchImpl = jest.fn<typeof fetch>(async (url, init) => {
      const headers = new Headers(init?.headers);
      seenHeaders.push({ url: String(url), auth: headers.get('authorization') });
      if (String(url).includes('missing.png')) {
        return new Response('nope', { status: 404 });
      }
      return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    });

    const bridge = new DesktopBlobSyncBridge({
      blobs,
      transport: { invoke: jest.fn(async () => null), listen: jest.fn(async () => () => undefined) },
      storage: createMemoryStorage(),
      workspaceId: 'local_ws',
      getServerUrl: async () => 'https://api.logyxcode.dev/graphql',
      getBearerToken: async () => 'secret_tok',
      getRemoteUploadUrl: () => undefined,
      fetchImpl,
      useTauriBlobHttp: false,
      logger: { debug: () => undefined, info: () => undefined, warn, error: () => undefined },
    });

    const { snapshot, remoteToLocal, failedDownloads } =
      await bridge.prepareSnapshotForLocalImport({
      uploads: [
        {
          id: 'u1',
          key: 'u/same.png',
          url: 'https://api.logyxcode.dev/internal/local-blobs/attachments/u/same.png',
          mimeType: 'image/png',
          context: 'DOCUMENT_ATTACHMENT',
        },
        {
          id: 'u2',
          key: 'u/ext.png',
          url: 'https://supabase.co/storage/v1/object/public/attachments/u/ext.png',
          mimeType: 'image/png',
          context: 'DOCUMENT_ATTACHMENT',
        },
        {
          id: 'u3',
          key: 'u/missing.png',
          url: 'https://supabase.co/storage/v1/object/public/attachments/u/missing.png',
          mimeType: 'image/png',
          context: 'DOCUMENT_ATTACHMENT',
        },
      ],
    });

    expect(seenHeaders.find((h) => h.url.includes('api.logyxcode.dev'))?.auth).toBe(
      'Bearer secret_tok',
    );
    expect(seenHeaders.find((h) => h.url.includes('supabase.co/storage/v1/object/public/attachments/u/ext.png'))?.auth).toBeNull();
    expect(remoteToLocal.size).toBe(2);
    expect(failedDownloads).toBe(1);
    expect(snapshot.uploads?.[0]?.url).toBe('logyx-blob://attachments/u/same.png');
    expect(snapshot.uploads?.[1]?.url).toBe('logyx-blob://attachments/u/ext.png');
    expect(snapshot.uploads?.[2]?.url).toBe(
      'https://supabase.co/storage/v1/object/public/attachments/u/missing.png',
    );
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('uses binary Rust IPC commands when useTauriBlobHttp is true without calling fetchImpl', async () => {
    const invoke = jest
      .fn<(cmd: string, args?: Record<string, unknown>) => Promise<unknown>>()
      .mockResolvedValueOnce({
        bucket: 'attachments',
        key: 'u_1/photo.png',
        size: 12,
        url: 'logyx-blob://attachments/u_1/photo.png',
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: [],
        body: 'ok',
      });
    const fetchImpl = jest.fn<typeof fetch>();
    const blobs = {
      getPublicUrl: (bucket: string, key: string) => `logyx-blob://${bucket}/${key}`,
      exists: jest.fn(async () => false),
      putObjectWithResult: jest.fn(),
      downloadObject: jest.fn(),
    } as unknown as TauriBlobStorageAdapter;

    const bridge = new DesktopBlobSyncBridge({
      blobs,
      transport: { invoke, listen: jest.fn(async () => () => undefined) },
      storage: createMemoryStorage(),
      workspaceId: 'local_ws',
      getServerUrl: async () => 'https://api.logyxcode.dev/graphql',
      getBearerToken: async () => 'secret_tok',
      getRemoteUploadUrl: () => undefined,
      fetchImpl,
      useTauriBlobHttp: true,
    });

    const dlUrl = await bridge.downloadRemoteBlob(
      'https://supabase.co/storage/v1/object/public/attachments/u_1/photo.png',
      'attachments',
      'u_1/photo.png',
      'image/png',
    );
    expect(dlUrl).toBe('logyx-blob://attachments/u_1/photo.png');
    expect(invoke).toHaveBeenCalledWith('net_download_to_blob', {
      url: 'https://supabase.co/storage/v1/object/public/attachments/u_1/photo.png',
      bucket: 'attachments',
      key: 'u_1/photo.png',
      headers: [],
      contentType: 'image/png',
    });

    await bridge.uploadLocalBlob(
      'https://upload.signed.test/photo.png',
      'attachments',
      'u_1/photo.png',
      'image/png',
    );
    expect(invoke).toHaveBeenCalledWith('net_upload_blob', {
      url: 'https://upload.signed.test/photo.png',
      bucket: 'attachments',
      key: 'u_1/photo.png',
      method: 'PUT',
      headers: [],
      contentType: 'image/png',
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
