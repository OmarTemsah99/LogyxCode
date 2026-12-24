export interface SignedUploadResult {
  uploadUrl: string;
  token: string;
}

export interface BlobStoragePort {
  createSignedUpload(bucket: string, key: string): Promise<SignedUploadResult>;
  putObject(
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType: string,
  ): Promise<void>;
  downloadObject(bucket: string, key: string): Promise<Uint8Array>;
  deleteObjects(bucket: string, keys: string[]): Promise<void>;
  getPublicUrl(bucket: string, key: string): string;
}
