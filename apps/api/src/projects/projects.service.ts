import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ActorContext, LogyxKernel, ProjectEntity } from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type ProjectRecord = ProjectEntity;

const SYSTEM_ACTOR: ActorContext = {
  userId: 'system',
  name: 'System',
  email: null,
  emailVerified: true,
  activeOrganizationId: null,
  mode: 'cloud',
  readOnly: false,
};

export interface ListProjectsParams {
  skip?: number;
  take?: number;
  cursor?: { id?: string };
  where?: { organizationId?: string; [key: string]: unknown };
  orderBy?: unknown;
  includeDeleted?: boolean;
  userId?: string;
}

export interface CreateProjectData {
  name: string;
  authorId?: string;
  organizationId: string;
  position?: number;
}

export interface UpdateProjectData {
  name?: string;
  position?: number;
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
 * ProjectsService is a thin NestJS facade over `@logyx/core`'s `core.projects`
 * plugin commands and queries.
 */
@Injectable()
export class ProjectsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async project(
    projectWhereUniqueInput: { id?: string; [key: string]: unknown },
    includeDeleted: boolean = false,
    actor: ActorContext | null = null,
  ): Promise<ProjectEntity | null> {
    if (!projectWhereUniqueInput.id) {
      throw new BadRequestException('Project id is required');
    }
    return runQuery<ProjectEntity>(
      this.kernel,
      'projects.getById',
      { id: projectWhereUniqueInput.id, includeDeleted },
      actor,
    );
  }

  async projects(
    params: ListProjectsParams,
    actor?: ActorContext | null,
  ): Promise<ProjectEntity[]> {
    const { skip, take, where, includeDeleted = false } = params;
    const organizationId = where?.organizationId;

    if (organizationId && !includeDeleted && actor !== undefined) {
      return runQuery<ProjectEntity[]>(
        this.kernel,
        'projects.listMine',
        { workspaceId: organizationId, skip, take },
        actor,
      );
    }

    const resolvedActor = actor === undefined ? SYSTEM_ACTOR : actor;
    return runQuery<ProjectEntity[]>(
      this.kernel,
      'projects.list',
      { organizationId, skip, take, includeDeleted },
      resolvedActor,
    );
  }

  async createProject(
    data: CreateProjectData,
    actor?: ActorContext | null,
  ): Promise<ProjectEntity> {
    const resolvedActor =
      actor === undefined && data.authorId
        ? createUserActor(data.authorId)
        : (actor ?? null);

    return runCommand<ProjectEntity>(
      this.kernel,
      'projects.create',
      {
        workspaceId: data.organizationId,
        name: data.name,
        position: data.position,
      },
      resolvedActor,
    );
  }

  async updateProject(
    params: { where: { id: string }; data: UpdateProjectData },
    actor: ActorContext | null = null,
  ): Promise<ProjectEntity> {
    const patch: { id: string; name?: string; position?: number } = {
      id: params.where.id,
    };
    if (params.data.name !== undefined) {
      patch.name = params.data.name;
    }
    if (params.data.position !== undefined) {
      patch.position = params.data.position;
    }
    return runCommand<ProjectEntity>(
      this.kernel,
      'projects.update',
      patch,
      actor,
    );
  }

  async renameProject(
    params: { id: string; name: string },
    actor: ActorContext | null = null,
  ): Promise<ProjectEntity> {
    return runCommand<ProjectEntity>(
      this.kernel,
      'projects.rename',
      { id: params.id, name: params.name },
      actor,
    );
  }

  async deleteProject(
    where: { id: string },
    actor: ActorContext | null = null,
  ): Promise<ProjectEntity> {
    return runCommand<ProjectEntity>(
      this.kernel,
      'projects.delete',
      { id: where.id },
      actor,
    );
  }

  async restoreProject(
    where: { id: string },
    actor: ActorContext | null = null,
  ): Promise<ProjectEntity> {
    return runCommand<ProjectEntity>(
      this.kernel,
      'projects.restore',
      { id: where.id },
      actor,
    );
  }

  async deletedProjects(
    organizationId: string,
    actor: ActorContext | null = null,
  ): Promise<ProjectEntity[]> {
    return runQuery<ProjectEntity[]>(
      this.kernel,
      'projects.listDeleted',
      { workspaceId: organizationId },
      actor,
    );
  }

  async purgeExpiredProjects(
    actor: ActorContext | null = SYSTEM_ACTOR,
  ): Promise<number> {
    return runCommand<number>(
      this.kernel,
      'projects.purgeExpired',
      {},
      actor,
    );
  }

  async countDocuments(
    projectId: string,
    actor: ActorContext | null = SYSTEM_ACTOR,
  ): Promise<number> {
    return runQuery<number>(
      this.kernel,
      'projects.countDocuments',
      { projectId },
      actor,
    );
  }
}
