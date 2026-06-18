import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Session } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { WorkspaceOwnerGuard } from '../organizations/workspace-owner.guard.js';
import { PrismaService } from '../prisma.service.js';
import { CreateFolderInput } from './dto/create-folder.input.js';
import { RenameFolderInput } from './dto/rename-folder.input.js';
import { UpdateFolderInput } from './dto/update-folder.input.js';
import { Folder } from './entities/folder.entity.js';
import { FoldersService } from './folders.service.js';

@Resolver(() => Folder)
export class FoldersResolver {
  constructor(
    private readonly foldersService: FoldersService,
    private readonly prisma: PrismaService,
  ) {}

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async createFolder(
    @Args('createFolderInput') createFolderInput: CreateFolderInput,
    @Session() session: UserSession,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: createFolderInput.projectId },
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return this.foldersService.createFolder({
      ...createFolderInput,
      authorId: session.user.id,
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Folder], { name: 'myFolders' })
  async findMyFolders(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized access to project folders', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    return this.foldersService.folders({
      where: {
        projectId: projectId,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Folder, { name: 'folder' })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const folder = await this.prisma.folder.findFirst({
      where: { id, deletedAt: null },
      include: { project: { select: { organizationId: true } } },
    });

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return folder;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async updateFolder(
    @Args('updateFolderInput') updateFolderInput: UpdateFolderInput,
    @Session() session: UserSession,
  ) {
    const folder = await this.prisma.folder.findFirst({
      where: { id: updateFolderInput.id, deletedAt: null },
      include: { project: { select: { organizationId: true } } },
    });

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      folder.authorId !== session.user.id
    ) {
      throw new GraphQLError(
        'Unauthorized: You can only update your own folders',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return this.foldersService.updateFolder({
      where: { id: updateFolderInput.id },
      data: updateFolderInput,
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async renameFolder(
    @Args('renameFolderInput') renameFolderInput: RenameFolderInput,
    @Session() session: UserSession,
  ) {
    const folder = await this.prisma.folder.findFirst({
      where: { id: renameFolderInput.id, deletedAt: null },
      include: { project: { select: { organizationId: true } } },
    });

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      folder.authorId !== session.user.id
    ) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    return this.foldersService.updateFolder({
      where: { id: renameFolderInput.id },
      data: { name: renameFolderInput.name },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async removeFolder(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const folder = await this.prisma.folder.findFirst({
      where: { id, deletedAt: null },
      include: { project: { select: { organizationId: true } } },
    });

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      folder.authorId !== session.user.id
    ) {
      throw new GraphQLError(
        'Unauthorized: You can only delete your own folders',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return this.foldersService.deleteFolder({ id });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async restoreFolder(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const folder = await this.prisma.folder.findUnique({
      where: { id },
      // PERF: Replace `include: { project: true }` with `select` to avoid fetching all project fields
      include: {
        project: { select: { organizationId: true } },
      },
    });

    if (!folder)
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member || member.role !== 'owner') {
      throw new GraphQLError(
        'Unauthorized: Only workspace owners can restore folders',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    return this.foldersService.restoreFolder({ id });
  }

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
  @Query(() => [Folder], { name: 'deletedFolders' })
  async deletedFolders(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.foldersService.deletedFolders(workspaceId);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async moveFolder(
    @Args('id', { type: () => String }) id: string,
    @Args('parentId', { type: () => String, nullable: true })
    parentId: string | null,
    @Session() session: UserSession,
  ) {
    const folder = await this.prisma.folder.findFirst({
      where: { id, deletedAt: null },
      include: { project: { select: { organizationId: true } } },
    });

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    if (
      member.role !== 'admin' &&
      member.role !== 'owner' &&
      folder.authorId !== session.user.id
    ) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    // Prevent moving a folder into itself or its own descendant
    if (parentId) {
      const isDescendant = await this.foldersService.isFolderDescendant(
        id,
        parentId,
      );
      if (isDescendant || parentId === id)
        throw new GraphQLError('Cannot move folder into itself', {
          extensions: { code: 'BAD_REQUEST' },
        });
    }

    return this.foldersService.updateFolder({
      where: { id },
      data: { parentId: parentId ?? null },
    });
  }
}
