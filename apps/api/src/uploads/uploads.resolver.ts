import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Mutation, Args, Int, ID } from '@nestjs/graphql';
import { UseGuards, ForbiddenException } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { UploadsService } from './uploads.service.js';
import { Upload, PresignedUploadResult } from './entities/upload.entity.js';
import { UpdateUploadInput } from './dto/update-upload.input.js';
import { UploadContext } from '../common/enums/db-enums.js';

import { Throttle } from '@nestjs/throttler';
import { Prisma8Service } from '../prisma8.service.js';
import { WorkspaceOwnerGuard } from '../organizations/workspace-owner.guard.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';

@Resolver(() => Upload)
export class UploadsResolver {
  constructor(
    private readonly uploadsService: UploadsService,
    private readonly prisma8: Prisma8Service,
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

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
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

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
  @Query(() => [Upload], { name: 'deletedUploads' })
  async deletedUploads(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.uploadsService.deletedUploads(workspaceId);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Upload], { name: 'documentAttachments' })
  async documentAttachments(
    @Session() session: UserSession,
    @Args('documentId', { type: () => ID }) documentId: string,
  ) {
    const doc: any = await (this.prisma8.orm.public.Document as any)
      .where({ id: documentId })
      .include('project')
      .first();

    if (!doc) {
      throw new ForbiddenException('Document not found');
    }

    const member = await this.prisma8.orm.public.Member.where({
      organizationId: doc.project?.organizationId,
      userId: session.user.id,
    }).first();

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
    const project = await this.prisma8.orm.public.Project.first({ id: projectId });

    if (!project) {
      throw new ForbiddenException('Project not found');
    }

    const member = await this.prisma8.orm.public.Member.where({
      organizationId: project.organizationId,
      userId: session.user.id,
    }).first();

    if (!member) {
      throw new ForbiddenException('Unauthorized access to project');
    }
    return this.uploadsService.projectAttachments(projectId);
  }
}

