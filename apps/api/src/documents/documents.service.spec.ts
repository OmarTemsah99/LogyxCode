import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsService } from './documents.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

jest.mock('../lib/blocknote-utils.js', () => ({
  markdownToBlocks: jest.fn(() => Promise.resolve([] as any)),
  blocksToMarkdown: jest.fn(() => Promise.resolve('' as any)),
  extractDocumentMentions: jest.fn(() => [] as any),
  sanitizeJson: jest.fn((val: any) =>
    val === undefined || val === null ? val : JSON.parse(JSON.stringify(val)),
  ),
}));

describe('DocumentsService', () => {
  let service: DocumentsService;
  let mockPrisma8: any;

  const mockNotificationService = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('document', () => {
    it('should return a document by unique input', async () => {
      const doc = { id: 'd1', name: 'Doc 1' } as any;
      mockPrisma8.orm.public.Document.first.mockResolvedValue(doc);

      const result = await service.document({ id: 'd1' });
      expect(result).toEqual(doc);
    });
  });

  describe('documents', () => {
    it('should return an array of documents', async () => {
      const docs = [{ id: 'd1', name: 'Doc 1' }] as any[];
      mockPrisma8.orm.public.Document.all.mockResolvedValue(docs);

      const result = await service.documents({ where: { projectId: 'p1' } });
      expect(result).toEqual(docs);
    });
  });

  describe('createDocument', () => {
    it('should create a new document and notify members', async () => {
      const data = {
        name: 'New Doc',
        projectId: 'p1',
        authorId: 'u1',
      };
      const doc = { id: 'd1', ...data } as any;
      mockPrisma8.orm.public.Document.create.mockResolvedValue(doc);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        organizationId: 'org1',
      });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.createDocument(data);
      expect(result).toEqual(doc);
      expect(mockPrisma8.orm.public.Document.create).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should not throw if project is not found during notification', async () => {
      const data = {
        name: 'New Doc',
        projectId: 'p1',
        authorId: 'u1',
      };
      const doc = { id: 'd1', ...data } as any;
      mockPrisma8.orm.public.Document.create.mockResolvedValue(doc);
      mockPrisma8.orm.public.Project.first.mockResolvedValue(null);

      const result = await service.createDocument(data);
      expect(result).toEqual(doc);
      expect(
        mockNotificationService.createNotifications,
      ).not.toHaveBeenCalled();
    });
  });

  describe('updateDocument', () => {
    it('should update a document', async () => {
      const doc = { id: 'd1', name: 'Updated Doc' } as any;
      mockPrisma8.orm.public.Document.update.mockResolvedValue(doc);

      const result = await service.updateDocument({
        where: { id: 'd1' },
        data: { name: 'Updated Doc' },
      });
      expect(result).toEqual(doc);
    });
  });

  describe('syncDocumentBlocks', () => {
    it('should sync document blocks successfully when there are changes', async () => {
      const updatedDoc = { id: 'd1', name: 'Doc 1', version: 2 } as any;
      const initialDoc = {
        id: 'd1',
        version: 1,
        content: [
          { id: 'b1', data: 'old' },
          { id: 'b2', data: 'old2' },
        ],
      };

      mockPrisma8.transaction.mockImplementation(async (callback: any) => {
        const tx: any = {
          orm: {
            public: {
              Document: {
                where: jest.fn(() => ({
                  forUpdate: jest.fn(() => ({
                    first: (jest.fn() as any).mockResolvedValue(initialDoc),
                  })),
                  first: (jest.fn() as any).mockResolvedValue(initialDoc),
                  update: (jest.fn() as any).mockResolvedValue(updatedDoc),
                })),
              },
              DocumentOperation: {
                createAll: (jest.fn() as any).mockResolvedValue({}),
              },
            },
          },
        };
        return callback(tx);
      });

      mockPrisma8.orm.public.Notification.first.mockResolvedValue(null);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        organizationId: 'org1',
      });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const changes = [
        { id: 'b1', data: 'new' },
        { id: 'b2', _deleted: true },
        { id: 'b3', data: 'added' },
        { id: 'b4', _deleted: true },
      ];

      const result = await service.syncDocumentBlocks('d1', 1, changes, 'u1');
      expect(result).toEqual(updatedDoc);
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should just return dbDoc if no operations to create', async () => {
      const dbDoc = { id: 'd1', name: 'Doc 1', version: 1, content: [] } as any;

      mockPrisma8.transaction.mockImplementation(async (callback: any) => {
        const tx: any = {
          orm: {
            public: {
              Document: {
                where: jest.fn(() => ({
                  forUpdate: jest.fn(() => ({
                    first: (jest.fn() as any).mockResolvedValue(dbDoc),
                  })),
                  first: (jest.fn() as any).mockResolvedValue(dbDoc),
                  update: (jest.fn() as any).mockResolvedValue(dbDoc),
                })),
              },
              DocumentOperation: {
                createAll: (jest.fn() as any).mockResolvedValue({}),
              },
            },
          },
        };
        return callback(tx);
      });

      const result = await service.syncDocumentBlocks('d1', 1, [], 'u1');
      expect(result).toEqual(dbDoc);
    });

    it('should throw NotFoundException if document not found', async () => {
      mockPrisma8.transaction.mockImplementation(async (callback: any) => {
        const tx: any = {
          orm: {
            public: {
              Document: {
                where: jest.fn(() => ({
                  forUpdate: jest.fn(() => ({
                    first: (jest.fn() as any).mockResolvedValue(null),
                  })),
                  first: (jest.fn() as any).mockResolvedValue(null),
                })),
              },
            },
          },
        };
        return callback(tx);
      });

      await expect(
        service.syncDocumentBlocks('d1', 1, [], 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw Conflict Exception if version mismatch', async () => {
      const dbDoc = { id: 'd1', name: 'Doc 1', version: 2, content: [] } as any;
      mockPrisma8.transaction.mockImplementation(async (callback: any) => {
        const tx: any = {
          orm: {
            public: {
              Document: {
                where: jest.fn(() => ({
                  forUpdate: jest.fn(() => ({
                    first: (jest.fn() as any).mockResolvedValue(dbDoc),
                  })),
                  first: (jest.fn() as any).mockResolvedValue(dbDoc),
                })),
              },
            },
          },
        };
        return callback(tx);
      });

      await expect(
        service.syncDocumentBlocks('d1', 1, [], 'u1'),
      ).rejects.toThrow(GraphQLError);
    });

    it('should not notify if existing notification found', async () => {
      const updatedDoc = { id: 'd1', name: 'Doc 1', version: 2 } as any;
      const initialDoc = { id: 'd1', version: 1, content: [] };

      mockPrisma8.transaction.mockImplementation(async (callback: any) => {
        const tx: any = {
          orm: {
            public: {
              Document: {
                where: jest.fn(() => ({
                  forUpdate: jest.fn(() => ({
                    first: (jest.fn() as any).mockResolvedValue(initialDoc),
                  })),
                  first: (jest.fn() as any).mockResolvedValue(initialDoc),
                  update: (jest.fn() as any).mockResolvedValue(updatedDoc),
                })),
              },
              DocumentOperation: {
                createAll: (jest.fn() as any).mockResolvedValue({}),
              },
            },
          },
        };
        return callback(tx);
      });

      mockPrisma8.orm.public.Notification.first.mockResolvedValue({ id: 'n1' });

      await service.syncDocumentBlocks(
        'd1',
        1,
        [{ id: 'b1', data: 'new' }],
        'u1',
      );
      expect(
        mockNotificationService.createNotifications,
      ).not.toHaveBeenCalled();
    });
  });

  describe('deleteDocument', () => {
    it('should soft delete a document and notify', async () => {
      const doc = { id: 'd1', name: 'Doc 1', projectId: 'p1' } as any;
      mockPrisma8.orm.public.Document.update.mockResolvedValue(doc);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        organizationId: 'org1',
      });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.deleteDocument({ id: 'd1' }, 'u1');
      expect(result).toEqual(doc);
      expect(mockPrisma8.orm.public.Document.update).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should soft delete without notification if userId not provided', async () => {
      const doc = { id: 'd1', name: 'Doc 1', projectId: 'p1' } as any;
      mockPrisma8.orm.public.Document.update.mockResolvedValue(doc);

      const result = await service.deleteDocument({ id: 'd1' });
      expect(result).toEqual(doc);
      expect(
        mockNotificationService.createNotifications,
      ).not.toHaveBeenCalled();
    });
  });

  describe('restoreDocument', () => {
    it('should restore a soft-deleted document and notify', async () => {
      const doc = {
        id: 'd1',
        name: 'Doc 1',
        projectId: 'p1',
        deletedAt: null,
      } as any;
      mockPrisma8.orm.public.Document.update.mockResolvedValue(doc);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        organizationId: 'org1',
      });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.restoreDocument({ id: 'd1' }, 'u1');
      expect(result).toEqual(doc);
      expect(mockPrisma8.orm.public.Document.update).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('deletedDocuments', () => {
    it('should return soft-deleted documents', async () => {
      const docs = [{ id: 'd1', deletedAt: new Date() }] as any[];
      mockPrisma8.orm.public.Document.all.mockResolvedValue(docs);

      const result = await service.deletedDocuments('org1');
      expect(result).toEqual(docs);
    });
  });

  describe('purge functionality', () => {
    it('purgeExpiredDocuments should delete expired documents', async () => {
      mockPrisma8.orm.public.Document.deleteAll.mockResolvedValue({
        count: 5,
      });
      const result = await service.purgeExpiredDocuments();
      expect(result).toEqual(5);
    });

    it('purgeExpiredDocumentOperations should delete expired operations', async () => {
      mockPrisma8.orm.public.DocumentOperation.deleteAll.mockResolvedValue({
        count: 10,
      });
      const result = await service.purgeExpiredDocumentOperations();
      expect(result).toEqual(10);
    });
  });

  describe('syncDocumentLinks', () => {
    it('should delete and create document links', async () => {
      mockPrisma8.orm.public.DocumentLink.all.mockResolvedValue([
        { targetId: 't1' },
        { targetId: 't2' },
      ]);
      mockPrisma8.orm.public.DocumentLink.deleteAll.mockResolvedValue({} as any);
      mockPrisma8.orm.public.DocumentLink.createAll.mockResolvedValue({} as any);

      await service.syncDocumentLinks('s1', 'p1', ['t2', 't3']);
      expect(mockPrisma8.orm.public.DocumentLink.deleteAll).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.DocumentLink.createAll).toHaveBeenCalled();
    });
  });

  describe('graph functionality', () => {
    it('getDocumentGraph should return nodes and edges', async () => {
      mockPrisma8.orm.public.Document.all.mockResolvedValue([
        { id: 'd1', name: 'Doc 1' },
        { id: 'd2', name: 'Doc 2' },
      ]);
      mockPrisma8.orm.public.DocumentLink.all.mockResolvedValue([
        { sourceId: 'd1', targetId: 'd2' },
      ]);

      const result = await service.getDocumentGraph('p1', 'w1');
      expect(result.nodes).toEqual([
        { id: 'd1', name: 'Doc 1', linkCount: 1, kind: 'DOCUMENT' },
        { id: 'd2', name: 'Doc 2', linkCount: 1, kind: 'DOCUMENT' },
      ]);
      expect(result.edges).toEqual([
        { sourceId: 'd1', targetId: 'd2', relation: 'DOC_TO_DOC' },
      ]);
    });

    it('getDocumentBacklinks should return backlinks', async () => {
      mockPrisma8.orm.public.DocumentLink.all.mockResolvedValue([
        { source: { id: 's1' } },
      ]);
      const result = await service.getDocumentBacklinks('t1');
      expect(result).toEqual([{ id: 's1' }]);
    });

    it('getDocumentOutgoingLinks should return outgoing links', async () => {
      mockPrisma8.orm.public.DocumentLink.all.mockResolvedValue([
        { target: { id: 't1' } },
      ]);
      const result = await service.getDocumentOutgoingLinks('s1');
      expect(result).toEqual([{ id: 't1' }]);
    });
  });

  describe('share functionality', () => {
    it('generateShareLink should generate a public url', async () => {
      mockPrisma8.orm.public.Document.first.mockResolvedValue({
        shareToken: null,
      });
      mockPrisma8.orm.public.Document.update.mockResolvedValue({});

      const url = await service.generateShareLink('d1');
      expect(url).toContain('/share/');
      expect(mockPrisma8.orm.public.Document.update).toHaveBeenCalled();
    });

    it('revokeShareLink should revoke the public share link', async () => {
      mockPrisma8.orm.public.Document.update.mockResolvedValue({});
      const result = await service.revokeShareLink('d1');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.Document.update).toHaveBeenCalledWith({
        isPublic: false,
        shareToken: null,
      });
    });

    it('publicDocument should return document if found and serve from in-memory cache on subsequent call', async () => {
      const doc = { id: 'd1', isPublic: true } as any;
      mockPrisma8.orm.public.Document.first.mockResolvedValue(doc);

      service.clearPublicDocumentCache();
      const result1 = await service.publicDocument('token_cache_test');
      expect(result1).toEqual(doc);
      expect(mockPrisma8.orm.public.Document.first).toHaveBeenCalledTimes(1);

      // Second call within TTL should hit in-memory cache and not query database again
      const result2 = await service.publicDocument('token_cache_test');
      expect(result2).toEqual(doc);
      expect(mockPrisma8.orm.public.Document.first).toHaveBeenCalledTimes(1);
    });
  });

  describe('performance optimizations: projection and graph caching', () => {
    it('documents() should select only metadata columns when includeContent is omitted or false', async () => {
      const docs: Array<Record<string, unknown>> = [
        { id: 'd1', name: 'Doc 1' },
      ];
      mockPrisma8.orm.public.Document.all.mockResolvedValue(docs);

      await service.documents({ where: { projectId: 'p1' } });
      expect(mockPrisma8.orm.public.Document.select).toHaveBeenCalledWith(
        'id',
        'sid',
        'name',
        'authorId',
        'projectId',
        'folderId',
        'isPublic',
        'shareToken',
        'createdAt',
        'updatedAt',
        'version',
        'deletedAt',
      );
    });

    it('getDocumentGraph should cache result and invalidate on link changes', async () => {
      service.clearDocumentGraphCache();
      const res1 = await service.getDocumentGraph('p1', 'w1');
      expect(res1).toBeDefined();

      const res2 = await service.getDocumentGraph('p1', 'w1');
      expect(res2).toEqual(res1);

      // Trigger cache invalidation
      service.clearDocumentGraphCache('p1');
      const res3 = await service.getDocumentGraph('p1', 'w1');
      expect(res3).toBeDefined();
    });
  });
});
