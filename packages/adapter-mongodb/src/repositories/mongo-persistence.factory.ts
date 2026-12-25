import { AsyncLocalStorage } from 'node:async_hooks';
import type {
  ClockPort,
  CoreRepositories,
  IdGeneratorPort,
  OutboxPort,
  PluginStoragePort,
  UnitOfWork,
} from '@logyx/core/ports';
import { createId } from '@paralleldrive/cuid2';
import type { ClientSession, Db, MongoClient } from 'mongodb';
import { ensureMongoIndexes, MONGO_COLLECTIONS } from '../migrations/indexes.js';
import { createMongoBookmarkRepository } from './mongo-bookmark.repository.js';
import { createMongoBoardElementRepository } from './mongo-board-element.repository.js';
import {
  createMongoDocumentRepository,
  createMongoProjectGraphReadPort,
} from './mongo-document.repository.js';
import { createMongoApiKeyRepository } from './mongo-api-key.repository.js';
import { createMongoEntityBatchAdapter } from './mongo-entity-batch.adapter.js';
import { createMongoFokeraRepository } from './mongo-fokera.repository.js';
import { createMongoFolderRepository } from './mongo-folder.repository.js';
import { createMongoKanbanColumnRepository } from './mongo-kanban-column.repository.js';
import { createMongoKanbanTicketRepository } from './mongo-kanban-ticket.repository.js';
import { createMongoNotificationRepository } from './mongo-notification.repository.js';
import {
  createMongoMembershipRepository,
  createMongoOrganizationRepository,
} from './mongo-organization.repository.js';
import { MongoOutboxAdapter } from './mongo-outbox.adapter.js';
import { createMongoPluginRecordRepository } from './mongo-plugin-record.repository.js';
import { MongoPluginStorageAdapter } from './mongo-plugin-storage.adapter.js';
import { createMongoProjectRepository } from './mongo-project.repository.js';
import { createMongoSyncRepository } from './mongo-sync.repository.js';
import { createMongoThoughtBubbleRepository } from './mongo-thought-bubble.repository.js';
import { createMongoThoughtsBoardRepository } from './mongo-thoughts-board.repository.js';
import { createMongoTicketCollaborationRepository } from './mongo-ticket-collaboration.repository.js';
import { createMongoTicketLinksRepository } from './mongo-ticket-links.repository.js';
import { createMongoUploadRepository } from './mongo-upload.repository.js';
import { createMongoUserRepository } from './mongo-user.repository.js';
import { createMongoWorkspaceSearchAdapter } from './mongo-workspace-search.adapter.js';
import {
  sessionOptions,
  type FolderDoc,
  type MemberDoc,
  type OrganizationDoc,
  type ProjectDoc,
  type UserDoc,
} from './types.js';

export interface SeedMongoWorkspaceInput {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly folderId?: string;
  readonly userId: string;
  readonly role?: string;
  readonly userEmail?: string;
  readonly userName?: string;
  readonly workspaceName?: string;
  readonly projectName?: string;
  readonly folderName?: string;
}

export interface MongoPersistenceOptions {
  readonly clock?: ClockPort;
  readonly ids?: IdGeneratorPort;
}

export interface MongoPersistence {
  readonly db: Db;
  readonly repositories: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  readonly pluginStorage: PluginStoragePort;
  readonly outbox: OutboxPort;
  ensureIndexes(): Promise<void>;
  seedWorkspace(seed: SeedMongoWorkspaceInput): Promise<void>;
}

const defaultClock: ClockPort = { now: () => new Date() };
const defaultIds: IdGeneratorPort = {
  cuid: () => createId(),
  uuid: () => globalThis.crypto.randomUUID(),
};

function buildCoreRepositories(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): CoreRepositories {
  return {
    uploads: createMongoUploadRepository(db, clock, ids, session),
    bookmarks: createMongoBookmarkRepository(db, clock, ids, session),
    documents: createMongoDocumentRepository(db, clock, ids, session),
    projects: createMongoProjectRepository(db, clock, ids, session),
    folders: createMongoFolderRepository(db, clock, ids, session),
    memberships: createMongoMembershipRepository(db, session),
    organizations: createMongoOrganizationRepository(db, session),
    users: createMongoUserRepository(db, clock, ids, session),
    apiKeys: createMongoApiKeyRepository(db, clock, ids, session),
    projectGraph: createMongoProjectGraphReadPort(db, session),
    thoughtsBoards: createMongoThoughtsBoardRepository(db, clock, ids, session),
    boardElements: createMongoBoardElementRepository(db, clock, ids, session),
    fokeras: createMongoFokeraRepository(db, clock, ids, session),
    thoughtBubbles: createMongoThoughtBubbleRepository(db, clock, ids, session),
    kanbanColumns: createMongoKanbanColumnRepository(db, clock, ids, session),
    kanbanTickets: createMongoKanbanTicketRepository(db, clock, ids, session),
    ticketCollaboration: createMongoTicketCollaborationRepository(db, clock, ids, session),
    ticketLinks: createMongoTicketLinksRepository(db, ids, session),
    notifications: createMongoNotificationRepository(db, clock, ids, session),
    workspaceSearch: createMongoWorkspaceSearchAdapter(db, session),
    entityBatch: createMongoEntityBatchAdapter(db, session),
    sync: createMongoSyncRepository(db, clock, ids, session),
    pluginRecords: createMongoPluginRecordRepository(db, clock, ids, session),
  };
}

