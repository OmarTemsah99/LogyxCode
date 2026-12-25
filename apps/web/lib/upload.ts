import { ApolloClient } from '@apollo/client';
import {
  GetUploadUrlDocument,
  ConfirmUploadDocument,
  UploadContext,
} from '@/src/gql/graphql';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
} from './desktop-runtime';

const ALLOWED = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/ogg',
];

const UPLOAD_BUCKET_MAP: Record<UploadContext, string> = {
  [UploadContext.EditorInline]: 'editor-uploads',
  [UploadContext.DocumentAttachment]: 'attachments',
  [UploadContext.UserAvatar]: 'avatars',
  [UploadContext.TicketAttachment]: 'ticket-attachment',
  [UploadContext.BoardImage]: 'editor-uploads',
};

export function parseLogyxBlobUrl(
  uploadUrl: string,
): { bucket: string; key: string } | null {
  if (!uploadUrl.startsWith('logyx-blob://')) {
    return null;
  }

  const withoutScheme = uploadUrl.slice('logyx-blob://'.length);
  const queryStart = withoutScheme.indexOf('?');
  const hashStart = withoutScheme.indexOf('#');
  const cutPoints = [queryStart, hashStart].filter((idx) => idx >= 0);
  const pathPart =
    cutPoints.length > 0
      ? withoutScheme.slice(0, Math.min(...cutPoints))
      : withoutScheme;

  const firstSlash = pathPart.indexOf('/');
  if (firstSlash <= 0 || firstSlash === pathPart.length - 1) {
    return null;
  }

  try {
    const bucket = decodeURIComponent(pathPart.slice(0, firstSlash));
    const rawSegments = pathPart.slice(firstSlash + 1).split('/');
    const decodedSegments = rawSegments.map((segment) =>
      decodeURIComponent(segment),
    );
    if (
      !bucket ||
      decodedSegments.some(
        (segment) => segment.length === 0 || segment === '.' || segment === '..',
      )
    ) {
      return null;
    }
    return { bucket, key: decodedSegments.join('/') };
  } catch {
    return null;
  }
}

/**
 * uploadFile orchestrates a multi-step upload process:
 * 1. Validates file types and sizes client-side.
 * 2. Requests a signed PUT URL from the backend.
 * 3. Uploads the file directly to cloud storage (Supabase) or local Tauri blob store.
 * 4. Confirms the upload to the backend to persist metadata.
 */
export async function uploadFile(
  client: ApolloClient,
  file: File,
  context: UploadContext,
  options?: { documentId?: string; projectId?: string; workspaceId?: string },
): Promise<{ url: string; id: string }> {
  // 1. Client-side validation
  if (!ALLOWED.includes(file.type))
    throw new Error(`Unsupported file type: ${file.type}`);

  const max = file.type.startsWith('video')
    ? 100 * 1024 * 1024
    : 10 * 1024 * 1024;
  if (file.size > max)
    throw new Error(
      `File too large (max ${file.type.startsWith('video') ? '100MB' : '10MB'})`,
    );

  // 2. Get signed upload URL from NestJS (or local desktop runtime)
  const { data: urlData } = await client.mutate({
    mutation: GetUploadUrlDocument,
    variables: {
      filename: file.name,
      mimeType: file.type,
      size: file.size,
      context,
      workspaceId: options?.workspaceId,
    },
  });

  if (!urlData?.getUploadUrl) {
    throw new Error('Failed to get upload URL');
  }

  const { uploadUrl, key } = urlData.getUploadUrl;

  // 3. Upload bytes to local Tauri blob store or Supabase Storage
  if (isTauriRuntime() || uploadUrl.startsWith('logyx-blob://')) {
    const parsed = parseLogyxBlobUrl(uploadUrl);
    const bucket = parsed?.bucket ?? UPLOAD_BUCKET_MAP[context];
    const targetKey = parsed?.key ?? key;
    const runtime = await acquireSharedDesktopRuntime();
    const bytes = new Uint8Array(await file.arrayBuffer());
    await runtime.blobs.putObject(bucket, targetKey, bytes, file.type);
  } else {
    const res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });

    if (!res.ok) throw new Error(`Storage upload failed: ${res.statusText}`);
  }

  // 4. Confirm — persists Upload row to Postgres or local SQLite
  const { data: confirmed } = await client.mutate({
    mutation: ConfirmUploadDocument,
    variables: {
      key,
      context,
      filename: file.name,
      mimeType: file.type,
      size: file.size,
      ...options,
    },
  });

  if (!confirmed?.confirmUpload) {
    throw new Error('Failed to confirm upload');
  }

  return {
    url: confirmed.confirmUpload.url,
    id: confirmed.confirmUpload.id,
  };
}
