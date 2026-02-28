import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ProjectsService } from './projects.service.js';
import { Project } from './entities/project.entity.js';
import { CreateProjectInput } from './dto/create-project.input.js';
import { UpdateProjectInput } from './dto/update-project.input.js';
import { RenameProjectInput } from './dto/rename-project.input.js';

@Resolver(() => Project)
export class ProjectsResolver {
  constructor(private readonly projectsService: ProjectsService) {}

  @UseGuards(AuthGuard)
  @Mutation(() => Project)
  createProject(
    @Args('createProjectInput') createProjectInput: CreateProjectInput,
    @Session() session: UserSession,
  ) {
    return this.projectsService.createProject({
      ...createProjectInput,
      authorId: session.user.id,
    });
  }

  @UseGuards(AuthGuard)
  @Query(() => [Project], { name: 'myProjects' })
  findMyProjects(@Session() session: UserSession) {
    return this.projectsService.projects({
      where: { authorId: session.user.id },
      orderBy: { createdAt: 'desc' },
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
    // Verify ownership
    const project = await this.projectsService.project({
      id: updateProjectInput.id,
    });

    if (!project) {
      throw new Error('Project not found');
    }

    if (project.authorId !== session.user.id) {
      throw new Error('Unauthorized: You can only update your own projects');
    }

    return this.projectsService.updateProject({
      where: { id: updateProjectInput.id },
      data: updateProjectInput,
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
    // Verify ownership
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
    // TODO: In production, check for admin role here
    const project = await this.projectsService.project({ id }, true);
    if (!project) throw new Error('Project not found');
    if (project.authorId !== session.user.id) throw new Error('Unauthorized');
    return this.projectsService.restoreProject({ id });
  }

  @UseGuards(AuthGuard)
  @Query(() => [Project], { name: 'deletedProjects' })
  async deletedProjects() {
    // Admin-only in production
    return this.projectsService.deletedProjects();
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Int)
  async purgeExpiredProjects() {
    return this.projectsService.purgeExpiredProjects();
  }
}
