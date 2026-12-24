import { Resolver, Query, Mutation, Args, Int, Context } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { UseGuards } from '@nestjs/common';
import { AllowAnonymous, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Throttle } from '@nestjs/throttler';
import type {
  ActorContext,
  DocumentEntity,
  DocumentGraphEntity,
} from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  createAnonymousActor,
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { DocumentsService, type EditorChange } from './documents.service.js';
import { Document } from './entities/document.entity.js';
import { DocumentGraph } from './entities/document-graph.entity.js';
import { CreateDocumentInput } from './dto/create-document.input.js';
import { UpdateDocumentInput } from './dto/update-document.input.js';
import { RenameDocumentInput } from './dto/rename-document.input.js';
import { ReorderDocumentInput } from './dto/reorder-document.input.js';
import { SyncDocumentBlocksInput } from './dto/sync-document-blocks.input.js';
import { PresenceService } from './presence.service.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

/**
 * DocumentsResolver handles GraphQL requests for document operations.
 * Authorization, encryption, caching, inline upload cleanup, and real-time
 * event publishing run inside `@logyx/core`'s `core.documents` plugin.
 */
@Resolver(() => Document)
export class DocumentsResolver {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly presenceService: PresenceService,
  ) {}

  private async assertUnlockedForEdit(
    docId: string,
    userId: string,
    actor: ActorContext | null,
  ): Promise<void> {
    const lock = this.presenceService.getLock(docId);
    if (lock && lock !== userId) {
      // Verify existence and membership before disclosing lock state.
      await this.documentsService.document({ id: docId }, actor);
      throw new GraphQLError('Document is locked by another user', {
        extensions: { code: 'FORBIDDEN' },
      });
    }
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async createDocument(
    @Args('createDocumentInput') createDocumentInput: CreateDocumentInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.createDocument(
      {
        ...createDocumentInput,
        authorId: session.user.id,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Document], { name: 'myDocuments' })
  findMyDocuments(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string | null,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.documents(
      {
        workspaceId,
        projectId: projectId ?? undefined,
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Document, { name: 'document' })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity | null> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.document({ id }, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => Document, { name: 'documentBySid' })
  async findBySid(
    @Args('sid', { type: () => Int }) sid: number,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity | null> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.document({ sid }, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async updateDocument(
    @Args('updateDocumentInput') updateDocumentInput: UpdateDocumentInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);

    if (
      updateDocumentInput.content ||
      updateDocumentInput.rawContent !== undefined
    ) {
      await this.assertUnlockedForEdit(
        updateDocumentInput.id,
        session.user.id,
        actor,
      );
    }

    return this.documentsService.updateDocument(
      {
        where: { id: updateDocumentInput.id },
        data: { ...updateDocumentInput, updatedBy: session.user.id },
      },
      actor,
    );
  }

  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60 } })
  @Mutation(() => Document)
  async syncDocumentBlocks(
    @Args('input') input: SyncDocumentBlocksInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);
    await this.assertUnlockedForEdit(input.docId, session.user.id, actor);

    return this.documentsService.syncDocumentBlocks(
      input.docId,
      input.clientVersion,
      input.changes as unknown as EditorChange[],
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async renameDocument(
    @Args('renameDocumentInput') renameDocumentInput: RenameDocumentInput,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.renameDocument(
      renameDocumentInput.id,
      renameDocumentInput.name,
      actor,
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Mutation(() => [Document])
  async reorderDocuments(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('input', { type: () => [ReorderDocumentInput] })
    input: ReorderDocumentInput[],
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.reorderDocuments(workspaceId, input, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async removeDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.deleteDocument({ id }, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async restoreDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.restoreDocument({ id }, actor);
  }

  @UseGuards(CustomAuthGuard, WorkspaceAdminGuard)
  @Query(() => [Document], { name: 'deletedDocuments' })
  async deletedDocuments(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.deletedDocuments(workspaceId, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async syncDocumentLinks(
    @Args('sourceId', { type: () => String }) sourceId: string,
    @Args('projectId', { type: () => String }) projectId: string,
    @Args('newTargetIds', { type: () => [String] }) newTargetIds: string[],
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<boolean> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.syncDocumentLinks(
      sourceId,
      projectId,
      newTargetIds,
      actor,
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => DocumentGraph, { name: 'documentGraph' })
  async documentGraph(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentGraphEntity> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.getDocumentGraph(projectId, workspaceId, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Document], { name: 'documentBacklinks' })
  async documentBacklinks(
    @Args('documentId', { type: () => String }) documentId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.getDocumentBacklinks(documentId, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Document], { name: 'documentOutgoingLinks' })
  async documentOutgoingLinks(
    @Args('documentId', { type: () => String }) documentId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity[]> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.getDocumentOutgoingLinks(documentId, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Document)
  async moveDocument(
    @Args('id', { type: () => String }) id: string,
    @Args('folderId', { type: () => String, nullable: true })
    folderId: string | null,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<DocumentEntity> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.moveDocument(id, folderId ?? null, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => String)
  async generateShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<string> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.generateShareLink(id, actor);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async revokeShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<boolean> {
    const actor = toActorContext(session, context?.req);
    return this.documentsService.revokeShareLink(id, actor);
  }

  @AllowAnonymous()
  @Query(() => Document, { name: 'publicDocument', nullable: true })
  async publicDocument(
    @Args('shareToken', { type: () => String }) shareToken: string,
  ): Promise<DocumentEntity | null> {
    return this.documentsService.publicDocument(
      shareToken,
      createAnonymousActor(),
    );
  }
}
