const BLOB_SCHEME_PREFIX = 'logyx-blob://';
const WINDOWS_HTTP_BLOB_PREFIX = 'http://logyx-blob.localhost/';
const WINDOWS_HTTPS_BLOB_PREFIX = 'https://logyx-blob.localhost/';

function detectTauriRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}

export function isWindowsTauriWebView(): boolean {
  if (!detectTauriRuntime() || typeof window === 'undefined') {
    return false;
  }
  const hostname = window.location?.hostname ?? '';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return hostname === 'tauri.localhost' || /Windows/i.test(ua);
}

/**
 * Rewrites canonical `logyx-blob://` URLs to `http://logyx-blob.localhost/`
 * (or `https://` when running under an HTTPS `tauri.localhost` origin) on
 * Windows WebView2, while leaving macOS/Linux/web URLs untouched.
 */
export function resolveBlobUrl(url: string): string {
  if (!url || !url.startsWith(BLOB_SCHEME_PREFIX)) {
    return url;
  }
  if (!isWindowsTauriWebView()) {
    return url;
  }
  const suffix = url.slice(BLOB_SCHEME_PREFIX.length);
  const useHttps =
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:' &&
    window.location?.hostname === 'tauri.localhost';
  return `${useHttps ? WINDOWS_HTTPS_BLOB_PREFIX : WINDOWS_HTTP_BLOB_PREFIX}${suffix}`;
}

/**
 * Parses `logyx-blob://`, `http://logyx-blob.localhost/`, and
 * `https://logyx-blob.localhost/` URLs into `{ bucket, key }`.
 */
export function parseAnyLogyxBlobUrl(
  url: string,
): { bucket: string; key: string } | null {
  if (!url) {
    return null;
  }
  let withoutOrigin: string | null = null;
  if (url.startsWith(BLOB_SCHEME_PREFIX)) {
    withoutOrigin = url.slice(BLOB_SCHEME_PREFIX.length);
  } else if (url.startsWith(WINDOWS_HTTP_BLOB_PREFIX)) {
    withoutOrigin = url.slice(WINDOWS_HTTP_BLOB_PREFIX.length);
  } else if (url.startsWith(WINDOWS_HTTPS_BLOB_PREFIX)) {
    withoutOrigin = url.slice(WINDOWS_HTTPS_BLOB_PREFIX.length);
  }
  if (!withoutOrigin) {
    return null;
  }

  const queryStart = withoutOrigin.indexOf('?');
  const hashStart = withoutOrigin.indexOf('#');
  const cutPoints = [queryStart, hashStart].filter((idx) => idx >= 0);
  const pathPart =
    cutPoints.length > 0
      ? withoutOrigin.slice(0, Math.min(...cutPoints))
      : withoutOrigin;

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

export function isExternalHttpUrl(url: string): boolean {
  if (!url) {
    return false;
  }
  const lower = url.toLowerCase();
  if (
    lower.startsWith(WINDOWS_HTTP_BLOB_PREFIX) ||
    lower.startsWith(WINDOWS_HTTPS_BLOB_PREFIX)
  ) {
    return false;
  }
  return lower.startsWith('http://') || lower.startsWith('https://');
}
