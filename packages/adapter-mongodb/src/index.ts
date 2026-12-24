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

export {
  createMongoFolderReadPort,
  createMongoMembershipReadPort,
  createMongoProjectReadPort,
  createMongoUserProfilePort,
} from './repositories/mongo-workspace-read.adapter.js';

export { MongoPluginStorageAdapter } from './repositories/mongo-plugin-storage.adapter.js';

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
  type BookmarkDoc,
  type CounterDoc,
  type DocumentDoc,
  type DocumentLinkDoc,
  type DocumentOperationDoc,
  type FolderDoc,
  type MemberDoc,
  type OrganizationDoc,
  type PluginRecordDoc,
  type ProjectDoc,
  type SyncOutboxDoc,
  type UploadDoc,
  type UserDoc,
} from './repositories/types.js';
