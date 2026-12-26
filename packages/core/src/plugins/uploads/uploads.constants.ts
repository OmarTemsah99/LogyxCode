import { UploadContext, UploadType } from '../../domain/entities.js';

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
export const WORKSPACE_STORAGE_QUOTA_BYTES = 200 * 1024 * 1024;
export const UPLOAD_EXPIRY_MS = 3 * 24 * 60 * 60 * 1000;

export const UPLOAD_BUCKET_MAP: Readonly<Record<UploadContext, string>> = {
  [UploadContext.EDITOR_INLINE]: 'editor-uploads',
  [UploadContext.DOCUMENT_ATTACHMENT]: 'attachments',
  [UploadContext.USER_AVATAR]: 'avatars',
  [UploadContext.TICKET_ATTACHMENT]: 'ticket-attachment',
  [UploadContext.BOARD_IMAGE]: 'editor-uploads',
};

export function normalizeMimeType(mimeType: string): string {
  return mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
}

export function isAllowedAvatarImageMime(mimeType: string): boolean {
  return (ALLOWED_AVATAR_IMAGE_MIMES as readonly string[]).includes(
    normalizeMimeType(mimeType),
  );
}

export function isAllowedImageMime(mimeType: string): boolean {
  return (ALLOWED_IMAGE_MIMES as readonly string[]).includes(
    normalizeMimeType(mimeType),
  );
}

export function isAllowedVideoMime(mimeType: string): boolean {
  return (ALLOWED_VIDEO_MIMES as readonly string[]).includes(
    normalizeMimeType(mimeType),
  );
}

export function isAllowedAudioMime(mimeType: string): boolean {
  return (ALLOWED_AUDIO_MIMES as readonly string[]).includes(
    normalizeMimeType(mimeType),
  );
}

export function isAllowedDocumentMime(mimeType: string): boolean {
  return (ALLOWED_DOCUMENT_MIMES as readonly string[]).includes(
    normalizeMimeType(mimeType),
  );
}

export function isAllowedAttachmentMime(mimeType: string): boolean {
  return (
    isAllowedImageMime(mimeType) ||
    isAllowedVideoMime(mimeType) ||
    isAllowedAudioMime(mimeType) ||
    isAllowedDocumentMime(mimeType)
  );
}

export function classifyUploadType(mimeType: string): UploadType {
  if (isAllowedImageMime(mimeType)) {
    return UploadType.IMAGE;
  }
  if (isAllowedVideoMime(mimeType)) {
    return UploadType.VIDEO;
  }
  return UploadType.FILE;
}

export function extractFileExtension(filename: string): string {
  const lastSlash = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
  const basename = lastSlash >= 0 ? filename.slice(lastSlash + 1) : filename;
  const dotIdx = basename.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === basename.length - 1) {
    return '';
  }
  return basename.slice(dotIdx);
}
