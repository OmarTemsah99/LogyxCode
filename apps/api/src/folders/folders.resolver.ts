import { UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { FolderEntity } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { CreateFolderInput } from './dto/create-folder.input.js';
import { RenameFolderInput } from './dto/rename-folder.input.js';
import { UpdateFolderInput } from './dto/update-folder.input.js';
import { Folder } from './entities/folder.entity.js';
import { FoldersService } from './folders.service.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

/**
 * FoldersResolver provides the GraphQL interface for folder operations.
 * Access control, cycle detection, and lifecycle checks run inside
 * `@logyx/core`'s `core.folders` plugin via `FoldersService`.
 */
@Resolver(() => Folder)
export class FoldersResolver {
  constructor(private readonly foldersService: FoldersService) {}

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async createFolder(
    @Args('createFolderInput') createFolderInput: CreateFolderInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.createFolder(
      {
        ...createFolderInput,
        authorId: session.user.id,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Folder], { name: 'myFolders' })
  async findMyFolders(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.folders(
      {
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Folder, { name: 'folder' })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity | null> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.folder({ id }, false, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async updateFolder(
    @Args('updateFolderInput') updateFolderInput: UpdateFolderInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.updateFolder(
      {
        where: { id: updateFolderInput.id },
        data: {
          name: updateFolderInput.name,
          parentId: updateFolderInput.parentId,
        },
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async renameFolder(
    @Args('renameFolderInput') renameFolderInput: RenameFolderInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.renameFolder(
      {
        id: renameFolderInput.id,
        name: renameFolderInput.name,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async removeFolder(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.deleteFolder({ id }, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async restoreFolder(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.restoreFolder({ id }, actor);
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
  @Query(() => [Folder], { name: 'deletedFolders' })
  async deletedFolders(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.deletedFolders(workspaceId, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Folder)
  async moveFolder(
    @Args('id', { type: () => String }) id: string,
    @Args('parentId', { type: () => String, nullable: true })
    parentId: string | null,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<FolderEntity> {
    const actor = toActorContext(session, context?.req);
    return this.foldersService.moveFolder(
      { id, parentId: parentId ?? null },
      actor,
    );
  }
}
