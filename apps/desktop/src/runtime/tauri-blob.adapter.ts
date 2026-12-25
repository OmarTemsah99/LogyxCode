import type { BlobStoragePort, SignedUploadResult } from '@logyx/core';
import type {
  BlobDeleteResult,
  BlobInfo,
  BlobPutResult,
  TauriInvokeFn,
} from './tauri-ipc.js';

export const BLOB_PROTOCOL_SCHEME = 'logyx-blob';

function encodeBlobKey(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function asRecord(value: unknown, command: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${command} IPC command returned an invalid object`);
  }
  return value as Record<string, unknown>;
}

function generateUploadToken(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `local-blob:${globalThis.crypto.randomUUID()}`;
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `local-blob:${hex}`;
}

export class TauriBlobStorageAdapter implements BlobStoragePort {
  constructor(private readonly invoke: TauriInvokeFn) {}

  public async createSignedUpload(
    bucket: string,
    key: string,
  ): Promise<SignedUploadResult> {
    return {
      uploadUrl: this.getPublicUrl(bucket, key),
      token: generateUploadToken(),
    };
  }

  public async putObject(
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType: string,
  ): Promise<void> {
    await this.putObjectWithResult(bucket, key, data, contentType);
  }

  public async putObjectWithResult(
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType?: string,
  ): Promise<BlobPutResult> {
    const args: Record<string, unknown> = {
      bucket,
      key,
      data: Array.from(data),
    };
    if (contentType) {
      args.contentType = contentType;
    }
    const raw = await this.invoke('blob_put', args);
    const rec = asRecord(raw, 'blob_put');
    return {
      bucket: typeof rec.bucket === 'string' ? rec.bucket : bucket,
      key: typeof rec.key === 'string' ? rec.key : key,
      size: typeof rec.size === 'number' ? rec.size : data.byteLength,
      url: typeof rec.url === 'string' ? rec.url : this.getPublicUrl(bucket, key),
    };
  }

  public async downloadObject(bucket: string, key: string): Promise<Uint8Array> {
    const raw = await this.invoke('blob_get', { bucket, key });
    if (!Array.isArray(raw)) {
      throw new Error('blob_get IPC command must return a byte array');
    }
    return Uint8Array.from(raw as number[]);
  }

  public async deleteObjects(bucket: string, keys: string[]): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    await this.deleteObjectsWithResult(bucket, keys);
  }

  public async deleteObjectsWithResult(
    bucket: string,
    keys: string[],
  ): Promise<BlobDeleteResult> {
    if (keys.length === 0) {
      return { deleted: 0 };
    }
    const raw = await this.invoke('blob_delete', { bucket, keys });
    const rec = asRecord(raw, 'blob_delete');
    return {
      deleted: typeof rec.deleted === 'number' ? rec.deleted : 0,
    };
  }

  public async exists(bucket: string, key: string): Promise<boolean> {
    const raw = await this.invoke('blob_exists', { bucket, key });
    return raw === true;
  }

  public async info(): Promise<BlobInfo> {
    const raw = await this.invoke('blob_info');
    const rec = asRecord(raw, 'blob_info');
    return {
      rootDir: typeof rec.rootDir === 'string' ? rec.rootDir : '',
    };
  }

  public getPublicUrl(bucket: string, key: string): string {
    return `${BLOB_PROTOCOL_SCHEME}://${encodeURIComponent(bucket)}/${encodeBlobKey(key)}`;
  }
}
