import { describe, expect, it, jest } from '@jest/globals';
import { TauriBlobStorageAdapter } from '../tauri-blob.adapter.js';
import type { TauriInvokeFn } from '../tauri-ipc.js';

describe('TauriBlobStorageAdapter', () => {
  it('encodes blob keys segment-by-segment while preserving slashes', () => {
    const invoke = jest.fn<TauriInvokeFn>();
    const adapter = new TauriBlobStorageAdapter(invoke);

    expect(
      adapter.getPublicUrl('attachments', 'user 1/folder name/file#1.png'),
    ).toBe('logyx-blob://attachments/user%201/folder%20name/file%231.png');
    expect(adapter.getPublicUrl('my bucket', 'a/b/c.txt')).toBe(
      'logyx-blob://my%20bucket/a/b/c.txt',
    );
  });

  it('returns a local logyx-blob:// upload descriptor from createSignedUpload', async () => {
    const invoke = jest.fn<TauriInvokeFn>();
    const adapter = new TauriBlobStorageAdapter(invoke);

    const signed = await adapter.createSignedUpload('attachments', 'u1/doc.png');
    expect(signed.uploadUrl).toBe('logyx-blob://attachments/u1/doc.png');
    expect(signed.token).toMatch(/^local-blob:[0-9a-f-]+$/i);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('puts, checks, downloads, inspects info, and deletes blobs over IPC', async () => {
    const store = new Map<string, number[]>();
    const invoke = jest.fn<TauriInvokeFn>(async (cmd, args = {}) => {
      if (cmd === 'blob_put') {
        const key = `${String(args.bucket)}/${String(args.key)}`;
        const data = args.data as number[];
        store.set(key, data);
        return {
          bucket: args.bucket,
          key: args.key,
          size: data.length,
          url: `logyx-blob://${String(args.bucket)}/${String(args.key)}`,
        };
      }
      if (cmd === 'blob_exists') {
        return store.has(`${String(args.bucket)}/${String(args.key)}`);
      }
      if (cmd === 'blob_get') {
        return store.get(`${String(args.bucket)}/${String(args.key)}`) ?? [];
      }
      if (cmd === 'blob_info') {
        return { rootDir: '/tmp/logyx-blobs' };
      }
      if (cmd === 'blob_delete') {
        const keys = args.keys as string[];
        let deleted = 0;
        for (const k of keys) {
          if (store.delete(`${String(args.bucket)}/${k}`)) {
            deleted += 1;
          }
        }
        return { deleted };
      }
      throw new Error(`Unexpected IPC cmd: ${cmd}`);
    });

    const adapter = new TauriBlobStorageAdapter(invoke);
    const bytes = new Uint8Array([1, 2, 3, 255]);

    await adapter.putObject('attachments', 'u1/sample.bin', bytes, 'application/octet-stream');
    expect(invoke).toHaveBeenCalledWith('blob_put', {
      bucket: 'attachments',
      key: 'u1/sample.bin',
      data: [1, 2, 3, 255],
      contentType: 'application/octet-stream',
    });

    expect(await adapter.exists('attachments', 'u1/sample.bin')).toBe(true);
    expect(Array.from(await adapter.downloadObject('attachments', 'u1/sample.bin'))).toEqual([
      1, 2, 3, 255,
    ]);
    expect(await adapter.info()).toEqual({ rootDir: '/tmp/logyx-blobs' });

    await adapter.deleteObjects('attachments', []);
    expect(invoke).not.toHaveBeenCalledWith('blob_delete', expect.anything());

    const deleted = await adapter.deleteObjectsWithResult('attachments', ['u1/sample.bin']);
    expect(deleted).toEqual({ deleted: 1 });
    expect(await adapter.exists('attachments', 'u1/sample.bin')).toBe(false);
  });

  it('rejects malformed IPC responses cleanly', async () => {
    const invoke = jest.fn<TauriInvokeFn>(async (cmd) => {
      if (cmd === 'blob_get') {
        return 'not-an-array';
      }
      return null;
    });
    const adapter = new TauriBlobStorageAdapter(invoke);

    await expect(
      adapter.putObject('attachments', 'a.txt', new Uint8Array([1]), 'text/plain'),
    ).rejects.toThrow('invalid object');
    await expect(adapter.downloadObject('attachments', 'a.txt')).rejects.toThrow(
      'byte array',
    );
    await expect(adapter.info()).rejects.toThrow('invalid object');
  });
});
