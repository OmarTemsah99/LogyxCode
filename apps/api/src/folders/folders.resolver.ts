import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { FoldersService } from './folders.service.js';
import { Folder } from './entities/folder.entity.js';
import { CreateFolderInput } from './dto/create-folder.input.js';
import { UpdateFolderInput } from './dto/update-folder.input.js';
import { RenameFolderInput } from './dto/rename-folder.input.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { PrismaService } from '../prisma.service.js';

@Resolver(() => Folder)
export class FoldersResolver {
  constructor(
    private readonly foldersService: FoldersService,
    private readonly prisma: PrismaService,
  ) {}

  @UseGuards(AuthGuard)
  @Mutation(() => Folder)
  createFolder(
    @Args('createFolderInput') createFolderInput: CreateFolderInput,
    @Session() session: UserSession,
  ) {
    return this.foldersService.createFolder({
      ...createFolderInput,
      authorId: session.user.id,
    });
  }

  @UseGuards(AuthGuard)
  @Query(() => [Folder], { name: 'myFolders' })
  async findMyFolders(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      throw new Error('Project not found');
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new Error('Unauthorized access to project folders');
    }

    return this.foldersService.folders({
      where: {
        projectId: projectId,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @UseGuards(AuthGuard)
  @Query(() => Folder, { name: 'folder' })
  findOne(@Args('id', { type: () => String }) id: string) {
    return this.foldersService.folder({ id });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Folder)
  async updateFolder(
    @Args('updateFolderInput') updateFolderInput: UpdateFolderInput,
    @Session() session: UserSession,
  ) {
    // Verify ownership
    const folder = await this.foldersService.folder({
      id: updateFolderInput.id,
    });

    if (!folder) {
      throw new Error('Folder not found');
    }

    if (folder.authorId !== session.user.id) {
      throw new Error('Unauthorized: You can only update your own folders');
    }

    return this.foldersService.updateFolder({
      where: { id: updateFolderInput.id },
      data: updateFolderInput,
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Folder)
  async renameFolder(
    @Args('renameFolderInput') renameFolderInput: RenameFolderInput,
    @Session() session: UserSession,
  ) {
    const folder = await this.foldersService.folder({
      id: renameFolderInput.id,
    });

    if (!folder) throw new Error('Folder not found');
    if (folder.authorId !== session.user.id) throw new Error('Unauthorized');

    return this.foldersService.updateFolder({
      where: { id: renameFolderInput.id },
      data: { name: renameFolderInput.name },
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Folder)
  async removeFolder(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    // Verify ownership
    const folder = await this.foldersService.folder({ id });

    if (!folder) {
      throw new Error('Folder not found');
    }

    if (folder.authorId !== session.user.id) {
      throw new Error('Unauthorized: You can only delete your own folders');
    }

    return this.foldersService.deleteFolder({ id });
  }

  @UseGuards(AuthGuard)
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

    if (!folder) throw new Error('Folder not found');

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: folder.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member || (member.role !== 'admin' && member.role !== 'owner')) {
      throw new Error('Unauthorized: Only admins can restore folders');
    }

    return this.foldersService.restoreFolder({ id });
  }

  @UseGuards(AuthGuard, WorkspaceGuard)
  @Query(() => [Folder], { name: 'deletedFolders' })
  async deletedFolders(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.foldersService.deletedFolders(workspaceId);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Int)
  async purgeExpiredFolders() {
    return this.foldersService.purgeExpiredFolders();
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Folder)
  async moveFolder(
    @Args('id', { type: () => String }) id: string,
    @Args('parentId', { type: () => String, nullable: true })
    parentId: string | null,
    @Session() session: UserSession,
  ) {
    const folder = await this.foldersService.folder({ id });
    if (!folder) throw new Error('Folder not found');
    if (folder.authorId !== session.user.id) throw new Error('Unauthorized');

    // Prevent moving a folder into itself or its own descendant
    if (parentId) {
      const isDescendant = await this.foldersService.isFolderDescendant(
        id,
        parentId,
      );
      if (isDescendant || parentId === id)
        throw new Error('Cannot move folder into itself');
    }

    return this.foldersService.updateFolder({
      where: { id },
      data: { parentId: parentId ?? null },
    });
  }
}
