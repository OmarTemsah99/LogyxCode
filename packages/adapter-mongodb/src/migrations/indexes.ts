import type { ClientSession, Db, MongoClient } from 'mongodb';
import type { CounterDoc } from '../repositories/types.js';

export const MONGO_COLLECTIONS = {
  users: 'User',
  apiKeys: 'ApiKey',
  organizations: 'Organization',
  members: 'Member',
  notifications: 'Notification',
  sessions: 'Session',
  projects: 'Project',
  folders: 'Folder',
  documents: 'Document',
  documentOperations: 'DocumentOperation',
  documentLinks: 'DocumentLink',
  bookmarks: 'Bookmark',
  uploads: 'Upload',
  thoughtsBoards: 'ThoughtsBoard',
  boardElements: 'BoardElement',
  thoughtBubbles: 'ThoughtBubble',
  fokeras: 'Fokera',
  kanbanColumns: 'KanbanColumn',
  kanbanTickets: 'KanbanTicket',
  ticketAssignees: 'TicketAssignee',
  ticketAttachments: 'TicketAttachment',
  ticketComments: 'TicketComment',
  ticketDocumentLinks: 'TicketDocumentLink',
  ticketFokeraLinks: 'TicketFokeraLink',
  ticketWatchers: 'TicketWatcher',
  pluginRecords: 'plugin_records',
  pluginRecordEntities: 'PluginRecord',
  syncCursors: 'SyncCursor',
  syncChanges: 'SyncChange',
  syncOutbox: 'sync_outbox',
  counters: 'counters',
} as const;

export interface InitReplicaSetOptions {
  readonly setName?: string;
  readonly host?: string;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
}

const ERR_ALREADY_INITIALIZED = 23;
const ERR_NAMESPACE_EXISTS = 48;
const ERR_NOT_YET_INITIALIZED = 94;

export function hasMongoErrorCode(error: unknown, code: number): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  return (error as { code?: unknown }).code === code;
}

async function ensureCollectionsExist(db: Db): Promise<void> {
  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existing.map((entry) => entry.name));
  for (const name of Object.values(MONGO_COLLECTIONS)) {
    if (existingNames.has(name)) {
      continue;
    }
    try {
      await db.createCollection(name);
    } catch (error) {
      if (!hasMongoErrorCode(error, ERR_NAMESPACE_EXISTS)) {
        throw error;
      }
    }
  }
}

