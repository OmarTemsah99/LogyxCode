import type {
  ClockPort,
  CoreRepositories,
  IdGeneratorPort,
  OutboxPort,
  PluginStoragePort,
  UnitOfWork,
} from '@logyx/core/ports';
import { createId } from '@paralleldrive/cuid2';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import { runSqliteMigrations } from '../migrations/runner.js';
import { toIso } from './row-mappers.js';
import { createSqliteApiKeyRepository } from './sqlite-api-key.repository.js';
import { createSqliteBoardElementRepository } from './sqlite-board-element.repository.js';
import { createSqliteBookmarkRepository } from './sqlite-bookmark.repository.js';
import {
  createSqliteDocumentRepository,
  createSqliteProjectGraphReadPort,
} from './sqlite-document.repository.js';
import { createSqliteEntityBatchAdapter } from './sqlite-entity-batch.adapter.js';
import { createSqliteFokeraRepository } from './sqlite-fokera.repository.js';
import { createSqliteFolderRepository } from './sqlite-folder.repository.js';
import { createSqliteKanbanColumnRepository } from './sqlite-kanban-column.repository.js';
import { createSqliteKanbanTicketRepository } from './sqlite-kanban-ticket.repository.js';
import { createSqliteNotificationRepository } from './sqlite-notification.repository.js';
import {
  createSqliteMembershipRepository,
  createSqliteOrganizationRepository,
} from './sqlite-organization.repository.js';
import { SqliteOutboxAdapter } from './sqlite-outbox.adapter.js';
import { createSqlitePluginRecordRepository } from './sqlite-plugin-record.repository.js';
import { SqlitePluginStorageAdapter } from './sqlite-plugin-storage.adapter.js';
import { createSqliteProjectRepository } from './sqlite-project.repository.js';
import { createSqliteSyncRepository } from './sqlite-sync.repository.js';
import { createSqliteThoughtBubbleRepository } from './sqlite-thought-bubble.repository.js';
import { createSqliteThoughtsBoardRepository } from './sqlite-thoughts-board.repository.js';
import { createSqliteTicketCollaborationRepository } from './sqlite-ticket-collaboration.repository.js';
import { createSqliteTicketLinksRepository } from './sqlite-ticket-links.repository.js';
import { createSqliteUploadRepository } from './sqlite-upload.repository.js';
import { createSqliteUserRepository } from './sqlite-user.repository.js';
import { createSqliteWorkspaceSearchAdapter } from './sqlite-workspace-search.adapter.js';

export interface SeedWorkspaceInput {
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

export interface SqlitePersistenceOptions {
  readonly clock?: ClockPort;
  readonly ids?: IdGeneratorPort;
}

export interface SqlitePersistence {
  readonly repositories: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  readonly pluginStorage: PluginStoragePort;
  readonly outbox: OutboxPort;
  runMigrations(): Promise<string[]>;
  seedWorkspace(seed: SeedWorkspaceInput): Promise<void>;
}

const defaultClock: ClockPort = { now: () => new Date() };
const defaultIds: IdGeneratorPort = {
  cuid: () => createId(),
  uuid: () => globalThis.crypto.randomUUID(),
};

function buildCoreRepositories(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  inTransaction: boolean,
): CoreRepositories {
  return {
    uploads: createSqliteUploadRepository(executor, clock, ids),
    bookmarks: createSqliteBookmarkRepository(executor, clock, ids),
    documents: createSqliteDocumentRepository(executor, clock, ids),
    projects: createSqliteProjectRepository(executor, clock, ids),
    folders: createSqliteFolderRepository(executor, clock, ids),
    memberships: createSqliteMembershipRepository(executor),
    organizations: createSqliteOrganizationRepository(executor),
    users: createSqliteUserRepository(executor, clock, ids),
    apiKeys: createSqliteApiKeyRepository(executor, clock, ids),
    projectGraph: createSqliteProjectGraphReadPort(executor),
    thoughtsBoards: createSqliteThoughtsBoardRepository(executor, clock, ids),
    boardElements: createSqliteBoardElementRepository(executor, clock, ids),
    fokeras: createSqliteFokeraRepository(executor, clock, ids),
    thoughtBubbles: createSqliteThoughtBubbleRepository(executor, clock, ids),
    kanbanColumns: createSqliteKanbanColumnRepository(executor, clock, ids),
    kanbanTickets: createSqliteKanbanTicketRepository(executor, clock, ids),
    ticketCollaboration: createSqliteTicketCollaborationRepository(executor, clock, ids),
    ticketLinks: createSqliteTicketLinksRepository(executor, ids),
    notifications: createSqliteNotificationRepository(executor, clock, ids),
    workspaceSearch: createSqliteWorkspaceSearchAdapter(executor),
    entityBatch: createSqliteEntityBatchAdapter(executor),
    sync: createSqliteSyncRepository(executor, clock, ids, inTransaction),
    pluginRecords: createSqlitePluginRecordRepository(executor, clock, ids),
  };
}

export async function seedSqliteWorkspace(
  executor: SqliteExecutor,
  seed: SeedWorkspaceInput,
  clock: ClockPort = defaultClock,
  ids: IdGeneratorPort = defaultIds,
): Promise<void> {
  const now = toIso(clock.now());
  const email = seed.userEmail ?? `${seed.userId}@local.test`;
  const userName = seed.userName ?? 'Local User';
  const orgName = seed.workspaceName ?? 'Local Workspace';
  const role = seed.role ?? 'owner';
  const projectName = seed.projectName ?? 'Default Project';

  await executor.transaction(async (tx) => {
    await tx.execute(
      `INSERT OR IGNORE INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
       VALUES (?, ?, ?, 1, ?, ?)`,
      [seed.userId, userName, email, now, now],
    );
    await tx.execute(
      `INSERT OR IGNORE INTO "Organization" ("id", "name", "slug", "createdAt")
       VALUES (?, ?, ?, ?)`,
      [seed.workspaceId, orgName, seed.workspaceId, now],
    );
    await tx.execute(
      `INSERT OR IGNORE INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
       VALUES (?, ?, ?, ?, ?, ?)`,
      [ids.cuid(), seed.workspaceId, seed.userId, email, role, now],
    );
    await tx.execute(
      `INSERT OR IGNORE INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      [seed.projectId, projectName, seed.userId, seed.workspaceId, now, now],
    );
    if (seed.folderId) {
      await tx.execute(
        `INSERT OR IGNORE INTO "Folder" ("id", "name", "authorId", "projectId", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, ?)`,
        [seed.folderId, seed.folderName ?? 'Default Folder', seed.userId, seed.projectId, now, now],
      );
    }
  });
}

export function createSqlitePersistence(
  executor: SqliteExecutor,
  options: SqlitePersistenceOptions = {},
): SqlitePersistence {
  const clock = options.clock ?? defaultClock;
  const ids = options.ids ?? defaultIds;
  const repositories = buildCoreRepositories(executor, clock, ids, false);
  const unitOfWork: UnitOfWork = {
    run: <T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T> =>
      executor.transaction((tx) =>
        work(buildCoreRepositories(tx, clock, ids, true)),
      ),
  };
  const pluginStorage = new SqlitePluginStorageAdapter(executor, clock);
  const outbox = new SqliteOutboxAdapter(executor, clock, ids);

  return {
    repositories,
    unitOfWork,
    pluginStorage,
    outbox,
    runMigrations: () => runSqliteMigrations(executor, { clock }),
    seedWorkspace: (seed) => seedSqliteWorkspace(executor, seed, clock, ids),
  };
}
