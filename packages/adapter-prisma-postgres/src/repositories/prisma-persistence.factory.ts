import {
  createRepositoryPluginStorage,
  type CoreRepositories,
  type PluginStoragePort,
  type UnitOfWork,
} from '@logyx/core/ports';
import type { Prisma8ClientLike } from '../types/prisma8-client.js';
import { createPrismaApiKeyRepository } from './prisma-api-key.repository.js';
import { createPrismaBoardElementRepository } from './prisma-board-element.repository.js';
import { createPrismaBookmarkRepository } from './prisma-bookmark.repository.js';
import {
  createPrismaDocumentRepository,
  createPrismaProjectGraphReadAdapter,
  type DecryptBoardElementDataFn,
} from './prisma-document.repository.js';
import { createPrismaEntityBatchAdapter } from './prisma-entity-batch.adapter.js';
import { createPrismaFokeraRepository } from './prisma-fokera.repository.js';
import { createPrismaFolderRepository } from './prisma-folder.repository.js';
import { createPrismaKanbanColumnRepository } from './prisma-kanban-column.repository.js';
import { createPrismaKanbanTicketRepository } from './prisma-kanban-ticket.repository.js';
import { createPrismaNotificationRepository } from './prisma-notification.repository.js';
import {
  createPrismaMembershipRepository,
  createPrismaOrganizationRepository,
} from './prisma-organization.repository.js';
import { createPrismaPluginRecordRepository } from './prisma-plugin-record.repository.js';
import { createPrismaProjectRepository } from './prisma-project.repository.js';
import { createPrismaSyncRepository } from './prisma-sync.repository.js';
import { createPrismaThoughtBubbleRepository } from './prisma-thought-bubble.repository.js';
import { createPrismaThoughtsBoardRepository } from './prisma-thoughts-board.repository.js';
import { createPrismaTicketCollaborationRepository } from './prisma-ticket-collaboration.repository.js';
import { createPrismaTicketLinksRepository } from './prisma-ticket-links.repository.js';
import { createPrismaUploadRepository } from './prisma-upload.repository.js';
import { createPrismaUserRepository } from './prisma-user.repository.js';
import { createPrismaWorkspaceSearchAdapter } from './prisma-workspace-search.adapter.js';

export interface PrismaPostgresPersistenceOptions {
  readonly decryptBoardElementData?: DecryptBoardElementDataFn;
}

export interface PrismaPostgresPersistence {
  readonly repositories: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  readonly pluginStorage: PluginStoragePort;
}

export function createPrismaRepositories(
  client: Prisma8ClientLike,
  options?: PrismaPostgresPersistenceOptions,
): CoreRepositories {
  return {
    uploads: createPrismaUploadRepository(client),
    bookmarks: createPrismaBookmarkRepository(client),
    documents: createPrismaDocumentRepository(client),
    projects: createPrismaProjectRepository(client),
    folders: createPrismaFolderRepository(client),
    memberships: createPrismaMembershipRepository(client),
    organizations: createPrismaOrganizationRepository(client),
    users: createPrismaUserRepository(client),
    apiKeys: createPrismaApiKeyRepository(client),
    thoughtsBoards: createPrismaThoughtsBoardRepository(client),
    boardElements: createPrismaBoardElementRepository(client),
    fokeras: createPrismaFokeraRepository(client),
    thoughtBubbles: createPrismaThoughtBubbleRepository(client),
    kanbanColumns: createPrismaKanbanColumnRepository(client),
    kanbanTickets: createPrismaKanbanTicketRepository(client),
    ticketCollaboration: createPrismaTicketCollaborationRepository(client),
    ticketLinks: createPrismaTicketLinksRepository(client),
    projectGraph: createPrismaProjectGraphReadAdapter(client, {
      decryptBoardElementData: options?.decryptBoardElementData,
    }),
    notifications: createPrismaNotificationRepository(client),
    workspaceSearch: createPrismaWorkspaceSearchAdapter(client),
    entityBatch: createPrismaEntityBatchAdapter(client),
    sync: createPrismaSyncRepository(client),
    pluginRecords: createPrismaPluginRecordRepository(client),
  };
}

export function createPrismaUnitOfWork(
  client: Prisma8ClientLike,
  options?: PrismaPostgresPersistenceOptions,
): UnitOfWork {
  return {
    run<T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T> {
      return client.transaction((tx) =>
        work(createPrismaRepositories(tx, options)),
      );
    },
  };
}

export function createPrismaPostgresPersistence(
  client: Prisma8ClientLike,
  options?: PrismaPostgresPersistenceOptions,
): PrismaPostgresPersistence {
  const repositories = createPrismaRepositories(client, options);
  return {
    repositories,
    unitOfWork: createPrismaUnitOfWork(client, options),
    pluginStorage: createRepositoryPluginStorage(repositories.pluginRecords),
  };
}
