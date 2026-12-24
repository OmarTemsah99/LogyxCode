import { z } from 'zod';
import { UploadContext } from '../../domain/entities.js';

export const uploadContextSchema = z.enum([
  UploadContext.EDITOR_INLINE,
  UploadContext.DOCUMENT_ATTACHMENT,
  UploadContext.USER_AVATAR,
  UploadContext.TICKET_ATTACHMENT,
  UploadContext.BOARD_IMAGE,
]);

export const getUploadUrlInputSchema = z.object({
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  size: z.number().int().nonnegative(),
  context: uploadContextSchema,
  workspaceId: z.string().min(1).optional(),
});

export const confirmUploadInputSchema = z.object({
  key: z.string().min(1),
  context: uploadContextSchema,
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  size: z.number().int().nonnegative(),
  documentId: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
});

export const updateUploadInputSchema = z.object({
  id: z.string().min(1),
  filename: z.string().min(1).optional(),
  folderId: z.string().nullable().optional(),
});

export const idOnlyInputSchema = z.object({
  id: z.string().min(1),
});

export const emptyTrashInputSchema = z.object({
  workspaceId: z.string().min(1).optional(),
});

export const emptyInputSchema = z.object({});

export const cleanupOrphanedInlineInputSchema = z.object({
  documentId: z.string().min(1),
  currentUrls: z.array(z.string()),
});

export const deletedUploadsInputSchema = z.object({
  workspaceId: z.string().min(1),
});

export const documentAttachmentsInputSchema = z.object({
  documentId: z.string().min(1),
});

export const projectAttachmentsInputSchema = z.object({
  projectId: z.string().min(1),
});

export type GetUploadUrlInput = z.infer<typeof getUploadUrlInputSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadInputSchema>;
export type UpdateUploadInput = z.infer<typeof updateUploadInputSchema>;
export type CleanupOrphanedInlineInput = z.infer<typeof cleanupOrphanedInlineInputSchema>;
