import { randomUUID } from 'node:crypto';
import {
  NotFoundError,
  type BlobStoragePort,
  type SignedUploadResult,
} from '@logyx/core';

interface StoredBlobEntry {
  readonly data: Uint8Array;
  readonly contentType: string;
}

const DEFAULT_BASE_URL = 'memory://blobs';

function composeBlobKey(bucket: string, key: string): string {
  return `${bucket}\0${key}`;
}

function encodeKeyPath(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export class MemoryBlobAdapter implements BlobStoragePort {
  private readonly store = new Map<string, StoredBlobEntry>();
  private readonly baseUrl: string;

  constructor(baseUrl: string = DEFAULT_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public async createSignedUpload(
    bucket: string,
    key: string,
  ): Promise<SignedUploadResult> {
    const token = randomUUID();
    const uploadUrl = `${this.getPublicUrl(bucket, key)}?token=${encodeURIComponent(token)}`;
    return { uploadUrl, token };
  }

  public async putObject(
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType: string,
  ): Promise<void> {
    this.store.set(composeBlobKey(bucket, key), {
      data: Uint8Array.from(data),
      contentType,
    });
  }

  public async downloadObject(bucket: string, key: string): Promise<Uint8Array> {
    const entry = this.store.get(composeBlobKey(bucket, key));
    if (!entry) {
      throw new NotFoundError(`Blob not found: '${bucket}/${key}'`);
    }
    return Uint8Array.from(entry.data);
  }

  public async deleteObjects(bucket: string, keys: string[]): Promise<void> {
    for (const key of keys) {
      this.store.delete(composeBlobKey(bucket, key));
    }
  }

  public getPublicUrl(bucket: string, key: string): string {
    return `${this.baseUrl}/${encodeURIComponent(bucket)}/${encodeKeyPath(key)}`;
  }

  public getContentType(bucket: string, key: string): string | undefined {
    return this.store.get(composeBlobKey(bucket, key))?.contentType;
  }
}
