export const ALLOWED_AVATAR_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/svg+xml',
] as const;

export const ALLOWED_VIDEO_MIMES = [
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-m4v',
  'video/x-matroska',
  'video/x-msvideo',
] as const;

export const ALLOWED_AUDIO_MIMES = [
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
] as const;

export const ALLOWED_DOCUMENT_MIMES = [
  'application/pdf',
  'text/html',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'text/uri-list',
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

export const AVATAR_ACCEPT_ATTR = ALLOWED_AVATAR_IMAGE_MIMES.join(',');

export const ATTACHMENT_ACCEPT_ATTR = [
  ...ALLOWED_IMAGE_MIMES,
  ...ALLOWED_VIDEO_MIMES,
  ...ALLOWED_AUDIO_MIMES,
  'application/pdf',
  'text/html',
  '.html',
  '.htm',
  'text/plain',
  '.txt',
  'text/markdown',
  '.md',
  'text/csv',
  '.csv',
  'application/json',
  '.json',
  '.mov',
  '.m4v',
  '.mkv',
  '.avi',
  '.ogv',
  '.m4a',
  '.url',
].join(',');

export const SUPPORTED_ATTACHMENTS_SUMMARY =
  'images, videos, audio, PDF, HTML, and text/Markdown/JSON/CSV files';

const EXTENSION_MIME_MAP: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogg: 'video/ogg',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
  html: 'text/html',
  htm: 'text/html',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  url: 'text/plain',
};

export type AttachmentKind =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'html'
  | 'link'
  | 'text'
  | 'other';

function normalizeMime(mimeType?: string | null): string {
  if (!mimeType) return '';
  return mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
}

function getExtension(filename?: string | null): string {
  if (!filename) return '';
  const clean = filename.split('?')[0]?.split('#')[0] ?? filename;
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return '';
  return clean.slice(dotIdx + 1).toLowerCase();
}

export function resolveAttachmentMimeType(
  file: Pick<File, 'name' | 'type'>,
): string {
  const normalized = normalizeMime(file.type);
  if (normalized && normalized !== 'application/octet-stream') {
    return normalized;
  }
  const ext = getExtension(file.name);
  return EXTENSION_MIME_MAP[ext] ?? normalized;
}

export function isAllowedAvatarMime(mimeType: string): boolean {
  return (ALLOWED_AVATAR_IMAGE_MIMES as readonly string[]).includes(
    normalizeMime(mimeType),
  );
}

export function isAllowedImageMime(mimeType: string): boolean {
  return (ALLOWED_IMAGE_MIMES as readonly string[]).includes(
    normalizeMime(mimeType),
  );
}

export function isAllowedVideoMime(mimeType: string): boolean {
  return (ALLOWED_VIDEO_MIMES as readonly string[]).includes(
    normalizeMime(mimeType),
  );
}

export function isAllowedAudioMime(mimeType: string): boolean {
  return (ALLOWED_AUDIO_MIMES as readonly string[]).includes(
    normalizeMime(mimeType),
  );
}

export function isAllowedDocumentMime(mimeType: string): boolean {
  return (ALLOWED_DOCUMENT_MIMES as readonly string[]).includes(
    normalizeMime(mimeType),
  );
}

export function isSupportedAttachmentMime(mimeType: string): boolean {
  return (
    isAllowedImageMime(mimeType) ||
    isAllowedVideoMime(mimeType) ||
    isAllowedAudioMime(mimeType) ||
    isAllowedDocumentMime(mimeType)
  );
}

export function isSupportedAttachmentFile(
  file: Pick<File, 'name' | 'type'>,
): boolean {
  return isSupportedAttachmentMime(resolveAttachmentMimeType(file));
}

export function isSupportedAvatarFile(
  file: Pick<File, 'name' | 'type'>,
): boolean {
  return isAllowedAvatarMime(resolveAttachmentMimeType(file));
}

export function getAttachmentMaxBytes(mimeType: string): number {
  if (isAllowedImageMime(mimeType)) return MAX_IMAGE_BYTES;
  if (isAllowedVideoMime(mimeType)) return MAX_VIDEO_BYTES;
  if (isAllowedAudioMime(mimeType)) return MAX_AUDIO_BYTES;
  return MAX_DOCUMENT_BYTES;
}

export function getAttachmentLimitLabel(mimeType: string): string {
  if (isAllowedImageMime(mimeType)) return '5MB';
  if (isAllowedVideoMime(mimeType)) return '50MB';
  return '20MB';
}

export function isWebLinkAttachment(
  mimeType: string,
  filename?: string,
): boolean {
  const mime = normalizeMime(mimeType);
  return mime === 'text/uri-list' || getExtension(filename) === 'url';
}

export function getAttachmentKind(
  mimeType: string,
  filename?: string,
): AttachmentKind {
  if (isWebLinkAttachment(mimeType, filename)) return 'link';
  const mime = normalizeMime(mimeType);
  const ext = getExtension(filename);

  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime === 'text/html' || ext === 'html' || ext === 'htm') return 'html';
  if (
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    mime === 'text/csv' ||
    mime === 'application/json' ||
    ext === 'txt' ||
    ext === 'md' ||
    ext === 'csv' ||
    ext === 'json'
  ) {
    return 'text';
  }
  return 'other';
}

export function formatAttachmentDisplayName(
  filename: string,
  kind: AttachmentKind,
): string {
  if (kind === 'link' && filename.toLowerCase().endsWith('.url')) {
    return filename.slice(0, -4) || filename;
  }
  return filename;
}

function sanitizeLinkTitle(raw: string): string {
  const withoutControls = Array.from(raw, (ch) =>
    ch.charCodeAt(0) < 32 ? ' ' : ch,
  ).join('');
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'link';
}

export function normalizeWebLinkUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Please enter a URL.');
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// web links are allowed.');
  }
  return parsed.toString();
}

export function createWebLinkFile(
  rawUrl: string,
  title?: string,
): { file: File; normalizedUrl: string; displayName: string } {
  const normalizedUrl = normalizeWebLinkUrl(rawUrl);
  const parsed = new URL(normalizedUrl);
  const defaultTitle = parsed.hostname.replace(/^www\./, '') || 'link';
  const displayName = sanitizeLinkTitle(title?.trim() || defaultTitle);
  const content = `[InternetShortcut]\nURL=${normalizedUrl}\n`;
  const file = new File([content], `${displayName}.url`, {
    type: 'text/plain',
  });
  return { file, normalizedUrl, displayName };
}

export function parseWebLinkContent(rawText: string): string | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let candidate: string | null = null;
  for (const line of lines) {
    if (/^url=/i.test(line)) {
      candidate = line.slice(4).trim();
      break;
    }
  }
  if (!candidate && lines.length === 1) {
    candidate = lines[0] ?? null;
  }
  if (!candidate) {
    return null;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0\u00A0B';
  if (bytes < 1024) return `${Math.round(bytes)}\u00A0B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1)}\u00A0KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)}\u00A0MB`;
  return `${(mb / 1024).toFixed(2)}\u00A0GB`;
}
