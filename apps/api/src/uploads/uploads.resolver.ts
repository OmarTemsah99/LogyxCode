import { Resolver, Query, Mutation, Args, Int, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { UploadsService } from './uploads.service.js';
import { Upload, PresignedUploadResult } from './entities/upload.entity.js';
import { UploadContext } from '@prisma/client';

@Resolver(() => Upload)
export class UploadsResolver {
  constructor(private readonly uploadsService: UploadsService) {}

  @UseGuards(AuthGuard)
  @Mutation(() => PresignedUploadResult)
  getUploadUrl(
    @Session() session: UserSession,
    @Args('filename') filename: string,
    @Args('mimeType') mimeType: string,
    @Args('size', { type: () => Int }) size: number,
    @Args('context', { type: () => UploadContext }) context: UploadContext,
  ) {
    return this.uploadsService.getPresignedUploadUrl(session.user.id, {
      filename,
      mimeType,
      size,
      context,
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Upload)
  confirmUpload(
    @Session() session: UserSession,
    @Args('key') key: string,
    @Args('context', { type: () => UploadContext }) context: UploadContext,
    @Args('filename') filename: string,
    @Args('mimeType') mimeType: string,
    @Args('size', { type: () => Int }) size: number,
    @Args('documentId', { nullable: true }) documentId?: string,
    @Args('projectId', { nullable: true }) projectId?: string,
  ) {
    return this.uploadsService.confirmUpload(session.user.id, {
      key,
      context,
      filename,
      mimeType,
      size,
      documentId,
      projectId,
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  deleteUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.deleteUpload(session.user.id, id);
  }

  @UseGuards(AuthGuard)
  @Query(() => [Upload], { name: 'documentAttachments' })
  documentAttachments(
    @Args('documentId', { type: () => ID }) documentId: string,
  ) {
    return this.uploadsService.documentAttachments(documentId);
  }
}
