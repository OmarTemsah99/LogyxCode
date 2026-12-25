import { z } from 'zod';

export const syncMutationOperationSchema = z.enum(['upsert', 'delete']);

export const syncPushMutationSchema = z.object({
  mutationId: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  operation: syncMutationOperationSchema,
  payload: z.record(z.string(), z.unknown()),
  baseVersion: z.number().int().min(0).nullable().optional(),
  clientUpdatedAt: z.string().nullable().optional(),
});

export const syncPushInputSchema = z.object({
  workspaceId: z.string().min(1),
  deviceId: z.string().min(1),
  mutations: z.array(syncPushMutationSchema).max(200),
});

export const syncPullInputSchema = z.object({
  workspaceId: z.string().min(1),
  deviceId: z.string().min(1),
  sinceSeq: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(500).default(200),
});

export const syncStatusInputSchema = z.object({
  workspaceId: z.string().min(1),
  deviceId: z.string().min(1),
});

const recordArraySchema = z.array(z.record(z.string(), z.unknown())).optional();

export const workspaceClaimSnapshotSchema = z.object({
  projects: recordArraySchema,
  folders: recordArraySchema,
  documents: recordArraySchema,
  uploads: recordArraySchema,
  bookmarks: recordArraySchema,
  thoughtsBoards: recordArraySchema,
  thoughtBubbles: recordArraySchema,
  fokeras: recordArraySchema,
  boardElements: recordArraySchema,
  kanbanColumns: recordArraySchema,
  kanbanTickets: recordArraySchema,
  ticketAttachments: recordArraySchema,
  pluginRecords: recordArraySchema,
});

export const syncClaimWorkspaceInputSchema = z.object({
  localWorkspaceId: z.string().min(1),
  cloudWorkspaceId: z.string().min(1),
  localUserId: z.string().min(1),
  deviceId: z.string().min(1),
  snapshot: workspaceClaimSnapshotSchema,
});

export const syncExportWorkspaceSnapshotInputSchema = z.object({
  workspaceId: z.string().min(1),
});

export type SyncPushInput = z.infer<typeof syncPushInputSchema>;
export type SyncPullInput = z.infer<typeof syncPullInputSchema>;
export type SyncStatusInput = z.infer<typeof syncStatusInputSchema>;
export type SyncClaimWorkspaceInput = z.infer<typeof syncClaimWorkspaceInputSchema>;
export type SyncExportWorkspaceSnapshotInput = z.infer<
  typeof syncExportWorkspaceSnapshotInputSchema
>;
