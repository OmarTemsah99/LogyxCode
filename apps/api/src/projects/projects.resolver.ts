import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  Resolver,
  Query,
  Mutation,
  Args,
  Int,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ProjectsService } from './projects.service.js';
import { Project } from './entities/project.entity.js';
import { CreateProjectInput } from './dto/create-project.input.js';
import { UpdateProjectInput } from './dto/update-project.input.js';
import { RenameProjectInput } from './dto/rename-project.input.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { WorkspaceOwnerGuard } from '../organizations/workspace-owner.guard.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { Prisma8Service } from '../prisma8.service.js';

/**
 * ProjectsResolver provides the GraphQL interface for project operations.
 * It enforces access control via AuthGuard and WorkspaceGuard.
 */
@Resolver(() => Project)
export class ProjectsResolver {
  private documentCountLoader: ReturnType<
    DataloaderService['createDocumentCountByProjectIdLoader']
  >;

  constructor(
    private readonly projectsService: ProjectsService,
    private readonly dataloaderService: DataloaderService,
    private readonly prisma: Prisma8Service,
  ) {
    this.documentCountLoader =
      this.dataloaderService.createDocumentCountByProjectIdLoader();
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Mutation(() => Project)
  async createProject(
    @Args('createProjectInput') createProjectInput: CreateProjectInput,
    @Session() session: UserSession,
  ) {
    const projectCount = await this.prisma.orm.public.Project
      .where((p: any) => p.organizationId.eq(createProjectInput.workspaceId))
      .where((p: any) => p.deletedAt.isNull())
      .aggregate((a: any) => ({ count: a.count() }))
      .then((r: any) => r?.count ?? 0);

    if (projectCount >= 5) {
      throw new GraphQLError(
        'Workspace limit reached. A workspace can only have up to 5 active projects.',
        { extensions: { code: 'FORBIDDEN' } },
      );
    }

    return this.projectsService.createProject({
      name: createProjectInput.name,
      authorId: session.user.id,
      organizationId: createProjectInput.workspaceId,
    });
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Project], { name: 'myProjects' })
  findMyProjects(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
  ) {
    return this.projectsService.projects({
      where: { organizationId: workspaceId },
      userId: session.user.id,
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Project, { name: 'project' })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({ id });
    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return project;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async updateProject(
    @Args('updateProjectInput') updateProjectInput: UpdateProjectInput,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({
      id: updateProjectInput.id,
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      project.authorId !== session.user.id
    ) {
      throw new GraphQLError(
        'Unauthorized: You can only update your own projects',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return this.projectsService.updateProject({
      where: { id: updateProjectInput.id },
      data: { name: updateProjectInput.name },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async renameProject(
    @Args('renameProjectInput') renameProjectInput: RenameProjectInput,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({
      id: renameProjectInput.id,
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      project.authorId !== session.user.id
    ) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    return this.projectsService.updateProject({
      where: { id: renameProjectInput.id },
      data: { name: renameProjectInput.name },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async removeProject(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({ id });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      project.authorId !== session.user.id
    ) {
      throw new GraphQLError(
        'Unauthorized: You can only delete your own projects',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return this.projectsService.deleteProject({ id });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async restoreProject(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const project: any = await this.prisma.orm.public.Project.first({ id });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member || member.role !== 'owner') {
      throw new GraphQLError(
        'Unauthorized: Only workspace owners can restore projects',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    return this.projectsService.restoreProject({ id });
  }

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
  @Query(() => [Project], { name: 'deletedProjects' })
  async deletedProjects(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.projectsService.deletedProjects(workspaceId);
  }

  @ResolveField(() => Int)
  async documentCount(@Parent() project: Project) {
    // PERF: Replaced `this.projectsService.countDocuments` with DataLoader to avoid N+1 query problem.
    // Reduces DB queries from O(N) to O(1) when fetching project list.
    return this.documentCountLoader.load(project.id);
  }
}