export async function ensureMongoIndexes(db: Db): Promise<void> {
  // MongoDB multi-document transactions require target collections to exist beforehand.
  await ensureCollectionsExist(db);

  await Promise.all([
    db.collection(MONGO_COLLECTIONS.users).createIndexes([
      { key: { email: 1 }, name: 'user_email_unique', unique: true },
    ]),
    db.collection(MONGO_COLLECTIONS.apiKeys).createIndexes([
      { key: { keyHash: 1 }, name: 'api_key_hash_unique', unique: true },
      { key: { userId: 1 }, name: 'api_key_user_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.organizations).createIndexes([
      { key: { slug: 1 }, name: 'organization_slug_unique', unique: true },
    ]),
    db.collection(MONGO_COLLECTIONS.members).createIndexes([
      {
        key: { organizationId: 1, userId: 1 },
        name: 'member_org_user_unique',
        unique: true,
      },
      { key: { userId: 1 }, name: 'member_user_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.notifications).createIndexes([
      {
        key: { userId: 1, createdAt: -1 },
        name: 'notification_user_created_idx',
      },
      { key: { createdAt: 1 }, name: 'notification_created_idx' },
      {
        key: { actorId: 1, type: 1, docId: 1 },
        name: 'notification_actor_type_doc_idx',
      },
      { key: { userId: 1 }, name: 'notification_user_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.sessions).createIndexes([
      { key: { token: 1 }, name: 'session_token_unique', unique: true },
      {
        key: { userId: 1, updatedAt: -1 },
        name: 'session_user_updated_idx',
      },
    ]),
    db.collection(MONGO_COLLECTIONS.projects).createIndexes([
      { key: { organizationId: 1, deletedAt: 1 }, name: 'project_org_deleted_idx' },
      { key: { name: 'text' }, name: 'project_text_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.folders).createIndexes([
      { key: { projectId: 1, deletedAt: 1 }, name: 'folder_project_deleted_idx' },
      { key: { name: 'text' }, name: 'folder_text_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.documents).createIndexes([
      { key: { sid: 1 }, name: 'document_sid_unique', unique: true },
      { key: { projectId: 1, deletedAt: 1 }, name: 'document_project_deleted_idx' },
      {
        key: { shareToken: 1 },
        name: 'document_share_token_unique_sparse',
        unique: true,
        sparse: true,
      },
      { key: { name: 'text', rawContent: 'text' }, name: 'document_text_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.bookmarks).createIndexes([
      {
        key: { userId: 1, documentId: 1 },
        name: 'bookmark_user_doc_unique',
        unique: true,
      },
      { key: { userId: 1, projectId: 1 }, name: 'bookmark_user_project_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.documentLinks).createIndexes([
      {
        key: { sourceId: 1, targetId: 1 },
        name: 'document_link_source_target_unique',
        unique: true,
      },
      { key: { projectId: 1 }, name: 'document_link_project_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.documentOperations).createIndexes([
      { key: { docId: 1, createdAt: 1 }, name: 'document_op_doc_created_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.uploads).createIndexes([
      { key: { projectId: 1, deletedAt: 1 }, name: 'upload_project_deleted_idx' },
      { key: { documentId: 1, deletedAt: 1 }, name: 'upload_document_deleted_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.thoughtsBoards).createIndexes([
      {
        key: { projectId: 1 },
        name: 'thoughts_board_project_unique_sparse',
        unique: true,
        sparse: true,
      },
      {
        key: { shareToken: 1 },
        name: 'thoughts_board_share_token_unique_sparse',
        unique: true,
        sparse: true,
      },
      { key: { userId: 1 }, name: 'thoughts_board_user_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.boardElements).createIndexes([
      { key: { thoughtsBoardId: 1 }, name: 'board_element_board_idx' },
      { key: { thoughtsBoardId: 1, seq: 1 }, name: 'board_element_board_seq_idx' },
      { key: { parentId: 1 }, name: 'board_element_parent_idx' },
      { key: { createdById: 1 }, name: 'board_element_created_by_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.thoughtBubbles).createIndexes([
      { key: { thoughtsBoardId: 1 }, name: 'thought_bubble_board_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.fokeras).createIndexes([
      {
        key: { elementId: 1 },
        name: 'fokera_element_unique_sparse',
        unique: true,
        sparse: true,
      },
      { key: { thoughtsBoardId: 1 }, name: 'fokera_board_idx' },
      { key: { name: 'text' }, name: 'fokera_text_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.kanbanColumns).createIndexes([
      {
        key: { projectId: 1, position: 1 },
        name: 'kanban_column_project_position_idx',
      },
    ]),
    db.collection(MONGO_COLLECTIONS.kanbanTickets).createIndexes([
      {
        key: { projectId: 1, position: 1 },
        name: 'kanban_ticket_project_position_idx',
      },
      {
        key: { projectId: 1, status: 1, position: 1 },
        name: 'kanban_ticket_project_status_position_idx',
      },
      { key: { status: 1 }, name: 'kanban_ticket_status_idx' },
      { key: { authorId: 1 }, name: 'kanban_ticket_author_idx' },
      { key: { title: 'text' }, name: 'kanban_ticket_text_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.ticketAssignees).createIndexes([
      {
        key: { ticketId: 1, userId: 1 },
        name: 'ticket_assignee_ticket_user_unique',
        unique: true,
      },
      { key: { userId: 1 }, name: 'ticket_assignee_user_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.ticketAttachments).createIndexes([
      {
        key: { ticketId: 1, uploadId: 1 },
        name: 'ticket_attachment_ticket_upload_unique',
        unique: true,
      },
      { key: { uploadId: 1 }, name: 'ticket_attachment_upload_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.ticketComments).createIndexes([
      {
        key: { ticketId: 1, createdAt: 1 },
        name: 'ticket_comment_ticket_created_idx',
      },
      { key: { authorId: 1 }, name: 'ticket_comment_author_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.ticketDocumentLinks).createIndexes([
      {
        key: { ticketId: 1, documentId: 1 },
        name: 'ticket_doc_link_ticket_doc_unique',
        unique: true,
      },
      { key: { documentId: 1 }, name: 'ticket_doc_link_doc_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.ticketFokeraLinks).createIndexes([
      {
        key: { ticketId: 1, fokeraId: 1 },
        name: 'ticket_fokera_link_ticket_fokera_unique',
        unique: true,
      },
      { key: { fokeraId: 1 }, name: 'ticket_fokera_link_fokera_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.ticketWatchers).createIndexes([
      {
        key: { ticketId: 1, userId: 1 },
        name: 'ticket_watcher_ticket_user_idx',
      },
      { key: { userId: 1 }, name: 'ticket_watcher_user_idx' },
    ]),
    db.collection(MONGO_COLLECTIONS.pluginRecords).createIndexes([
      {
        key: { workspaceId: 1, pluginId: 1, namespace: 1, key: 1 },
        name: 'plugin_records_scope_key_unique',
        unique: true,
      },
    ]),
    db.collection(MONGO_COLLECTIONS.pluginRecordEntities).createIndexes([
      {
        key: { workspaceId: 1, pluginId: 1, namespace: 1, key: 1 },
        name: 'plugin_record_scope_key_unique',
        unique: true,
      },
      {
        key: { workspaceId: 1, pluginId: 1, namespace: 1 },
        name: 'plugin_record_scope_idx',
      },
    ]),
    db.collection(MONGO_COLLECTIONS.syncCursors).createIndexes([
      {
        key: { workspaceId: 1, deviceId: 1 },
        name: 'sync_cursor_workspace_device_unique',
        unique: true,
      },
      {
        key: { userId: 1, workspaceId: 1 },
        name: 'sync_cursor_user_workspace_idx',
      },
    ]),
    db.collection(MONGO_COLLECTIONS.syncChanges).createIndexes([
      {
        key: { workspaceId: 1, seq: 1 },
        name: 'sync_change_workspace_seq_unique',
        unique: true,
      },
      {
        key: { workspaceId: 1, mutationId: 1 },
        name: 'sync_change_workspace_mutation_unique',
        unique: true,
      },
      {
        key: { workspaceId: 1, entityType: 1, entityId: 1 },
        name: 'sync_change_workspace_entity_idx',
      },
      {
        key: { actorId: 1 },
        name: 'sync_change_actor_idx',
      },
    ]),
    db.collection(MONGO_COLLECTIONS.syncOutbox).createIndexes([
      {
        key: { workspaceId: 1, syncedAt: 1, createdAt: 1 },
        name: 'sync_outbox_workspace_synced_created_idx',
      },
    ]),
  ]);
}

export async function nextSequence(
  db: Db,
  sequenceName: string,
  session?: ClientSession,
): Promise<number> {
  const result = await db
    .collection<CounterDoc>(MONGO_COLLECTIONS.counters)
    .findOneAndUpdate(
      { _id: sequenceName },
      { $inc: { seq: 1 } },
      {
        upsert: true,
        returnDocument: 'after',
        ...(session ? { session } : {}),
      },
    );
  if (!result || typeof result.seq !== 'number') {
    throw new Error(`Failed to increment counter sequence "${sequenceName}"`);
  }
  return result.seq;
}

async function waitForWritablePrimary(
  client: MongoClient,
  timeoutMs: number,
  pollIntervalMs: number,
): Promise<void> {
  const admin = client.db('admin');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hello = await admin.command({ hello: 1 });
    if (hello.isWritablePrimary === true) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
  throw new Error(`Timed out waiting for MongoDB writable PRIMARY after ${timeoutMs}ms`);
}

export async function initReplicaSetIfNeeded(
  client: MongoClient,
  options: InitReplicaSetOptions = {},
): Promise<void> {
  const setName = options.setName ?? 'rs0';
  const host = options.host ?? '127.0.0.1:27018';
  const timeoutMs = options.timeoutMs ?? 15_000;
  const pollIntervalMs = options.pollIntervalMs ?? 100;
  const admin = client.db('admin');

  try {
    await admin.command({ replSetGetStatus: 1 });
  } catch (error) {
    if (!hasMongoErrorCode(error, ERR_NOT_YET_INITIALIZED)) {
      throw error;
    }
    try {
      await admin.command({
        replSetInitiate: {
          _id: setName,
          members: [{ _id: 0, host }],
        },
      });
    } catch (initError) {
      if (!hasMongoErrorCode(initError, ERR_ALREADY_INITIALIZED)) {
        throw initError;
      }
    }
  }

  await waitForWritablePrimary(client, timeoutMs, pollIntervalMs);
}
