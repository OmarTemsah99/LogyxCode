import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsResolver } from './documents.resolver.js';
import { DocumentsService } from './documents.service.js';
import { PrismaService } from '../prisma.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { PresenceService } from './presence.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
} from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';
import { CreateDocumentInput } from './dto/create-document.input.js';
import { UpdateDocumentInput } from './dto/update-document.input.js';
import { SyncDocumentBlocksInput } from './dto/sync-document-blocks.input.js';
import { RenameDocumentInput } from './dto/rename-document.input.js';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { pubSub } from './document-events.resolver.js';

jest.mock('../lib/blocknote-utils.js', () => ({
  markdownToBlocks: jest.fn(() => Promise.resolve([] as any)),
  blocksToMarkdown: jest.fn(() => Promise.resolve('' as any)),
  extractDocumentMentions: jest.fn(() => [] as any),
}));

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
    project: { findUnique: jest.fn() },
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
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<DocumentsResolver>(DocumentsResolver);
    service = module.get<DocumentsService>(DocumentsService);
    prisma = module.get<PrismaService>(PrismaService);
    presenceService = module.get<PresenceService>(PresenceService);
    uploadsService = module.get<UploadsService>(UploadsService);
  });

  const setupAssertCanEdit = () => {
    (prisma.document.findUnique as any).mockResolvedValue({
      id: 'd1',
      projectId: 'p1',
      project: { organizationId: 'org1' },
    });
    (prisma.project.findUnique as any).mockResolvedValue({
      id: 'p1',
      organizationId: 'org1',
    });
    (prisma.member.findFirst as any).mockResolvedValue({
      userId: 'u1',
      organizationId: 'org1',
    });
  };

  beforeEach(() => {
    // Reset mocks for findUnique so they return the expected values by default
    (prisma.project.findUnique as any).mockResolvedValue({
      id: 'p1',
      organizationId: 'org1',
    });
    (prisma.member.findFirst as any).mockResolvedValue({
      userId: 'u1',
      organizationId: 'org1',
    });
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createDocument', () => {
    it('should create a document', async () => {
      const input = { name: 'Doc 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };
      const expected = { id: 'd1', ...input };
      (service.createDocument as any).mockResolvedValue(expected);

      const result = await resolver.createDocument(
        input as CreateDocumentInput,
        session as unknown as UserSession,
      );
      expect(result).toEqual(expected);
      expect(service.createDocument).toHaveBeenCalledWith({
        ...input,
        authorId: 'u1',
      });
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

      const result = await resolver.updateDocument(
        input as UpdateDocumentInput,
        session as unknown as UserSession,
      );
      expect(result).toEqual(expected);
    });

    it('should throw an error if the document is locked by someone else', async () => {
      setupAssertCanEdit();
      const session = { user: { id: 'u1' } };
      const input = { id: 'd1', content: 'new content' };
      (presenceService.getLock as any).mockReturnValue('u2'); // Locked by someone else

      await expect(
        resolver.updateDocument(
          input as UpdateDocumentInput,
          session as unknown as UserSession,
        ),
      ).rejects.toThrow(GraphQLError);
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

      const result = await resolver.syncDocumentBlocks(
        input as SyncDocumentBlocksInput,
        session as unknown as UserSession,
      );
      expect(result).toEqual(expected);
      expect(service.syncDocumentBlocks).toHaveBeenCalledWith(
        'd1',
        1,
        [],
        'u1',
      );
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
      (service.generateShareLink as any).mockResolvedValue(
        'https://example.com/share/token',
      );

      const result = await resolver.generateShareLink('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe('https://example.com/share/token');
    });
  });

  describe('findOne', () => {
    it('should return a document by id if authorized', async () => {
      setupAssertCanEdit();
      const doc = { id: 'd1', name: 'Doc' };
      (service.document as any).mockResolvedValue(doc);

      const result = await resolver.findOne('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(doc);
      expect(service.document).toHaveBeenCalledWith({ id: 'd1' });
    });
  });

  describe('findBySid', () => {
    it('should return a document by sid if authorized', async () => {
      setupAssertCanEdit();
      const doc = { id: 'd1', sid: 1 };
      (service.document as any).mockResolvedValue(doc);

      const result = await resolver.findBySid(1, {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(doc);
      expect(service.document).toHaveBeenCalledWith({ sid: 1 });
    });

    it('should throw an error if document not found by sid', async () => {
      (service.document as any).mockResolvedValue(null);

      await expect(
        resolver.findBySid(1, { user: { id: 'u1' } } as unknown as UserSession),
      ).rejects.toThrow('Document not found');
    });
  });

  describe('renameDocument', () => {
    it('should rename a document and publish event', async () => {
      setupAssertCanEdit();
      const session = { user: { id: 'u1', name: 'User' } };
      const input = { id: 'd1', name: 'New Name' };
      const expected = { id: 'd1', name: 'New Name' };
      (service.updateDocument as any).mockResolvedValue(expected);

      const pubSubSpy = jest
        .spyOn(pubSub, 'publish')
        .mockResolvedValue(undefined as void);

      const result = await resolver.renameDocument(
        input as RenameDocumentInput,
        session as unknown as UserSession,
      );
      expect(result).toEqual(expected);
      expect(service.updateDocument).toHaveBeenCalledWith({
        where: { id: 'd1' },
        data: { name: 'New Name' },
      });
      expect(pubSubSpy).toHaveBeenCalledWith(
        'documentUpdated',
        expect.any(Object),
      );
    });
  });

  describe('reorderDocuments', () => {
    it('should return empty array for now', async () => {
      const result = await resolver.reorderDocuments([]);
      expect(result).toEqual([]);
    });
  });

  describe('removeDocument', () => {
    it('should remove a document', async () => {
      setupAssertCanEdit();
      const expected = { id: 'd1', deletedAt: new Date() };
      (service.deleteDocument as any).mockResolvedValue(expected);

      const result = await resolver.removeDocument('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(expected);
      expect(service.deleteDocument).toHaveBeenCalledWith({ id: 'd1' }, 'u1');
    });
  });

  describe('restoreDocument', () => {
    it('should restore a document if user is admin', async () => {
      setupAssertCanEdit();
      (prisma.member.findFirst as any).mockResolvedValue({
        userId: 'u1',
        organizationId: 'org1',
        role: 'admin',
      });
      const expected = { id: 'd1', deletedAt: null };
      (service.restoreDocument as any).mockResolvedValue(expected);

      const result = await resolver.restoreDocument('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(expected);
      expect(service.restoreDocument).toHaveBeenCalledWith({ id: 'd1' }, 'u1');
    });

    it('should throw an error if user is not admin', async () => {
      setupAssertCanEdit();
      (prisma.member.findFirst as any).mockResolvedValue({
        userId: 'u1',
        organizationId: 'org1',
        role: 'member',
      });

      await expect(
        resolver.restoreDocument('d1', {
          user: { id: 'u1' },
        } as unknown as UserSession),
      ).rejects.toThrow('Unauthorized: Only admins can restore documents');
    });
  });

  describe('deletedDocuments', () => {
    it('should return deleted documents', async () => {
      const docs = [{ id: 'd1', deletedAt: new Date() }];
      (service.deletedDocuments as any).mockResolvedValue(docs);

      const result = await resolver.deletedDocuments('org1');
      expect(result).toEqual(docs);
      expect(service.deletedDocuments).toHaveBeenCalledWith('org1');
    });
  });

  describe('purgeExpiredDocuments', () => {
    it('should call purgeExpiredDocuments', async () => {
      (service.purgeExpiredDocuments as any).mockResolvedValue(5);

      const result = await resolver.purgeExpiredDocuments();
      expect(result).toEqual(5);
      expect(service.purgeExpiredDocuments).toHaveBeenCalled();
    });
  });

  describe('syncDocumentLinks', () => {
    it('should sync document links', async () => {
      setupAssertCanEdit();
      (service.syncDocumentLinks as any).mockResolvedValue(true);
      (prisma.document.findUnique as any).mockResolvedValue({
        id: 'd1',
        projectId: 'p1',
        project: { organizationId: 'org1' },
      });

      const result = await resolver.syncDocumentLinks('d1', 'p1', ['d2'], {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.syncDocumentLinks).toHaveBeenCalledWith('d1', 'p1', [
        'd2',
      ]);
    });
  });

  describe('documentGraph', () => {
    it('should return document graph', async () => {
      const graph = { nodes: [], edges: [] };
      (service.getDocumentGraph as any).mockResolvedValue(graph);

      const result = await resolver.documentGraph('org1', 'p1');
      expect(result).toEqual(graph);
      expect(service.getDocumentGraph).toHaveBeenCalledWith('p1', 'org1');
    });
  });

  describe('documentBacklinks', () => {
    it('should return backlinks', async () => {
      setupAssertCanEdit();
      const links = [{ id: 's1' }];
      (service.getDocumentBacklinks as any).mockResolvedValue(links);

      const result = await resolver.documentBacklinks('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(links);
      expect(service.getDocumentBacklinks).toHaveBeenCalledWith('d1');
    });
  });

  describe('documentOutgoingLinks', () => {
    it('should return outgoing links', async () => {
      setupAssertCanEdit();
      const links = [{ id: 't1' }];
      (service.getDocumentOutgoingLinks as any).mockResolvedValue(links);

      const result = await resolver.documentOutgoingLinks('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(links);
      expect(service.getDocumentOutgoingLinks).toHaveBeenCalledWith('d1');
    });
  });

  describe('moveDocument', () => {
    it('should move document to a folder', async () => {
      setupAssertCanEdit();
      const expected = { id: 'd1', folderId: 'f1' };
      (service.updateDocument as any).mockResolvedValue(expected);

      const result = await resolver.moveDocument('d1', 'f1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(expected);
      expect(service.updateDocument).toHaveBeenCalledWith({
        where: { id: 'd1' },
        data: { folderId: 'f1' },
      });
    });
  });

  describe('revokeShareLink', () => {
    it('should revoke share link', async () => {
      setupAssertCanEdit();
      (service.revokeShareLink as any).mockResolvedValue(true);

      const result = await resolver.revokeShareLink('d1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.revokeShareLink).toHaveBeenCalledWith('d1');
    });
  });
});
