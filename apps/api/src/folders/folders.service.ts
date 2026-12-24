import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ActorContext, FolderEntity, LogyxKernel } from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type FolderRecord = FolderEntity;

const SYSTEM_ACTOR: ActorContext = {
  userId: 'system',
  name: 'System',
  email: null,
  emailVerified: true,
  activeOrganizationId: null,
  mode: 'cloud',
  readOnly: false,
};

export interface ListFoldersParams {
  skip?: number;
  take?: number;
  cursor?: { id?: string };
  where?: { projectId?: string; [key: string]: unknown };
  orderBy?: unknown;
  includeDeleted?: boolean;
}

export interface CreateFolderData {
  name: string;
  projectId: string;
  authorId?: string;
  parentId?: string | null;
}

export interface UpdateFolderData {
  name?: string;
  parentId?: string | null;
}

function createUserActor(userId: string): ActorContext {
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

async function runCommand<T>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<T> {
  try {
    return await kernel.executeCommand<T>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

async function runQuery<T>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<T> {
  try {
    return await kernel.executeQuery<T>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

/**
 * FoldersService is a thin NestJS facade over `@logyx/core`'s `core.folders`
 * plugin commands and queries.
 */
@Injectable()
export class FoldersService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async folder(
    folderWhereUniqueInput: { id?: string; [key: string]: unknown },
    includeDeleted: boolean = false,
    actor: ActorContext | null = null,
  ): Promise<FolderEntity | null> {
    if (!folderWhereUniqueInput.id) {
      throw new BadRequestException('Folder id is required');
    }
    return runQuery<FolderEntity>(
      this.kernel,
      'folders.getById',
      { id: folderWhereUniqueInput.id, includeDeleted },
      actor,
    );
  }

  async folders(
    params: ListFoldersParams,
    actor?: ActorContext | null,
  ): Promise<FolderEntity[]> {
    const { skip, take, where, includeDeleted = false } = params;
    const projectId = where?.projectId;

    if (projectId && actor !== undefined) {
      return runQuery<FolderEntity[]>(
        this.kernel,
        'folders.listByProject',
        { projectId, skip, take, includeDeleted },
        actor,
      );
    }

    const resolvedActor = actor === undefined ? SYSTEM_ACTOR : actor;
    return runQuery<FolderEntity[]>(
      this.kernel,
      'folders.list',
      { projectId, skip, take, includeDeleted },
      resolvedActor,
    );
  }

  async createFolder(
    data: CreateFolderData,
    actor?: ActorContext | null,
  ): Promise<FolderEntity> {
    const resolvedActor =
      actor === undefined && data.authorId
        ? createUserActor(data.authorId)
        : (actor ?? null);

    return runCommand<FolderEntity>(
      this.kernel,
      'folders.create',
      {
        name: data.name,
        projectId: data.projectId,
        parentId: data.parentId,
      },
      resolvedActor,
    );
  }

  async updateFolder(
    params: { where: { id: string }; data: UpdateFolderData },
    actor: ActorContext | null = null,
  ): Promise<FolderEntity> {
    const patch: { id: string; name?: string; parentId?: string | null } = {
      id: params.where.id,
    };
    if (params.data.name !== undefined) {
      patch.name = params.data.name;
    }
    if (params.data.parentId !== undefined) {
      patch.parentId = params.data.parentId;
    }
    return runCommand<FolderEntity>(
      this.kernel,
      'folders.update',
      patch,
      actor,
    );
  }

  async renameFolder(
    params: { id: string; name: string },
    actor: ActorContext | null = null,
  ): Promise<FolderEntity> {
    return runCommand<FolderEntity>(
      this.kernel,
      'folders.rename',
      { id: params.id, name: params.name },
      actor,
    );
  }

  async moveFolder(
    params: { id: string; parentId: string | null },
    actor: ActorContext | null = null,
  ): Promise<FolderEntity> {
    return runCommand<FolderEntity>(
      this.kernel,
      'folders.move',
      { id: params.id, parentId: params.parentId },
      actor,
    );
  }

  async deleteFolder(
    where: { id: string },
    actor: ActorContext | null = null,
  ): Promise<FolderEntity> {
    return runCommand<FolderEntity>(
      this.kernel,
      'folders.delete',
      { id: where.id },
      actor,
    );
  }

  async restoreFolder(
    where: { id: string },
    actor: ActorContext | null = null,
  ): Promise<FolderEntity> {
    return runCommand<FolderEntity>(
      this.kernel,
      'folders.restore',
      { id: where.id },
      actor,
    );
  }

  async deletedFolders(
    organizationId: string,
    actor: ActorContext | null = null,
  ): Promise<FolderEntity[]> {
    return runQuery<FolderEntity[]>(
      this.kernel,
      'folders.listDeleted',
      { workspaceId: organizationId },
      actor,
    );
  }

  async purgeExpiredFolders(
    actor: ActorContext | null = SYSTEM_ACTOR,
  ): Promise<number> {
    return runCommand<number>(
      this.kernel,
      'folders.purgeExpired',
      {},
      actor,
    );
  }

  async isFolderDescendant(
    ancestorId: string,
    potentialDescendantId: string,
    actor: ActorContext | null = SYSTEM_ACTOR,
  ): Promise<boolean> {
    return runQuery<boolean>(
      this.kernel,
      'folders.isDescendant',
      { ancestorId, potentialDescendantId },
      actor,
    );
  }
}
