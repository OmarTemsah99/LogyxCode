import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Session } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import {
  canAuthorOrAdminAct,
  hasMinimumRole,
} from '../organizations/workspace-roles.js';
import { Prisma8Service } from '../prisma8.service.js';
import { CreateFolderInput } from './dto/create-folder.input.js';
import { RenameFolderInput } from './dto/rename-folder.input.js';
import { UpdateFolderInput } from './dto/update-folder.input.js';
import { Folder } from './entities/folder.entity.js';
import { FoldersService } from './folders.service.js';

@Resolver(() => Folder)
export class FoldersResolver {
  constructor(
    private readonly foldersService: FoldersService,
    private readonly prisma: Prisma8Service,
  ) {}

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async createFolder(
    @Args('createFolderInput') createFolderInput: CreateFolderInput,
    @Session() session: UserSession,
  ) {
    const project: any = await this.prisma.orm.public.Project.where({
      id: createFolderInput.projectId,
    }).first();

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member.where({
      organizationId: project.organizationId,
      userId: session.user.id,
    }).first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (!hasMinimumRole(member.role, 'member')) {
      throw new GraphQLError(
        'Forbidden: Viewers cannot create folders in this workspace',
        { extensions: { code: 'FORBIDDEN' } },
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
    const project: any = await this.prisma.orm.public.Project.where({
      id: projectId,
    }).first();

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member.where({
      organizationId: project.organizationId,
      userId: session.user.id,
    }).first();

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
    const folder: any = await (this.prisma.orm.public.Folder as any).where({
      id,
      deletedAt: null,
    })
      .include('project')
      .first();

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member.where({
      organizationId: folder.project.organizationId,
      userId: session.user.id,
    }).first();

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
    const folder: any = await (this.prisma.orm.public.Folder as any)
      .where({ id: updateFolderInput.id, deletedAt: null })
      .include('project')
      .first();

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(folder.project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (!hasMinimumRole(member.role, 'member')) {
      throw new GraphQLError(
        'Forbidden: Viewers cannot update folders in this workspace',
        { extensions: { code: 'FORBIDDEN' } },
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
    const folder: any = await (this.prisma.orm.public.Folder as any)
      .where({ id: renameFolderInput.id, deletedAt: null })
      .include('project')
      .first();

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(folder.project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    if (!hasMinimumRole(member.role, 'member')) {
      throw new GraphQLError(
        'Forbidden: Viewers cannot rename folders in this workspace',
        { extensions: { code: 'FORBIDDEN' } },
      );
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
    const folder: any = await (this.prisma.orm.public.Folder as any)
      .where({ id, deletedAt: null })
      .include('project')
      .first();

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(folder.project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (
      !canAuthorOrAdminAct(
        member.role,
        session.user.id,
        String(folder.authorId ?? ''),
      )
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
    const folder: any = await (this.prisma.orm.public.Folder as any)
      .where({ id })
      .include('project')
      .first();

    if (!folder)
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(folder.project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member || !hasMinimumRole(member.role, 'admin')) {
      throw new GraphQLError(
        'Unauthorized: Only workspace owners and admins can restore folders',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    return this.foldersService.restoreFolder({ id });
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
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
    const folder: any = await (this.prisma.orm.public.Folder as any)
      .where({ id, deletedAt: null })
      .include('project')
      .first();

    if (!folder) {
      throw new GraphQLError('Folder not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member
      .where((m: any) => m.organizationId.eq(folder.project.organizationId))
      .where((m: any) => m.userId.eq(session.user.id))
      .first();

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }

    if (!hasMinimumRole(member.role, 'member')) {
      throw new GraphQLError(
        'Forbidden: Viewers cannot move folders in this workspace',
        { extensions: { code: 'FORBIDDEN' } },
      );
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
