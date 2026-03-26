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
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ProjectsService } from './projects.service.js';
import { Project } from './entities/project.entity.js';
import { CreateProjectInput } from './dto/create-project.input.js';
import { UpdateProjectInput } from './dto/update-project.input.js';
import { RenameProjectInput } from './dto/rename-project.input.js';
import { ReorderProjectsInput } from './dto/reorder-projects.input.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';

/**
 * ProjectsResolver provides the GraphQL interface for project operations.
 * It enforces access control via AuthGuard and WorkspaceGuard.
 */
@Resolver(() => Project)
export class ProjectsResolver {
  constructor(private readonly projectsService: ProjectsService) {}

  @UseGuards(AuthGuard, WorkspaceGuard)
  @Mutation(() => Project)
  createProject(
    @Args('createProjectInput') createProjectInput: CreateProjectInput,
    @Session() session: UserSession,
  ) {
    return this.projectsService.createProject({
      name: createProjectInput.name,
      authorId: session.user.id,
      organizationId: createProjectInput.workspaceId,
    });
  }

  @UseGuards(AuthGuard, WorkspaceGuard)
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

  @UseGuards(AuthGuard)
  @Query(() => Project, { name: 'project' })
  findOne(@Args('id', { type: () => String }) id: string) {
    return this.projectsService.project({ id });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Project)
  async updateProject(
    @Args('updateProjectInput') updateProjectInput: UpdateProjectInput,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({
      id: updateProjectInput.id,
    });

    if (!project) {
      throw new Error('Project not found');
    }

    // Owner/Admin: full access. Member: only own projects.
    if (project.authorId !== session.user.id) {
      // TODO: check req.workspaceMember.role for admin/owner bypass
      throw new Error('Unauthorized: You can only update your own projects');
    }

    return this.projectsService.updateProject({
      where: { id: updateProjectInput.id },
      data: { name: updateProjectInput.name },
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Project)
  async renameProject(
    @Args('renameProjectInput') renameProjectInput: RenameProjectInput,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({
      id: renameProjectInput.id,
    });

    if (!project) throw new Error('Project not found');
    if (project.authorId !== session.user.id) throw new Error('Unauthorized');

    return this.projectsService.updateProject({
      where: { id: renameProjectInput.id },
      data: { name: renameProjectInput.name },
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Project)
  async removeProject(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({ id });

    if (!project) {
      throw new Error('Project not found');
    }

    if (project.authorId !== session.user.id) {
      throw new Error('Unauthorized: You can only delete your own projects');
    }

    return this.projectsService.deleteProject({ id });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Project)
  async restoreProject(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const project = await this.projectsService.project({ id }, true);
    if (!project) throw new Error('Project not found');
    if (project.authorId !== session.user.id) throw new Error('Unauthorized');
    return this.projectsService.restoreProject({ id });
  }

  @UseGuards(AuthGuard)
  @Query(() => [Project], { name: 'deletedProjects' })
  async deletedProjects(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.projectsService.deletedProjects(workspaceId);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async reorderProjects(
    @Args('reorderProjectsInput') reorderProjectsInput: ReorderProjectsInput,
    @Session() session: UserSession,
  ) {
    // We need the workspaceId/organizationId for the UserProjectOrder
    // Usually it's in the input or we can derive it from one of the projects
    // For now, let's assume the first project gives us the workspaceId if not provided
    if (reorderProjectsInput.projects.length === 0) return true;

    const firstProject = await this.projectsService.project({
      id: reorderProjectsInput.projects[0].id,
    });
    if (!firstProject) return false;

    return this.projectsService.reorderProjects(
      reorderProjectsInput.projects,
      session.user.id,
      firstProject.organizationId,
    );
  }

  @ResolveField(() => Int)
  async documentCount(@Parent() project: Project) {
    return this.projectsService.countDocuments(project.id);
  }
}
