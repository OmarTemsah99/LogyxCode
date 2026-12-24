import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { DocumentsResolver } from './documents.resolver.js';
import { DocumentsService } from './documents.service.js';
import { PresenceService } from './presence.service.js';
import type { CreateDocumentInput } from './dto/create-document.input.js';
import type { UpdateDocumentInput } from './dto/update-document.input.js';
import type { SyncDocumentBlocksInput } from './dto/sync-document-blocks.input.js';
import type { RenameDocumentInput } from './dto/rename-document.input.js';

const session = {
  user: {
    id: 'u1',
    name: 'Alice',
    email: 'alice@example.com',
    emailVerified: true,
  },
  session: { activeOrganizationId: 'org1' },
} as unknown as UserSession;

const expectedActor = {
  userId: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

describe('DocumentsResolver', () => {
  let resolver: DocumentsResolver;
  let mockDocumentsService: Record<keyof DocumentsService, AsyncMock>;
  let mockPresenceService: { getLock: jest.Mock };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDocumentsService = {
      createDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      documents: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      document: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      updateDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      renameDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      moveDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      reorderDocuments: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      syncDocumentBlocks: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deleteDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      restoreDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deletedDocuments: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      purgeExpiredDocuments: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      purgeExpiredDocumentOperations:
        jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      syncDocumentLinks: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      clearDocumentGraphCache:
        jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      clearPublicDocumentCache:
        jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      getDocumentGraph: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      getDocumentBacklinks: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      getDocumentOutgoingLinks:
        jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      generateShareLink: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      revokeShareLink: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      publicDocument: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    };
    mockPresenceService = { getLock: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsResolver,
        { provide: DocumentsService, useValue: mockDocumentsService },
        { provide: PresenceService, useValue: mockPresenceService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
        { provide: 'THROTTLER:MODULE_OPTIONS', useValue: {} },
        { provide: Symbol.for('ThrottlerStorage'), useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceAdminGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<DocumentsResolver>(DocumentsResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  it('createDocument delegates with ActorContext', async () => {
    const input = { name: 'Doc 1', projectId: 'p1' } as CreateDocumentInput;
    const expected = { id: 'd1', ...input };
    mockDocumentsService.createDocument.mockResolvedValue(expected);

    await expect(resolver.createDocument(input, session)).resolves.toEqual(
      expected,
    );
    expect(mockDocumentsService.createDocument).toHaveBeenCalledWith(
      { ...input, authorId: 'u1' },
      expectedActor,
    );
  });

  it('createDocument forwards readOnly flag for read-only API keys', async () => {
    const input = { name: 'Doc 1', projectId: 'p1' } as CreateDocumentInput;
    mockDocumentsService.createDocument.mockResolvedValue({ id: 'd1' });

    await resolver.createDocument(input, session, {
      req: { apiKeyReadOnly: true },
    });
    expect(mockDocumentsService.createDocument).toHaveBeenCalledWith(
      { ...input, authorId: 'u1' },
      { ...expectedActor, readOnly: true },
    );
  });

  it('findMyDocuments delegates with workspaceId, projectId, and actor', async () => {
    const docs = [{ id: 'd1' }];
    mockDocumentsService.documents.mockResolvedValue(docs);

    await expect(
      resolver.findMyDocuments('org1', 'p1', session),
    ).resolves.toEqual(docs);
    expect(mockDocumentsService.documents).toHaveBeenCalledWith(
      { workspaceId: 'org1', projectId: 'p1' },
      expectedActor,
    );
  });

  it('findOne and findBySid delegate with ActorContext', async () => {
    mockDocumentsService.document
      .mockResolvedValueOnce({ id: 'd1' })
      .mockResolvedValueOnce({ id: 'd1', sid: 42 });

    await expect(resolver.findOne('d1', session)).resolves.toEqual({
      id: 'd1',
    });
    await expect(resolver.findBySid(42, session)).resolves.toEqual({
      id: 'd1',
      sid: 42,
    });
    expect(mockDocumentsService.document).toHaveBeenNthCalledWith(
      1,
      { id: 'd1' },
      expectedActor,
    );
    expect(mockDocumentsService.document).toHaveBeenNthCalledWith(
      2,
      { sid: 42 },
      expectedActor,
    );
  });

  it('findBySid propagates NotFoundException from kernel', async () => {
    mockDocumentsService.document.mockRejectedValue(
      new NotFoundException('Document not found'),
    );

    await expect(resolver.findBySid(999, session)).rejects.toThrow(
      NotFoundException,
    );
  });

  describe('updateDocument and lock enforcement', () => {
    it('updates when document is unlocked', async () => {
      const input = {
        id: 'd1',
        content: [{ id: 'b1' }],
      } as UpdateDocumentInput;
      const expected = { id: 'd1', name: 'Updated' };
      mockPresenceService.getLock.mockReturnValue(null);
      mockDocumentsService.updateDocument.mockResolvedValue(expected);

      await expect(resolver.updateDocument(input, session)).resolves.toEqual(
        expected,
      );
      expect(mockDocumentsService.document).not.toHaveBeenCalled();
      expect(mockDocumentsService.updateDocument).toHaveBeenCalledWith(
        { where: { id: 'd1' }, data: { ...input, updatedBy: 'u1' } },
        expectedActor,
      );
    });

    it('verifies access before rejecting when locked by another user', async () => {
      const input = { id: 'd1', content: [{ id: 'b1' }] } as UpdateDocumentInput;
      mockPresenceService.getLock.mockReturnValue('u2');
      mockDocumentsService.document.mockResolvedValue({ id: 'd1' });

      await expect(resolver.updateDocument(input, session)).rejects.toThrow(
        GraphQLError,
      );
      expect(mockDocumentsService.document).toHaveBeenCalledWith(
        { id: 'd1' },
        expectedActor,
      );
      expect(mockDocumentsService.updateDocument).not.toHaveBeenCalled();
    });

    it('does not leak lock state to unauthorized users', async () => {
      const input = { id: 'd1', content: [{ id: 'b1' }] } as UpdateDocumentInput;
      mockPresenceService.getLock.mockReturnValue('u2');
      mockDocumentsService.document.mockRejectedValue(
        new GraphQLError('Unauthorized', {
          extensions: { code: 'UNAUTHORIZED' },
        }),
      );

      await expect(resolver.updateDocument(input, session)).rejects.toThrow(
        'Unauthorized',
      );
    });
  });

  it('syncDocumentBlocks delegates after lock check', async () => {
    const input = {
      docId: 'd1',
      clientVersion: 1,
      changes: [],
    } as SyncDocumentBlocksInput;
    mockPresenceService.getLock.mockReturnValue(null);
    mockDocumentsService.syncDocumentBlocks.mockResolvedValue({
      id: 'd1',
      version: 2,
    });

    await expect(resolver.syncDocumentBlocks(input, session)).resolves.toEqual({
      id: 'd1',
      version: 2,
    });
    expect(mockDocumentsService.syncDocumentBlocks).toHaveBeenCalledWith(
      'd1',
      1,
      [],
      expectedActor,
    );
  });

  it('renameDocument, moveDocument, reorderDocuments delegate cleanly', async () => {
    mockDocumentsService.renameDocument.mockResolvedValue({
      id: 'd1',
      name: 'New',
    });
    mockDocumentsService.moveDocument.mockResolvedValue({
      id: 'd1',
      folderId: 'f1',
    });
    mockDocumentsService.reorderDocuments.mockResolvedValue([]);

    await resolver.renameDocument(
      { id: 'd1', name: 'New' } as RenameDocumentInput,
      session,
    );
    await resolver.moveDocument('d1', 'f1', session);
    await resolver.reorderDocuments('org1', [{ id: 'd1', order: 0 }], session);

    expect(mockDocumentsService.renameDocument).toHaveBeenCalledWith(
      'd1',
      'New',
      expectedActor,
    );
    expect(mockDocumentsService.moveDocument).toHaveBeenCalledWith(
      'd1',
      'f1',
      expectedActor,
    );
    expect(mockDocumentsService.reorderDocuments).toHaveBeenCalledWith(
      'org1',
      [{ id: 'd1', order: 0 }],
      expectedActor,
    );
  });

  it('remove, restore, deleted, links, graph, and share methods delegate with ActorContext', async () => {
    mockDocumentsService.deleteDocument.mockResolvedValue({ id: 'd1' });
    mockDocumentsService.restoreDocument.mockResolvedValue({ id: 'd1' });
    mockDocumentsService.deletedDocuments.mockResolvedValue([]);
    mockDocumentsService.syncDocumentLinks.mockResolvedValue(true);
    mockDocumentsService.getDocumentGraph.mockResolvedValue({
      nodes: [],
      edges: [],
    });
    mockDocumentsService.getDocumentBacklinks.mockResolvedValue([]);
    mockDocumentsService.getDocumentOutgoingLinks.mockResolvedValue([]);
    mockDocumentsService.generateShareLink.mockResolvedValue(
      'https://example.com/share/tok',
    );
    mockDocumentsService.revokeShareLink.mockResolvedValue(true);

    await resolver.removeDocument('d1', session);
    await resolver.restoreDocument('d1', session);
    await resolver.deletedDocuments('org1', session);
    await resolver.syncDocumentLinks('d1', 'p1', ['d2'], session);
    await resolver.documentGraph('org1', 'p1', session);
    await resolver.documentBacklinks('d1', session);
    await resolver.documentOutgoingLinks('d1', session);
    await resolver.generateShareLink('d1', session);
    await resolver.revokeShareLink('d1', session);

    expect(mockDocumentsService.deleteDocument).toHaveBeenCalledWith(
      { id: 'd1' },
      expectedActor,
    );
    expect(mockDocumentsService.restoreDocument).toHaveBeenCalledWith(
      { id: 'd1' },
      expectedActor,
    );
    expect(mockDocumentsService.deletedDocuments).toHaveBeenCalledWith(
      'org1',
      expectedActor,
    );
    expect(mockDocumentsService.syncDocumentLinks).toHaveBeenCalledWith(
      'd1',
      'p1',
      ['d2'],
      expectedActor,
    );
    expect(mockDocumentsService.getDocumentGraph).toHaveBeenCalledWith(
      'p1',
      'org1',
      expectedActor,
    );
    expect(mockDocumentsService.getDocumentBacklinks).toHaveBeenCalledWith(
      'd1',
      expectedActor,
    );
    expect(mockDocumentsService.getDocumentOutgoingLinks).toHaveBeenCalledWith(
      'd1',
      expectedActor,
    );
    expect(mockDocumentsService.generateShareLink).toHaveBeenCalledWith(
      'd1',
      expectedActor,
    );
    expect(mockDocumentsService.revokeShareLink).toHaveBeenCalledWith(
      'd1',
      expectedActor,
    );
  });

  it('publicDocument delegates with anonymous actor', async () => {
    const doc = { id: 'd1', isPublic: true };
    mockDocumentsService.publicDocument.mockResolvedValue(doc);

    await expect(resolver.publicDocument('token123')).resolves.toEqual(doc);
    expect(mockDocumentsService.publicDocument).toHaveBeenCalledWith(
      'token123',
      expect.objectContaining({ userId: 'anonymous', readOnly: true }),
    );
  });
});
