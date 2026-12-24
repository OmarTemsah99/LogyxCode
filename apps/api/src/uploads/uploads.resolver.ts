import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { UploadEntity, UploadWithRelations } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { UploadContext } from '../common/enums/db-enums.js';
import { toActorContext } from '../core/actor-context.helper.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { WorkspaceOwnerGuard } from '../organizations/workspace-owner.guard.js';
import { UpdateUploadInput } from './dto/update-upload.input.js';
import { PresignedUploadResult, Upload } from './entities/upload.entity.js';
import {
  UploadsService,
  type PresignedUploadOutput,
} from './uploads.service.js';

@Resolver(() => Upload)
export class UploadsResolver {
  constructor(private readonly uploadsService: UploadsService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(CustomAuthGuard)
  @Mutation(() => PresignedUploadResult)
  public getUploadUrl(
    @Session() session: UserSession,
    @Args('filename') filename: string,
    @Args('mimeType') mimeType: string,
    @Args('size', { type: () => Int }) size: number,
    @Args('context', { type: () => UploadContext }) context: UploadContext,
    @Args('workspaceId', { nullable: true }) workspaceId?: string,
  ): Promise<PresignedUploadOutput> {
    return this.uploadsService.getPresignedUploadUrl(
      session.user.id,
      {
        filename,
        mimeType,
        size,
        context,
        workspaceId,
      },
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Upload)
  public confirmUpload(
    @Session() session: UserSession,
    @Args('key') key: string,
    @Args('context', { type: () => UploadContext }) context: UploadContext,
    @Args('filename') filename: string,
    @Args('mimeType') mimeType: string,
    @Args('size', { type: () => Int }) size: number,
    @Args('documentId', { nullable: true }) documentId?: string,
    @Args('projectId', { nullable: true }) projectId?: string,
  ): Promise<UploadEntity> {
    return this.uploadsService.confirmUpload(
      session.user.id,
      {
        key,
        context,
        filename,
        mimeType,
        size,
        documentId,
        projectId,
      },
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Upload)
  public updateUpload(
    @Session() session: UserSession,
    @Args('input') input: UpdateUploadInput,
  ): Promise<UploadEntity> {
    return this.uploadsService.updateUpload(
      session.user.id,
      input,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public deleteUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.uploadsService.deleteUpload(
      session.user.id,
      id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public hardDeleteUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.uploadsService.hardDeleteUpload(
      session.user.id,
      id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public hardDeleteDocument(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.uploadsService.hardDeleteDocument(
      session.user.id,
      id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public hardDeleteFolder(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.uploadsService.hardDeleteFolder(
      session.user.id,
      id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public hardDeleteProject(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.uploadsService.hardDeleteProject(
      session.user.id,
      id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
  @Mutation(() => Int)
  public emptyAllTrash(
    @Session() session: UserSession,
    @Args('workspaceId', { type: () => ID, nullable: true })
    workspaceId: string,
  ): Promise<number> {
    return this.uploadsService.emptyAllTrash(
      session.user.id,
      workspaceId,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public restoreUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.uploadsService.restoreUpload(
      session.user.id,
      id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
  @Query(() => [Upload], { name: 'deletedUploads' })
  public deletedUploads(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session?: UserSession,
  ): Promise<UploadWithRelations[]> {
    return this.uploadsService.deletedUploads(
      workspaceId,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Upload], { name: 'documentAttachments' })
  public documentAttachments(
    @Session() session: UserSession,
    @Args('documentId', { type: () => ID }) documentId: string,
  ): Promise<UploadEntity[]> {
    return this.uploadsService.documentAttachments(
      documentId,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Upload], { name: 'projectAttachments' })
  public projectAttachments(
    @Session() session: UserSession,
    @Args('projectId', { type: () => ID }) projectId: string,
  ): Promise<UploadEntity[]> {
    return this.uploadsService.projectAttachments(
      projectId,
      toActorContext(session),
    );
  }
}
