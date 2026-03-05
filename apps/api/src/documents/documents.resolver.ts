import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import {
  AllowAnonymous,
  AuthGuard,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { DocumentsService } from './documents.service.js';
import { Document } from './entities/document.entity.js';
import { DocumentGraph } from './entities/document-graph.entity.js';
import { CreateDocumentInput } from './dto/create-document.input.js';
import { UpdateDocumentInput } from './dto/update-document.input.js';
import { RenameDocumentInput } from './dto/rename-document.input.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { extractImageUrls } from '../lib/extract-image-urls.js';

@Resolver(() => Document)
export class DocumentsResolver {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly uploadsService: UploadsService,
  ) {}

  @UseGuards(AuthGuard)
  @Mutation(() => Document)
  createDocument(
    @Args('createDocumentInput') createDocumentInput: CreateDocumentInput,
    @Session() session: UserSession,
  ) {
    return this.documentsService.createDocument({
      ...createDocumentInput,
      authorId: session.user.id,
    });
  }

  @UseGuards(AuthGuard)
  @Query(() => [Document], { name: 'myDocuments' })
  findMyDocuments(
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string,
    @Session() session: UserSession,
  ) {
    return this.documentsService.documents({
      where: {
        authorId: session.user.id,
        projectId: projectId || undefined,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @UseGuards(AuthGuard)
  @Query(() => Document, { name: 'document' })
  findOne(@Args('id', { type: () => String }) id: string) {
    return this.documentsService.document({ id });
  }

  @UseGuards(AuthGuard)
  @Query(() => Document, { name: 'documentBySid' })
  findBySid(@Args('sid', { type: () => Int }) sid: number) {
    return this.documentsService.document({ sid });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Document)
  async updateDocument(
    @Args('updateDocumentInput') updateDocumentInput: UpdateDocumentInput,
    @Session() session: UserSession,
  ) {
    // Verify ownership
    const document = await this.documentsService.document({
      id: updateDocumentInput.id,
    });

    if (!document) {
      throw new Error('Document not found');
    }

    if (document.authorId !== session.user.id) {
      throw new Error('Unauthorized: You can only update your own documents');
    }

    const updatedDocument = await this.documentsService.updateDocument({
      where: { id: updateDocumentInput.id },
      data: updateDocumentInput,
    });

    if (updateDocumentInput.content) {
      const currentUrls = extractImageUrls(updateDocumentInput.content);
      await this.uploadsService.cleanupOrphanedEditorUploads(
        session.user.id,
        updatedDocument.id,
        currentUrls,
      );
    }

    return updatedDocument;
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Document)
  async renameDocument(
    @Args('renameDocumentInput') renameDocumentInput: RenameDocumentInput,
    @Session() session: UserSession,
  ) {
    const document = await this.documentsService.document({
      id: renameDocumentInput.id,
    });

    if (!document) throw new Error('Document not found');
    if (document.authorId !== session.user.id) throw new Error('Unauthorized');

    return this.documentsService.updateDocument({
      where: { id: renameDocumentInput.id },
      data: { name: renameDocumentInput.name },
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Document)
  async removeDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    // Verify ownership
    const document = await this.documentsService.document({ id });

    if (!document) {
      throw new Error('Document not found');
    }

    if (document.authorId !== session.user.id) {
      throw new Error('Unauthorized: You can only delete your own documents');
    }

    return this.documentsService.deleteDocument({ id });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Document)
  async restoreDocument(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    // TODO: In production, check for admin role here
    const document = await this.documentsService.document({ id }, true);
    if (!document) throw new Error('Document not found');
    if (document.authorId !== session.user.id) throw new Error('Unauthorized');
    return this.documentsService.restoreDocument({ id });
  }

  @UseGuards(AuthGuard)
  @Query(() => [Document], { name: 'deletedDocuments' })
  async deletedDocuments() {
    // Admin-only in production
    return this.documentsService.deletedDocuments();
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Int)
  async purgeExpiredDocuments() {
    return this.documentsService.purgeExpiredDocuments();
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async syncDocumentLinks(
    @Args('sourceId', { type: () => String }) sourceId: string,
    @Args('projectId', { type: () => String }) projectId: string,
    @Args('newTargetIds', { type: () => [String] }) newTargetIds: string[],
    @Session() session: UserSession,
  ) {
    // Verify ownership of the source document
    const document = await this.documentsService.document({ id: sourceId });
    if (!document) throw new Error('Document not found');
    if (document.authorId !== session.user.id) throw new Error('Unauthorized');
    if (document.projectId !== projectId) throw new Error('Project mismatch');

    await this.documentsService.syncDocumentLinks(
      sourceId,
      projectId,
      newTargetIds,
    );
    return true;
  }

  @UseGuards(AuthGuard)
  @Query(() => DocumentGraph, { name: 'documentGraph' })
  async documentGraph(
    @Args('projectId', { type: () => String }) projectId: string,
  ) {
    // Basic auth check can go here (check if user has access to project)
    return this.documentsService.getDocumentGraph(projectId);
  }

  @UseGuards(AuthGuard)
  @Query(() => [Document], { name: 'documentBacklinks' })
  async documentBacklinks(
    @Args('documentId', { type: () => String }) documentId: string,
  ) {
    // Basic auth check
    const document = await this.documentsService.document({ id: documentId });
    if (!document) throw new Error('Document not found');

    return this.documentsService.getDocumentBacklinks(documentId);
  }

  @UseGuards(AuthGuard)
  @Query(() => [Document], { name: 'documentOutgoingLinks' })
  async documentOutgoingLinks(
    @Args('documentId', { type: () => String }) documentId: string,
  ) {
    const document = await this.documentsService.document({ id: documentId });
    if (!document) throw new Error('Document not found');

    return this.documentsService.getDocumentOutgoingLinks(documentId);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Document)
  async moveDocument(
    @Args('id', { type: () => String }) id: string,
    @Args('folderId', { type: () => String, nullable: true })
    folderId: string | null,
    @Session() session: UserSession,
  ) {
    const document = await this.documentsService.document({ id });
    if (!document) throw new Error('Document not found');
    if (document.authorId !== session.user.id) throw new Error('Unauthorized');

    return this.documentsService.updateDocument({
      where: { id },
      data: { folderId: folderId ?? null },
    });
  }

  // ── Share functionality ──────────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Mutation(() => String)
  async generateShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const document = await this.documentsService.document({ id });
    if (!document) throw new Error('Document not found');
    if (document.authorId !== session.user.id) throw new Error('Unauthorized');

    return this.documentsService.generateShareLink(id);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async revokeShareLink(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const document = await this.documentsService.document({ id });
    if (!document) throw new Error('Document not found');
    if (document.authorId !== session.user.id) throw new Error('Unauthorized');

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
