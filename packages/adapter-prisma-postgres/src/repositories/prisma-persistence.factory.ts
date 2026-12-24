import type { CoreRepositories, UnitOfWork } from '@logyx/core/ports';
import type { Prisma8ClientLike } from '../types/prisma8-client.js';
import { createPrismaBookmarkRepository } from './prisma-bookmark.repository.js';
import {
  createPrismaDocumentRepository,
  createPrismaProjectGraphReadAdapter,
  type DecryptBoardElementDataFn,
} from './prisma-document.repository.js';
import { createPrismaUploadRepository } from './prisma-upload.repository.js';
import {
  createPrismaFolderReadAdapter,
  createPrismaMembershipReadAdapter,
  createPrismaProjectReadAdapter,
  createPrismaUserProfileAdapter,
} from './prisma-workspace-read.adapter.js';

export interface PrismaPostgresPersistenceOptions {
  readonly decryptBoardElementData?: DecryptBoardElementDataFn;
}

export interface PrismaPostgresPersistence {
  readonly repositories: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
}

export function createPrismaRepositories(
  client: Prisma8ClientLike,
  options?: PrismaPostgresPersistenceOptions,
): CoreRepositories {
  return {
    uploads: createPrismaUploadRepository(client),
    bookmarks: createPrismaBookmarkRepository(client),
    documents: createPrismaDocumentRepository(client),
    projects: createPrismaProjectReadAdapter(client),
    folders: createPrismaFolderReadAdapter(client),
    memberships: createPrismaMembershipReadAdapter(client),
    users: createPrismaUserProfileAdapter(client),
    projectGraph: createPrismaProjectGraphReadAdapter(client, {
      decryptBoardElementData: options?.decryptBoardElementData,
    }),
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
  return {
    repositories: createPrismaRepositories(client, options),
    unitOfWork: createPrismaUnitOfWork(client, options),
  };
}
