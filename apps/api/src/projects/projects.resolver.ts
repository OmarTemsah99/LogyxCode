import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ProjectEntity } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { CreateProjectInput } from './dto/create-project.input.js';
import { RenameProjectInput } from './dto/rename-project.input.js';
import { UpdateProjectInput } from './dto/update-project.input.js';
import { Project } from './entities/project.entity.js';
import { ProjectsService } from './projects.service.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

/**
 * ProjectsResolver provides the GraphQL interface for project operations.
 * Access control, workspace quotas, and lifecycle checks run inside
 * `@logyx/core`'s `core.projects` plugin via `ProjectsService`.
 */
@Resolver(() => Project)
export class ProjectsResolver {
  private documentCountLoader: ReturnType<
    DataloaderService['createDocumentCountByProjectIdLoader']
  >;

  constructor(
    private readonly projectsService: ProjectsService,
    private readonly dataloaderService: DataloaderService,
  ) {
    this.documentCountLoader =
      this.dataloaderService.createDocumentCountByProjectIdLoader();
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
  @Mutation(() => Project)
  async createProject(
    @Args('createProjectInput') createProjectInput: CreateProjectInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.createProject(
      {
        name: createProjectInput.name,
        authorId: session.user.id,
        organizationId: createProjectInput.workspaceId,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Project], { name: 'myProjects' })
  findMyProjects(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.projects(
      {
        where: { organizationId: workspaceId },
        userId: session.user.id,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Project, { name: 'project' })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity | null> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.project({ id }, false, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async updateProject(
    @Args('updateProjectInput') updateProjectInput: UpdateProjectInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.updateProject(
      {
        where: { id: updateProjectInput.id },
        data: { name: updateProjectInput.name },
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async renameProject(
    @Args('renameProjectInput') renameProjectInput: RenameProjectInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.renameProject(
      {
        id: renameProjectInput.id,
        name: renameProjectInput.name,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async removeProject(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.deleteProject({ id }, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Project)
  async restoreProject(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.restoreProject({ id }, actor);
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
  @Query(() => [Project], { name: 'deletedProjects' })
  async deletedProjects(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ProjectEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.projectsService.deletedProjects(workspaceId, actor);
  }

  @ResolveField(() => Int)
  async documentCount(@Parent() project: Project): Promise<number> {
    // PERF: Replaced `this.projectsService.countDocuments` with DataLoader to avoid N+1 query problem.
    // Reduces DB queries from O(N) to O(1) when fetching project list.
    return this.documentCountLoader.load(project.id);
  }
}