export async function seedMongoWorkspace(
  db: Db,
  seed: SeedMongoWorkspaceInput,
  clock: ClockPort = defaultClock,
  ids: IdGeneratorPort = defaultIds,
  session?: ClientSession,
): Promise<void> {
  const now = clock.now();
  const email = seed.userEmail ?? `${seed.userId}@local.test`;
  const userName = seed.userName ?? 'Local User';
  const orgName = seed.workspaceName ?? 'Local Workspace';
  const role = seed.role ?? 'owner';
  const projectName = seed.projectName ?? 'Default Project';
  const opts = { upsert: true, ...sessionOptions(session) };

  await db
    .collection<UserDoc>(MONGO_COLLECTIONS.users)
    .updateOne(
      { _id: seed.userId },
      {
        $setOnInsert: {
          _id: seed.userId,
          name: userName,
          email,
          emailVerified: true,
          image: null,
          settings: null,
          createdAt: now,
          updatedAt: now,
        },
      },
      opts,
    );

  await db
    .collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations)
    .updateOne(
      { _id: seed.workspaceId },
      {
        $setOnInsert: {
          _id: seed.workspaceId,
          name: orgName,
          slug: seed.workspaceId,
          logo: null,
          metadata: null,
          createdAt: now,
        },
      },
      opts,
    );

  await db
    .collection<MemberDoc>(MONGO_COLLECTIONS.members)
    .updateOne(
      { organizationId: seed.workspaceId, userId: seed.userId },
      {
        $setOnInsert: {
          _id: ids.cuid(),
          organizationId: seed.workspaceId,
          userId: seed.userId,
          email,
          role,
          createdAt: now,
        },
      },
      opts,
    );

  await db
    .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
    .updateOne(
      { _id: seed.projectId },
      {
        $setOnInsert: {
          _id: seed.projectId,
          name: projectName,
          authorId: seed.userId,
          organizationId: seed.workspaceId,
          position: 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      },
      opts,
    );

  if (seed.folderId) {
    await db
      .collection<FolderDoc>(MONGO_COLLECTIONS.folders)
      .updateOne(
        { _id: seed.folderId },
        {
          $setOnInsert: {
            _id: seed.folderId,
            name: seed.folderName ?? 'Default Folder',
            authorId: seed.userId,
            projectId: seed.projectId,
            parentId: null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        },
        opts,
      );
  }
}

export function createMongoPersistence(
  client: MongoClient,
  dbName?: string,
  options: MongoPersistenceOptions = {},
): MongoPersistence {
  const db = dbName ? client.db(dbName) : client.db();
  const clock = options.clock ?? defaultClock;
  const ids = options.ids ?? defaultIds;
  const sessionStore = new AsyncLocalStorage<ClientSession>();
  const repositories = buildCoreRepositories(db, clock, ids);

  const unitOfWork: UnitOfWork = {
    async run<T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T> {
      const existingSession = sessionStore.getStore();
      if (existingSession) {
        return work(buildCoreRepositories(db, clock, ids, existingSession));
      }
      const session = client.startSession();
      try {
        return await session.withTransaction(async () =>
          sessionStore.run(session, () =>
            work(buildCoreRepositories(db, clock, ids, session)),
          ),
        );
      } finally {
        await session.endSession();
      }
    },
  };

  return {
    db,
    repositories,
    unitOfWork,
    pluginStorage: new MongoPluginStorageAdapter(db, clock),
    outbox: new MongoOutboxAdapter(db, clock, ids),
    ensureIndexes: () => ensureMongoIndexes(db),
    seedWorkspace: (seed) =>
      seedMongoWorkspace(db, seed, clock, ids, sessionStore.getStore()),
  };
}
