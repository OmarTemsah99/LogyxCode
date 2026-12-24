import { z } from 'zod';

export const createDocumentInputSchema = z.object({
  name: z.string(),
  rawContent: z.string().optional(),
  content: z.unknown().optional(),
  projectId: z.string().min(1),
  folderId: z.string().nullable().optional(),
});

export const updateDocumentInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  rawContent: z.string().nullable().optional(),
  content: z.unknown().optional(),
  projectId: z.string().min(1).optional(),
  folderId: z.string().nullable().optional(),
});

export const editorChangeSchema = z
  .object({
    id: z.string().min(1),
    _deleted: z.boolean().optional(),
  })
  .catchall(z.unknown());

export const syncDocumentBlocksInputSchema = z.object({
  docId: z.string().min(1),
  clientVersion: z.number().int(),
  changes: z.array(editorChangeSchema),
});

export const renameDocumentInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

export const moveDocumentInputSchema = z.object({
  id: z.string().min(1),
  folderId: z.string().nullable(),
});

export const reorderDocumentsInputSchema = z.object({
  workspaceId: z.string().min(1),
  items: z.array(
    z.object({
      id: z.string().min(1),
      order: z.number().int(),
    }),
  ),
});

export const documentIdInputSchema = z.object({
  id: z.string().min(1),
});

export const documentRefInputSchema = z.object({
  documentId: z.string().min(1),
});

export const documentSidInputSchema = z.object({
  sid: z.number().int(),
});

export const listDocumentsInputSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1).optional(),
  skip: z.number().int().nonnegative().optional(),
  take: z.number().int().positive().optional(),
  includeContent: z.boolean().optional(),
});

export const deletedDocumentsInputSchema = z.object({
  workspaceId: z.string().min(1),
});

export const syncDocumentLinksInputSchema = z.object({
  sourceId: z.string().min(1),
  projectId: z.string().min(1),
  newTargetIds: z.array(z.string().min(1)),
});

export const documentGraphInputSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1),
});

export const publicByTokenInputSchema = z.object({
  shareToken: z.string().min(1),
});

export const emptyDocumentInputSchema = z.object({});

export type CreateDocumentInput = z.infer<typeof createDocumentInputSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentInputSchema>;
export type EditorChange = z.infer<typeof editorChangeSchema>;
export type SyncDocumentBlocksInput = z.infer<typeof syncDocumentBlocksInputSchema>;
export type RenameDocumentInput = z.infer<typeof renameDocumentInputSchema>;
export type MoveDocumentInput = z.infer<typeof moveDocumentInputSchema>;
export type SyncDocumentLinksInput = z.infer<typeof syncDocumentLinksInputSchema>;
export type ListDocumentsInput = z.infer<typeof listDocumentsInputSchema>;
