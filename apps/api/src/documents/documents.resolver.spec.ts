import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsResolver } from './documents.resolver.js';
import { DocumentsService } from './documents.service.js';
import { PrismaService } from '../prisma.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { PresenceService } from './presence.service.js';
import { AuthGuard, AUTH_MODULE_OPTIONS_KEY } from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';

describe('DocumentsResolver', () => {
  let resolver: DocumentsResolver;
  let service: DocumentsService;
  let prisma: PrismaService;
  let presenceService: PresenceService;
  let uploadsService: UploadsService;

  const mockDocumentsService = {
    createDocument: jest.fn(),
    documents: jest.fn(),
    document: jest.fn(),
    updateDocument: jest.fn(),
    syncDocumentBlocks: jest.fn(),
    deleteDocument: jest.fn(),
    restoreDocument: jest.fn(),
    deletedDocuments: jest.fn(),
    purgeExpiredDocuments: jest.fn(),
    syncDocumentLinks: jest.fn(),
    getDocumentGraph: jest.fn(),
    getDocumentBacklinks: jest.fn(),
    getDocumentOutgoingLinks: jest.fn(),
    generateShareLink: jest.fn(),
    revokeShareLink: jest.fn(),
    publicDocument: jest.fn(),
  };

  const mockPrisma = {
    document: { findUnique: jest.fn() },
    member: { findFirst: jest.fn() },
  };

  const mockPresenceService = { getLock: jest.fn() };
  const mockUploadsService = { cleanupOrphanedEditorUploads: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsResolver,
        { provide: DocumentsService, useValue: mockDocumentsService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: UploadsService, useValue: mockUploadsService },
        { provide: PresenceService, useValue: mockPresenceService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
        { provide: 'THROTTLER:MODULE_OPTIONS', useValue: {} },
        { provide: Symbol.for('ThrottlerStorage'), useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard).useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard).useValue({ canActivate: () => true })
      .overrideGuard(GqlThrottlerGuard).useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<DocumentsResolver>(DocumentsResolver);
    service = module.get<DocumentsService>(DocumentsService);
    prisma = module.get<PrismaService>(PrismaService);
    presenceService = module.get<PresenceService>(PresenceService);
    uploadsService = module.get<UploadsService>(UploadsService);
  });

  const setupAssertCanEdit = () => {
    (prisma.document.findUnique as any).mockResolvedValue({ id: 'd1', project: { organizationId: 'org1' } });
    (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });
  };

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createDocument', () => {
    it('should create a document', async () => {
      const input = { name: 'Doc 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };
      const expected = { id: 'd1', ...input };
      (service.createDocument as any).mockResolvedValue(expected);

      const result = await resolver.createDocument(input as any, session as any);
      expect(result).toEqual(expected);
      expect(service.createDocument).toHaveBeenCalledWith({ ...input, authorId: 'u1' });
    });
  });

  describe('findMyDocuments', () => {
    it('should query documents based on workspace', async () => {
      const docs = [{ id: 'd1' }];
      (service.documents as any).mockResolvedValue(docs);

      const result = await resolver.findMyDocuments('w1', 'p1');
      expect(result).toEqual(docs);
      expect(service.documents).toHaveBeenCalledWith({
        where: { project: { organizationId: 'w1' }, projectId: 'p1' },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('updateDocument', () => {
    it('should update the document if user has access and there is no conflicting lock', async () => {
      setupAssertCanEdit();
      const session = { user: { id: 'u1' } };
      const input = { id: 'd1', content: 'new content' };
      const expected = { id: 'd1', name: 'Updated' };
      (presenceService.getLock as any).mockReturnValue(null);
      (service.updateDocument as any).mockResolvedValue(expected);

      const result = await resolver.updateDocument(input as any, session as any);
      expect(result).toEqual(expected);
    });

    it('should throw an error if the document is locked by someone else', async () => {
      setupAssertCanEdit();
      const session = { user: { id: 'u1' } };
      const input = { id: 'd1', content: 'new content' };
      (presenceService.getLock as any).mockReturnValue('u2'); // Locked by someone else

      await expect(resolver.updateDocument(input as any, session as any)).rejects.toThrow(GraphQLError);
    });
  });

  describe('syncDocumentBlocks', () => {
    it('should sync blocks and return updated document', async () => {
      setupAssertCanEdit();
      const session = { user: { id: 'u1' } };
      const input = { docId: 'd1', clientVersion: 1, changes: [] };
      const expected = { id: 'd1', name: 'Synced' };
      (presenceService.getLock as any).mockReturnValue(null);
      (service.syncDocumentBlocks as any).mockResolvedValue(expected);

      const result = await resolver.syncDocumentBlocks(input as any, session as any);
      expect(result).toEqual(expected);
      expect(service.syncDocumentBlocks).toHaveBeenCalledWith('d1', 1, [], 'u1');
    });
  });

  describe('publicDocument', () => {
    it('should return a public document by share token', async () => {
      const doc = { id: 'd1', isPublic: true };
      (service.publicDocument as any).mockResolvedValue(doc);

      const result = await resolver.publicDocument('token123');
      expect(result).toEqual(doc);
      expect(service.publicDocument).toHaveBeenCalledWith('token123');
    });
  });

  describe('generateShareLink', () => {
    it('should return a share link if authorized', async () => {
      setupAssertCanEdit();
      (service.generateShareLink as any).mockResolvedValue('https://example.com/share/token');

      const result = await resolver.generateShareLink('d1', { user: { id: 'u1' } } as any);
      expect(result).toBe('https://example.com/share/token');
    });
  });
});
