export type WorkbenchTab = 'documents' | 'blobs' | 'sync' | 'vault';

export interface BlobRecord {
  readonly bucket: string;
  readonly key: string;
  readonly size: number;
  readonly contentType: string;
  readonly url: string;
  readonly createdAt: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(value: Date | string | null): string {
  if (!value) {
    return 'Never';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleString();
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
