import type {
  ClockPort,
  CoreRepositories,
  IdGeneratorPort,
  OutboxPort,
  PluginStoragePort,
  UnitOfWork,
} from '@logyx/core/ports';
import { createId } from '@paralleldrive/cuid2';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import { runMysqlMigrations } from '../migrations/runner.js';
import { createMysqlApiKeyRepository } from './mysql-api-key.repository.js';
import { createMysqlBoardElementRepository } from './mysql-board-element.repository.js';
import { createMysqlBookmarkRepository } from './mysql-bookmark.repository.js';
import {
  createMysqlDocumentRepository,
  createMysqlProjectGraphReadPort,
} from './mysql-document.repository.js';
import { createMysqlEntityBatchAdapter } from './mysql-entity-batch.adapter.js';
import { createMysqlFokeraRepository } from './mysql-fokera.repository.js';
import { createMysqlFolderRepository } from './mysql-folder.repository.js';
import { createMysqlKanbanColumnRepository } from './mysql-kanban-column.repository.js';
import { createMysqlKanbanTicketRepository } from './mysql-kanban-ticket.repository.js';
import { createMysqlNotificationRepository } from './mysql-notification.repository.js';
import {
  createMysqlMembershipRepository,
  createMysqlOrganizationRepository,
} from './mysql-organization.repository.js';
import { MysqlOutboxAdapter } from './mysql-outbox.adapter.js';
import { createMysqlPluginRecordRepository } from './mysql-plugin-record.repository.js';
import { MysqlPluginStorageAdapter } from './mysql-plugin-storage.adapter.js';
import { createMysqlProjectRepository } from './mysql-project.repository.js';
import { createMysqlSyncRepository } from './mysql-sync.repository.js';
import { createMysqlThoughtBubbleRepository } from './mysql-thought-bubble.repository.js';
import { createMysqlThoughtsBoardRepository } from './mysql-thoughts-board.repository.js';
import { createMysqlTicketCollaborationRepository } from './mysql-ticket-collaboration.repository.js';
import { createMysqlTicketLinksRepository } from './mysql-ticket-links.repository.js';
import { createMysqlUploadRepository } from './mysql-upload.repository.js';
import { createMysqlUserRepository } from './mysql-user.repository.js';
import { createMysqlWorkspaceSearchAdapter } from './mysql-workspace-search.adapter.js';
import { toIso } from './row-mappers.js';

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

export interface MysqlPersistenceOptions {
  readonly clock?: ClockPort;
  readonly ids?: IdGeneratorPort;
}

export interface MysqlPersistence {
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
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): CoreRepositories {
  return {
    uploads: createMysqlUploadRepository(executor, clock, ids),
    bookmarks: createMysqlBookmarkRepository(executor, clock, ids),
    documents: createMysqlDocumentRepository(executor, clock, ids),
    projects: createMysqlProjectRepository(executor, clock, ids),
    folders: createMysqlFolderRepository(executor, clock, ids),
    memberships: createMysqlMembershipRepository(executor),
    organizations: createMysqlOrganizationRepository(executor),
    users: createMysqlUserRepository(executor, clock, ids),
    apiKeys: createMysqlApiKeyRepository(executor, clock, ids),
    projectGraph: createMysqlProjectGraphReadPort(executor),
    thoughtsBoards: createMysqlThoughtsBoardRepository(executor, clock, ids),
    boardElements: createMysqlBoardElementRepository(executor, clock, ids),
    fokeras: createMysqlFokeraRepository(executor, clock, ids),
    thoughtBubbles: createMysqlThoughtBubbleRepository(executor, clock, ids),
    kanbanColumns: createMysqlKanbanColumnRepository(executor, clock, ids),
    kanbanTickets: createMysqlKanbanTicketRepository(executor, clock, ids),
    ticketCollaboration: createMysqlTicketCollaborationRepository(executor, clock, ids),
    ticketLinks: createMysqlTicketLinksRepository(executor, ids),
    notifications: createMysqlNotificationRepository(executor, clock, ids),
    workspaceSearch: createMysqlWorkspaceSearchAdapter(executor),
    entityBatch: createMysqlEntityBatchAdapter(executor),
    sync: createMysqlSyncRepository(executor, clock, ids),
    pluginRecords: createMysqlPluginRecordRepository(executor, clock, ids),
  };
}

export async function seedMysqlWorkspace(
  executor: MysqlExecutor,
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
      `INSERT IGNORE INTO \`User\` (\`id\`, \`name\`, \`email\`, \`emailVerified\`, \`createdAt\`, \`updatedAt\`)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [seed.userId, userName, email, now, now],
    );
    await tx.execute(
      `INSERT IGNORE INTO \`Organization\` (\`id\`, \`name\`, \`slug\`, \`createdAt\`)
       VALUES (?, ?, ?, ?)`,
      [seed.workspaceId, orgName, seed.workspaceId, now],
    );
    await tx.execute(
      `INSERT IGNORE INTO \`Member\` (\`id\`, \`organizationId\`, \`userId\`, \`email\`, \`role\`, \`createdAt\`)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [ids.cuid(), seed.workspaceId, seed.userId, email, role, now],
    );
    await tx.execute(
      `INSERT IGNORE INTO \`Project\` (\`id\`, \`name\`, \`authorId\`, \`organizationId\`, \`position\`, \`createdAt\`, \`updatedAt\`)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      [seed.projectId, projectName, seed.userId, seed.workspaceId, now, now],
    );
    if (seed.folderId) {
      await tx.execute(
        `INSERT IGNORE INTO \`Folder\` (\`id\`, \`name\`, \`authorId\`, \`projectId\`, \`createdAt\`, \`updatedAt\`)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [seed.folderId, seed.folderName ?? 'Default Folder', seed.userId, seed.projectId, now, now],
      );
    }
  });
}

export function createMysqlPersistence(
  executor: MysqlExecutor,
  options: MysqlPersistenceOptions = {},
): MysqlPersistence {
  const clock = options.clock ?? defaultClock;
  const ids = options.ids ?? defaultIds;
  const repositories = buildCoreRepositories(executor, clock, ids);
  const unitOfWork: UnitOfWork = {
    run: <T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T> =>
      executor.transaction((tx) => work(buildCoreRepositories(tx, clock, ids))),
  };
  const pluginStorage = new MysqlPluginStorageAdapter(executor, clock);
  const outbox = new MysqlOutboxAdapter(executor, clock, ids);

  return {
    repositories,
    unitOfWork,
    pluginStorage,
    outbox,
    runMigrations: () => runMysqlMigrations(executor, { clock }),
    seedWorkspace: (seed) => seedMysqlWorkspace(executor, seed, clock, ids),
  };
}
