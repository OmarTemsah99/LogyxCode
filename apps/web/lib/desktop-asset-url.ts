'use client';

import * as React from 'react';
import {
  isExternalHttpUrl,
  parseAnyLogyxBlobUrl,
  resolveBlobUrl,
} from './blob-url';

const MAX_CACHE_ENTRIES = 60;

const objectUrlCache = new Map<string, string>();
const inFlightLoads = new Map<string, Promise<string>>();

const EXT_TO_MIME: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  url: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  json: 'application/json',
};

export function isDesktopAssetRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}

function buildCacheKey(url: string, mimeType?: string): string {
  return `${url}|${mimeType ?? ''}`;
}

function inferMimeType(keyOrUrl: string, explicit?: string): string {
  const trimmed = explicit?.trim();
  if (trimmed) {
    return trimmed;
  }
  const clean = keyOrUrl.split('?')[0]?.split('#')[0] ?? keyOrUrl;
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx >= 0 && dotIdx < clean.length - 1) {
    const ext = clean.slice(dotIdx + 1).toLowerCase();
    const mapped = EXT_TO_MIME[ext];
    if (mapped) {
      return mapped;
    }
  }
  return 'application/octet-stream';
}

function getCachedObjectUrl(cacheKey: string): string | undefined {
  const hit = objectUrlCache.get(cacheKey);
  if (hit === undefined) {
    return undefined;
  }
  // Refresh LRU recency order.
  objectUrlCache.delete(cacheKey);
  objectUrlCache.set(cacheKey, hit);
  return hit;
}

function setCachedObjectUrl(cacheKey: string, objectUrl: string): void {
  const existing = objectUrlCache.get(cacheKey);
  if (existing && existing !== objectUrl) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(cacheKey);
  }
  objectUrlCache.set(cacheKey, objectUrl);
  while (objectUrlCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = objectUrlCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = objectUrlCache.get(oldestKey);
    objectUrlCache.delete(oldestKey);
    if (oldestUrl) {
      URL.revokeObjectURL(oldestUrl);
    }
  }
}

export function clearDesktopAssetUrlCacheForTests(): void {
  for (const objectUrl of objectUrlCache.values()) {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Ignore revoke errors in test environments without createObjectURL.
    }
  }
  objectUrlCache.clear();
  inFlightLoads.clear();
}

/**
 * Resolves a local `logyx-blob://` / `http(s)://logyx-blob.localhost/` or remote
 * HTTP asset into a same-origin `blob:` Object URL on Desktop so WebView2,
 * WKWebView, and WebKitGTK render images, videos, PDFs, audio, HTML, and text
 * identically without custom-protocol or CSP failures.
 */
export async function resolveDesktopAssetUrl(
  url: string,
  mimeType?: string,
): Promise<string> {
  if (!url) {
    return url;
  }
  if (url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  if (!isDesktopAssetRuntime()) {
    return url;
  }

  const cacheKey = buildCacheKey(url, mimeType);
  const cached = getCachedObjectUrl(cacheKey);
  if (cached) {
    return cached;
  }

  const existingPromise = inFlightLoads.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const loadPromise = (async (): Promise<string> => {
    try {
      const { acquireSharedDesktopRuntime } = await import('./desktop-runtime');
      const runtime = await acquireSharedDesktopRuntime();

      let bucket: string;
      let key: string;
      const parsedBlob = parseAnyLogyxBlobUrl(url);
      if (parsedBlob) {
        bucket = parsedBlob.bucket;
        key = parsedBlob.key;
      } else if (isExternalHttpUrl(url)) {
        const stored = await runtime.cacheRemoteAssetToBlob(url, mimeType);
        bucket = stored.bucket;
        key = stored.key;
      } else {
        return resolveBlobUrl(url);
      }

      const bytes = await runtime.blobs.downloadObject(bucket, key);
      const effectiveMime = inferMimeType(key, mimeType);
      const blob = new Blob([Uint8Array.from(bytes)], { type: effectiveMime });
      const objectUrl = URL.createObjectURL(blob);
      setCachedObjectUrl(cacheKey, objectUrl);
      return objectUrl;
    } catch {
      return resolveBlobUrl(url);
    } finally {
      inFlightLoads.delete(cacheKey);
    }
  })();

  inFlightLoads.set(cacheKey, loadPromise);
  return loadPromise;
}

export interface DesktopAssetUrlResult {
  readonly src: string;
  readonly loading: boolean;
  readonly error: boolean;
}

export function useDesktopAssetUrl(
  url: string | null | undefined,
  mimeType?: string,
): DesktopAssetUrlResult {
  const safeUrl = url ?? '';
  const shouldLoadNative =
    Boolean(safeUrl) &&
    !safeUrl.startsWith('blob:') &&
    !safeUrl.startsWith('data:') &&
    isDesktopAssetRuntime();

  const cacheKey = shouldLoadNative ? buildCacheKey(safeUrl, mimeType) : '';

  const [state, setState] = React.useState<{
    key: string;
    src: string;
    loading: boolean;
    error: boolean;
  }>(() => {
    if (!shouldLoadNative) {
      return { key: '', src: safeUrl, loading: false, error: false };
    }
    const hit = getCachedObjectUrl(cacheKey);
    if (hit) {
      return { key: cacheKey, src: hit, loading: false, error: false };
    }
    return { key: cacheKey, src: '', loading: true, error: false };
  });

  React.useEffect(() => {
    if (!shouldLoadNative) {
      setState({ key: '', src: safeUrl, loading: false, error: false });
      return undefined;
    }

    const hit = getCachedObjectUrl(cacheKey);
    if (hit) {
      setState({ key: cacheKey, src: hit, loading: false, error: false });
      return undefined;
    }

    let cancelled = false;
    setState({ key: cacheKey, src: '', loading: true, error: false });

    void resolveDesktopAssetUrl(safeUrl, mimeType)
      .then((resolved) => {
        if (cancelled) return;
        setState({
          key: cacheKey,
          src: resolved,
          loading: false,
          error: !resolved,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setState({
          key: cacheKey,
          src: resolveBlobUrl(safeUrl),
          loading: false,
          error: true,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, mimeType, safeUrl, shouldLoadNative]);

  if (!shouldLoadNative) {
    return { src: safeUrl, loading: false, error: false };
  }

  if (state.key !== cacheKey) {
    const hit = getCachedObjectUrl(cacheKey);
    if (hit) {
      return { src: hit, loading: false, error: false };
    }
    return { src: '', loading: true, error: false };
  }

  return {
    src: state.src,
    loading: state.loading,
    error: state.error,
  };
}
