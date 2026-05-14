import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Mutation, Args, Int, ID } from '@nestjs/graphql';
import { UseGuards, ForbiddenException } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { UploadsService } from './uploads.service.js';
import { Upload, PresignedUploadResult } from './entities/upload.entity.js';
import { UpdateUploadInput } from './dto/update-upload.input.js';
import { UploadContext } from '@prisma/client';

import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../prisma.service.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';

@Resolver(() => Upload)
export class UploadsResolver {
  constructor(
    private readonly uploadsService: UploadsService,
    private readonly prisma: PrismaService,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(CustomAuthGuard)
  @Mutation(() => PresignedUploadResult)
  getUploadUrl(
    @Session() session: UserSession,
    @Args('filename') filename: string,
    @Args('mimeType') mimeType: string,
    @Args('size', { type: () => Int }) size: number,
    @Args('context', { type: () => UploadContext }) context: UploadContext,
    @Args('workspaceId', { nullable: true }) workspaceId?: string,
  ) {
    return this.uploadsService.getPresignedUploadUrl(session.user.id, {
      filename,
      mimeType,
      size,
      context,
      workspaceId,
    });
  }

  @UseGuards(CustomAuthGuard)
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

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Upload)
  updateUpload(
    @Session() session: UserSession,
    @Args('input') input: UpdateUploadInput,
  ) {
    return this.uploadsService.updateUpload(session.user.id, input);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  deleteUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.deleteUpload(session.user.id, id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  hardDeleteUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.hardDeleteUpload(session.user.id, id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  hardDeleteDocument(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.hardDeleteDocument(session.user.id, id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  hardDeleteFolder(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.hardDeleteFolder(session.user.id, id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  hardDeleteProject(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.hardDeleteProject(session.user.id, id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Int)
  emptyAllTrash(
    @Session() session: UserSession,
    @Args('workspaceId', { type: () => ID, nullable: true })
    workspaceId: string,
  ) {
    return this.uploadsService.emptyAllTrash(session.user.id, workspaceId);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  restoreUpload(
    @Session() session: UserSession,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.uploadsService.restoreUpload(session.user.id, id);
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Upload], { name: 'deletedUploads' })
  async deletedUploads(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.uploadsService.deletedUploads(workspaceId);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Int)
  async purgeExpiredUploads() {
    return this.uploadsService.purgeExpiredUploads();
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Upload], { name: 'documentAttachments' })
  async documentAttachments(
    @Session() session: UserSession,
    @Args('documentId', { type: () => ID }) documentId: string,
  ) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      // PERF: Replace `include: { project: true }` with `select` to avoid fetching multi-megabyte `content` and `rawContent` fields on every attachment check
      select: { project: { select: { organizationId: true } } },
    });

    if (!doc) {
      throw new ForbiddenException('Document not found');
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: doc.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new ForbiddenException('Unauthorized access to document');
    }
    return this.uploadsService.documentAttachments(documentId);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Upload], { name: 'projectAttachments' })
  async projectAttachments(
    @Session() session: UserSession,
    @Args('projectId', { type: () => ID }) projectId: string,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      throw new ForbiddenException('Project not found');
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new ForbiddenException('Unauthorized access to project');
    }
    return this.uploadsService.projectAttachments(projectId);
  }
}
