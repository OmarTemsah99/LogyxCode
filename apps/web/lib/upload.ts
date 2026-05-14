import { ApolloClient } from '@apollo/client';
import {
  GetUploadUrlDocument,
  ConfirmUploadDocument,
  UploadContext,
} from '@/src/gql/graphql';

const ALLOWED = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/ogg',
];

/**
 * uploadFile orchestrates a multi-step upload process:
 * 1. Validates file types and sizes client-side.
 * 2. Requests a signed PUT URL from the backend.
 * 3. Uploads the file directly to cloud storage (Supabase).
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

  // 2. Get signed upload URL from NestJS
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

  // 3. Upload DIRECTLY to Supabase Storage via fetch
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });

  if (!res.ok) throw new Error(`Storage upload failed: ${res.statusText}`);

  // 4. Confirm — persists Upload row to Postgres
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
