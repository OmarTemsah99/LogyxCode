import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { UseGuards } from '@nestjs/common';
import { AllowAnonymous, Session } from '@thallesp/nestjs-better-auth';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { DocumentsService, EditorChange } from './documents.service.js';
import { Document } from './entities/document.entity.js';
import { DocumentGraph } from './entities/document-graph.entity.js';
import { CreateDocumentInput } from './dto/create-document.input.js';
import { UpdateDocumentInput } from './dto/update-document.input.js';
import { RenameDocumentInput } from './dto/rename-document.input.js';
import { ReorderDocumentInput } from './dto/reorder-document.input.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { PrismaService } from '../prisma.service.js';
import { extractImageUrls } from '../lib/extract-image-urls.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { WorkspaceOwnerGuard } from '../organizations/workspace-owner.guard.js';
import { pubSub } from './document-events.resolver.js';
import { PresenceService } from './presence.service.js';
import { SyncDocumentBlocksInput } from './dto/sync-document-blocks.input.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { Throttle } from '@nestjs/throttler';

/**
 * DocumentsResolver handles GraphQL requests for document operations.
 * It enforces authorization, document locking, and publishes real-time
 * events via PubSub.
 */
@Resolver(() => Document)
export class DocumentsResolver {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly uploadsService: UploadsService,
    private readonly prisma: PrismaService,
    private readonly presenceService: PresenceService,
  ) {}

  private async assertCanAccessProject(projectId: string, userId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { organizationId: true },
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: userId,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async createDocument(
    @Args('createDocumentInput') createDocumentInput: CreateDocumentInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessProject(
      createDocumentInput.projectId,
      session.user.id,
    );

    return this.documentsService.createDocument({
      ...createDocumentInput,
      authorId: session.user.id,
    });
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Document], { name: 'myDocuments' })
  findMyDocuments(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string,
  ) {
    return this.documentsService.documents({
      where: {
        project: { organizationId: workspaceId },
        projectId: projectId || undefined,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Document, { name: 'document' })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(id, session.user.id);
    return this.documentsService.document({ id });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Document, { name: 'documentBySid' })
  async findBySid(
    @Args('sid', { type: () => Int }) sid: number,
    @Session() session: UserSession,
  ) {
    const document = await this.documentsService.document({ sid });
    if (!document) {
      throw new GraphQLError('Document not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }
    await this.assertCanAccessDocument(document.id, session.user.id);
    return document;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async updateDocument(
    @Args('updateDocumentInput') updateDocumentInput: UpdateDocumentInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(updateDocumentInput.id, session.user.id);

    // Enforce lock if trying to update document content
    if (
      updateDocumentInput.content ||
      updateDocumentInput.rawContent !== undefined
    ) {
      const lock = this.presenceService.getLock(updateDocumentInput.id);
      if (lock && lock !== session.user.id) {
        throw new GraphQLError('Document is locked by another user', {
          extensions: {
            code: 'FORBIDDEN',
          },
        });
      }
    }

    const updatedDocument = await this.documentsService.updateDocument({
      where: { id: updateDocumentInput.id },
      data: { ...updateDocumentInput, updatedBy: session.user.id },
    });

    if (updateDocumentInput.content) {
      const currentUrls = extractImageUrls(updateDocumentInput.content);
      await this.uploadsService.cleanupOrphanedEditorUploads(
        session.user.id,
        updatedDocument.id,
        currentUrls,
      );
    }

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: updatedDocument.id,
        updatedBy: session.user.id,
        documentName: updatedDocument.name,
        updatedByName: session.user.name || session.user.email,
      },
    });

    return updatedDocument;
  }

  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60 } })
  @Mutation(() => Document)
  async syncDocumentBlocks(
    @Args('input') input: SyncDocumentBlocksInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(input.docId, session.user.id);

    // Enforce lock
    const lock = this.presenceService.getLock(input.docId);
    if (lock && lock !== session.user.id) {
      throw new GraphQLError('Document is locked by another user', {
        extensions: {
          code: 'FORBIDDEN',
        },
      });
    }

    const updatedDocument = await this.documentsService.syncDocumentBlocks(
      input.docId,
      input.clientVersion,
      input.changes as unknown as EditorChange[],
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: updatedDocument.id,
        updatedBy: session.user.id,
        documentName: updatedDocument.name,
        updatedByName: session.user.name || session.user.email,
      },
    });

    return updatedDocument;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async renameDocument(
    @Args('renameDocumentInput') renameDocumentInput: RenameDocumentInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(renameDocumentInput.id, session.user.id);

    const updatedDocument = await this.documentsService.updateDocument({
      where: { id: renameDocumentInput.id },
      data: { name: renameDocumentInput.name },
    });

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: updatedDocument.id,
        updatedBy: session.user.id,
        documentName: updatedDocument.name,
        updatedByName: session.user.name || session.user.email,
      },
    });

    return updatedDocument;
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Mutation(() => [Document])
  async reorderDocuments(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('input', { type: () => [ReorderDocumentInput] })
    _input: ReorderDocumentInput[],
  ) {
    void workspaceId;
    void _input;
    // Admin checks or simple scope checks should happen here depending on requirements
    // For now we assume they have the right to reorder if it's in their workspace
    return [];
  }

  private async assertCanAccessDocument(documentId: string, userId: string) {
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      // PERF: Replacing `include: { project: true }` with `select` to avoid fetching multi-megabyte `content` and `rawContent` fields on every document authorization check.
      // Reduces payload size significantly.
      select: {
        id: true,
        projectId: true,
        project: { select: { organizationId: true } },
      },
    });

    if (!document) {
      throw new GraphQLError('Document not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: document.project.organizationId,
        userId: userId,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    return document;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async removeDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(id, session.user.id);

    return this.documentsService.deleteDocument({ id }, session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async restoreDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const document = await this.prisma.document.findUnique({
      where: { id },
      select: {
        project: { select: { organizationId: true } },
      },
    });

    if (!document) {
      throw new GraphQLError('Document not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: document.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member || member.role !== 'owner') {
      throw new GraphQLError(
        'Unauthorized: Only workspace owners can restore documents',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    return this.documentsService.restoreDocument({ id }, session.user.id);
  }

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
  @Query(() => [Document], { name: 'deletedDocuments' })
  async deletedDocuments(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.documentsService.deletedDocuments(workspaceId);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async syncDocumentLinks(
    @Args('sourceId', { type: () => String }) sourceId: string,
    @Args('projectId', { type: () => String }) projectId: string,
    @Args('newTargetIds', { type: () => [String] }) newTargetIds: string[],
    @Session() session: UserSession,
  ) {
    // Verify editing rights using standard workspace member check
    const document = await this.assertCanAccessDocument(
      sourceId,
      session.user.id,
    );
    if (document.projectId !== projectId)
      throw new GraphQLError('Project mismatch', {
        extensions: { code: 'BAD_REQUEST' },
      });

    // SECURITY: Ensure user has access to all target documents being linked to prevent IDOR
    if (newTargetIds.length > 0) {
      await Promise.all(
        newTargetIds.map((targetId) =>
          this.assertCanAccessDocument(targetId, session.user.id),
        ),
      );
    }

    await this.documentsService.syncDocumentLinks(
      sourceId,
      projectId,
      newTargetIds,
    );
    return true;
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => DocumentGraph, { name: 'documentGraph' })
  async documentGraph(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('projectId', { type: () => String }) projectId: string,
  ) {
    return this.documentsService.getDocumentGraph(projectId, workspaceId);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Document], { name: 'documentBacklinks' })
  async documentBacklinks(
    @Args('documentId', { type: () => String }) documentId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(documentId, session.user.id);
    return this.documentsService.getDocumentBacklinks(documentId);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Document], { name: 'documentOutgoingLinks' })
  async documentOutgoingLinks(
    @Args('documentId', { type: () => String }) documentId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(documentId, session.user.id);
    return this.documentsService.getDocumentOutgoingLinks(documentId);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async moveDocument(
    @Args('id', { type: () => String }) id: string,
    @Args('folderId', { type: () => String, nullable: true })
    folderId: string | null,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(id, session.user.id);

    return this.documentsService.updateDocument({
      where: { id },
      data: { folderId: folderId ?? null },
    });
  }

  // ── Share functionality ──────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => String)
  async generateShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(id, session.user.id);

    return this.documentsService.generateShareLink(id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async revokeShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(id, session.user.id);

    return this.documentsService.revokeShareLink(id);
  }

  // No @UseGuards — public endpoint
  @AllowAnonymous()
  @Query(() => Document, { name: 'publicDocument', nullable: true })
  async publicDocument(
    @Args('shareToken', { type: () => String }) shareToken: string,
  ) {
    return this.documentsService.publicDocument(shareToken);
  }
}
