import { toast } from 'sonner';
import {
  isExternalHttpUrl,
  parseAnyLogyxBlobUrl,
  resolveBlobUrl,
} from './blob-url';

export function isDesktopDownloadRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}

function detectTauriRuntime(): boolean {
  return isDesktopDownloadRuntime();
}

export interface DownloadAttachmentOptions {
  readonly url: string;
  readonly filename: string;
  readonly mimeType?: string;
}

export async function downloadAttachmentFile({
  url,
  filename,
}: DownloadAttachmentOptions): Promise<boolean> {
  if (!url) {
    return false;
  }

  if (detectTauriRuntime()) {
    try {
      const { acquireSharedDesktopRuntime } = await import('./desktop-runtime');
      const runtime = await acquireSharedDesktopRuntime();
      const parsedBlob = parseAnyLogyxBlobUrl(url);
      const savedPath = parsedBlob
        ? await runtime.saveBlobToDisk(
            parsedBlob.bucket,
            parsedBlob.key,
            filename,
          )
        : await runtime.saveUrlToDisk(url, filename);
      if (savedPath) {
        toast.success(`Saved ${filename}`);
        return true;
      }
      return false;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Download failed';
      toast.error(msg);
      return false;
    }
  }

  const resolvedUrl = resolveBlobUrl(url);
  try {
    const response = await fetch(resolvedUrl);
    if (!response.ok) {
      throw new Error(`Download failed with status ${response.status}`);
    }
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
    return true;
  } catch {
    const link = document.createElement('a');
    link.href = resolvedUrl;
    link.download = filename;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return false;
  }
}

export async function openAttachmentExternal(url: string): Promise<void> {
  if (!url) {
    return;
  }
  if (detectTauriRuntime() && isExternalHttpUrl(url)) {
    if (url.startsWith('https://')) {
      const { acquireSharedDesktopRuntime } = await import('./desktop-runtime');
      const runtime = await acquireSharedDesktopRuntime();
      await runtime.openExternalUrl(url);
      return;
    }
  }
  window.open(resolveBlobUrl(url), '_blank', 'noopener,noreferrer');
}
