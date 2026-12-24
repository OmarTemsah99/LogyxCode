import { UploadContext, UploadType } from '../../domain/entities.js';

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_VIDEO_MIMES = [
  'video/mp4',
  'video/webm',
  'video/ogg',
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 5 * 1024 * 1024;
export const WORKSPACE_STORAGE_QUOTA_BYTES = 200 * 1024 * 1024;
export const UPLOAD_EXPIRY_MS = 3 * 24 * 60 * 60 * 1000;

export const UPLOAD_BUCKET_MAP: Readonly<Record<UploadContext, string>> = {
  [UploadContext.EDITOR_INLINE]: 'editor-uploads',
  [UploadContext.DOCUMENT_ATTACHMENT]: 'attachments',
  [UploadContext.USER_AVATAR]: 'avatars',
  [UploadContext.TICKET_ATTACHMENT]: 'ticket-attachment',
  [UploadContext.BOARD_IMAGE]: 'editor-uploads',
};

export function isAllowedImageMime(mimeType: string): boolean {
  return (ALLOWED_IMAGE_MIMES as readonly string[]).includes(mimeType);
}

export function isAllowedVideoMime(mimeType: string): boolean {
  return (ALLOWED_VIDEO_MIMES as readonly string[]).includes(mimeType);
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
