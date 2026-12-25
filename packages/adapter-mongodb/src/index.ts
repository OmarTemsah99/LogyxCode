export { MongoClient, type MongoClientOptions } from 'mongodb';

export {
  ensureMongoIndexes,
  hasMongoErrorCode,
  initReplicaSetIfNeeded,
  MONGO_COLLECTIONS,
  nextSequence,
  type InitReplicaSetOptions,
} from './migrations/indexes.js';

export {
  createMongoDocumentRepository,
  createMongoProjectGraphReadPort,
} from './repositories/mongo-document.repository.js';

export { createMongoBookmarkRepository } from './repositories/mongo-bookmark.repository.js';

export { createMongoUploadRepository } from './repositories/mongo-upload.repository.js';

export { createMongoUserRepository } from './repositories/mongo-user.repository.js';

export { createMongoApiKeyRepository } from './repositories/mongo-api-key.repository.js';

export {
  createMongoMembershipRepository,
  createMongoOrganizationRepository,
} from './repositories/mongo-organization.repository.js';

export { createMongoProjectRepository } from './repositories/mongo-project.repository.js';

export { createMongoFolderRepository } from './repositories/mongo-folder.repository.js';

export { createMongoThoughtsBoardRepository } from './repositories/mongo-thoughts-board.repository.js';

export { createMongoBoardElementRepository } from './repositories/mongo-board-element.repository.js';

export { createMongoFokeraRepository } from './repositories/mongo-fokera.repository.js';

export { createMongoThoughtBubbleRepository } from './repositories/mongo-thought-bubble.repository.js';

export { createMongoKanbanColumnRepository } from './repositories/mongo-kanban-column.repository.js';

export {
  cascadeDeleteTicketChildren,
  createMongoKanbanTicketRepository,
} from './repositories/mongo-kanban-ticket.repository.js';

export { createMongoTicketCollaborationRepository } from './repositories/mongo-ticket-collaboration.repository.js';

export { createMongoTicketLinksRepository } from './repositories/mongo-ticket-links.repository.js';

export { createMongoNotificationRepository } from './repositories/mongo-notification.repository.js';

export { createMongoWorkspaceSearchAdapter } from './repositories/mongo-workspace-search.adapter.js';

export { createMongoEntityBatchAdapter } from './repositories/mongo-entity-batch.adapter.js';

export {
  createMongoFolderReadPort,
  createMongoMembershipReadPort,
  createMongoProjectReadPort,
  createMongoUserProfilePort,
} from './repositories/mongo-workspace-read.adapter.js';

export { MongoPluginStorageAdapter } from './repositories/mongo-plugin-storage.adapter.js';

export { createMongoPluginRecordRepository } from './repositories/mongo-plugin-record.repository.js';

export { createMongoSyncRepository } from './repositories/mongo-sync.repository.js';

export { MongoOutboxAdapter } from './repositories/mongo-outbox.adapter.js';

export {
  createMongoPersistence,
  seedMongoWorkspace,
  type MongoPersistence,
  type MongoPersistenceOptions,
  type SeedMongoWorkspaceInput,
} from './repositories/mongo-persistence.factory.js';

export {
  escapeRegex,
  type ApiKeyDoc,
  type BoardElementDoc,
  type BookmarkDoc,
  type CounterDoc,
  type DocumentDoc,
  type DocumentLinkDoc,
  type DocumentOperationDoc,
  type FokeraDoc,
  type FolderDoc,
  type KanbanColumnDoc,
  type KanbanTicketDoc,
  type MemberDoc,
  type NotificationDoc,
  type OrganizationDoc,
  type PluginRecordDoc,
  type PluginRecordEntityDoc,
  type ProjectDoc,
  type SessionDoc,
  type SyncChangeDoc,
  type SyncCursorDoc,
  type SyncOutboxDoc,
  type ThoughtBubbleDoc,
  type ThoughtsBoardDoc,
  type TicketAssigneeDoc,
  type TicketAttachmentDoc,
  type TicketCommentDoc,
  type TicketDocumentLinkDoc,
  type TicketFokeraLinkDoc,
  type TicketWatcherDoc,
  type UploadDoc,
  type UserDoc,
} from './repositories/types.js';
