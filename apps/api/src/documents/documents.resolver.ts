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
import { Prisma8Service } from '../prisma8.service.js';
import { and } from '@prisma/orm-postgres/orm-client';
import { extractImageUrls } from '../lib/extract-image-urls.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import {
  canAuthorOrAdminAct,
  hasMinimumRole,
  type WorkspaceRole,
} from '../organizations/workspace-roles.js';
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
    private readonly prisma: Prisma8Service,
    private readonly presenceService: PresenceService,
  ) {}

  private async assertCanAccessProject(
    projectId: string,
    userId: string,
    minRole: WorkspaceRole = 'viewer',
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
      userId: userId,
    }).first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    if (!hasMinimumRole(member.role, minRole)) {
      throw new GraphQLError(
        `Forbidden: Requires at least '${minRole}' role in this workspace`,
        {
          extensions: { code: 'FORBIDDEN' },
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
      'member',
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
      where: (d: any) => {
        const orgCondition = d.project.some((p: any) =>
          p.organizationId.eq(workspaceId),
        );
        if (projectId) {
          return and(
            orgCondition as unknown as Parameters<typeof and>[0],
            d.projectId.eq(projectId) as unknown as Parameters<typeof and>[0],
          );
        }
        return orgCondition;
      },
      orderBy: (d: any) => d.createdAt.desc(),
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
    await this.assertCanAccessDocument(document.id as string, session.user.id);
    return document;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async updateDocument(
    @Args('updateDocumentInput') updateDocumentInput: UpdateDocumentInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessDocument(
      updateDocumentInput.id,
      session.user.id,
      'member',
    );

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
        updatedDocument.id as string,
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
    await this.assertCanAccessDocument(input.docId, session.user.id, 'member');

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
    await this.assertCanAccessDocument(
      renameDocumentInput.id,
      session.user.id,
      'member',
    );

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

  private async assertCanAccessDocument(
    documentId: string,
    userId: string,
    minRole: WorkspaceRole = 'viewer',
  ) {
    const document: any = await (this.prisma.orm.public.Document as any)
      .where({
        id: documentId,
      })
      .include('project')
      .first();

    if (!document) {
      throw new GraphQLError('Document not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member.where({
      organizationId: document.project.organizationId,
      userId: userId,
    }).first();

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (!hasMinimumRole(member.role, minRole)) {
      throw new GraphQLError(
        `Forbidden: Requires at least '${minRole}' role in this workspace`,
        { extensions: { code: 'FORBIDDEN' } },
      );
    }

    document._memberRole = member.role;
    return document;
  }

  private async assertCanAuthorOrAdminDocument(
    documentId: string,
    userId: string,
    actionLabel: string,
  ) {
    const document = await this.assertCanAccessDocument(
      documentId,
      userId,
      'member',
    );
    if (
      !canAuthorOrAdminAct(
        String(document._memberRole ?? ''),
        userId,
        String(document.authorId ?? ''),
      )
    ) {
      throw new GraphQLError(
        `Unauthorized: Only the document author or a workspace admin/owner can ${actionLabel}`,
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
    await this.assertCanAuthorOrAdminDocument(
      id,
      session.user.id,
      'delete this document',
    );

    return this.documentsService.deleteDocument({ id }, session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async restoreDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const document: any = await (this.prisma.orm.public.Document as any)
      .where({
        id,
      })
      .include('project')
      .first();

    if (!document) {
      throw new GraphQLError('Document not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.orm.public.Member.where({
      organizationId: document.project.organizationId,
      userId: session.user.id,
    }).first();

    if (!member || !hasMinimumRole(member.role, 'admin')) {
      throw new GraphQLError(
        'Unauthorized: Only workspace owners and admins can restore documents',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    return this.documentsService.restoreDocument({ id }, session.user.id);
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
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
      'member',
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
    await this.assertCanAccessDocument(id, session.user.id, 'member');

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
    await this.assertCanAuthorOrAdminDocument(
      id,
      session.user.id,
      'share this document',
    );

    return this.documentsService.generateShareLink(id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async revokeShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAuthorOrAdminDocument(
      id,
      session.user.id,
      'revoke sharing for this document',
    );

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
