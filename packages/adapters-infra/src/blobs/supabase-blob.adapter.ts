import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BlobStoragePort, SignedUploadResult } from '@logyx/core';

export interface SupabaseBlobAdapterOptions {
  readonly url?: string;
  readonly serviceRoleKey?: string;
  readonly client?: SupabaseClient;
}

function resolveSupabaseClient(options: SupabaseBlobAdapterOptions): SupabaseClient {
  if (options.client) {
    return options.client;
  }
  if (!options.url || !options.serviceRoleKey) {
    throw new Error(
      'SupabaseBlobAdapter requires either a client or both url and serviceRoleKey',
    );
  }
  return createClient(options.url, options.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export class SupabaseBlobAdapter implements BlobStoragePort {
  private readonly supabase: SupabaseClient;

  constructor(options: SupabaseBlobAdapterOptions) {
    this.supabase = resolveSupabaseClient(options);
  }

  public async createSignedUpload(
    bucket: string,
    key: string,
  ): Promise<SignedUploadResult> {
    const { data, error } = await this.supabase.storage
      .from(bucket)
      .createSignedUploadUrl(key);

    if (error || !data) {
      throw new Error(
        `Failed to create signed upload URL: ${error?.message ?? 'No response data'}`,
      );
    }

    return {
      uploadUrl: data.signedUrl,
      token: data.token,
    };
  }

  public async putObject(
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType: string,
  ): Promise<void> {
    const { error } = await this.supabase.storage
      .from(bucket)
      .upload(key, data, { contentType, upsert: true });

    if (error) {
      throw new Error(`Failed to upload object '${key}': ${error.message}`);
    }
  }

  public async downloadObject(bucket: string, key: string): Promise<Uint8Array> {
    const { data, error } = await this.supabase.storage
      .from(bucket)
      .download(key);

    if (error || !data) {
      throw new Error(
        `Failed to download object '${key}': ${error?.message ?? 'No file data received'}`,
      );
    }

    const buffer = await data.arrayBuffer();
    return new Uint8Array(buffer);
  }

  public async deleteObjects(bucket: string, keys: string[]): Promise<void> {
    if (keys.length === 0) {
      return;
    }

    const { error } = await this.supabase.storage.from(bucket).remove(keys);
    if (error) {
      throw new Error(`Failed to delete objects from '${bucket}': ${error.message}`);
    }
  }

  public getPublicUrl(bucket: string, key: string): string {
    const { data } = this.supabase.storage.from(bucket).getPublicUrl(key);
    return data.publicUrl;
  }
}
