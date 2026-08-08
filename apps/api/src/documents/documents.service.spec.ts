import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsService } from './documents.service.js';
import { PrismaService } from '../prisma.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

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
  let prisma: PrismaService;

  const mockPrisma = createPrismaMock();

  const mockNotificationService = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('document', () => {
    it('should return a document by unique input', async () => {
      const doc = { id: 'd1', name: 'Doc 1' } as any;
      (prisma.document.findFirst as any).mockResolvedValue(doc);

      const result = await service.document({ id: 'd1' });
      expect(result).toEqual(doc);
    });
  });

  describe('documents', () => {
    it('should return an array of documents', async () => {
      const docs = [{ id: 'd1', name: 'Doc 1' }] as any[];
      (prisma.document.findMany as any).mockResolvedValue(docs);

      const result = await service.documents({ where: { projectId: 'p1' } });
      expect(result).toEqual(docs);
    });
  });

  describe('createDocument', () => {
    it('should create a new document and notify members', async () => {
      const data: Prisma.DocumentUncheckedCreateInput = {
        name: 'New Doc',
        projectId: 'p1',
        authorId: 'u1',
      };
      const doc = { id: 'd1', ...data } as any;
      (prisma.document.create as any).mockResolvedValue(doc);

      (prisma.project.findUnique as any).mockResolvedValue({
        organizationId: 'org1',
      });
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.createDocument(data);
      expect(result).toEqual(doc);
      expect(prisma.document.create).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should not throw if project is not found during notification', async () => {
      const data: Prisma.DocumentUncheckedCreateInput = {
        name: 'New Doc',
        projectId: 'p1',
        authorId: 'u1',
      };
      const doc = { id: 'd1', ...data } as any;
      (prisma.document.create as any).mockResolvedValue(doc);

      (prisma.project.findUnique as any).mockResolvedValue(null);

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
      (prisma.document.update as any).mockResolvedValue(doc);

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

      (prisma.$transaction as any).mockImplementation(async (callback: any) => {
        const tx: any = {
          $queryRaw: (jest.fn() as any).mockResolvedValue([
            {
              id: 'd1',
              version: 1,
              content: [
                { id: 'b1', data: 'old' },
                { id: 'b2', data: 'old2' },
              ],
            },
          ]),
          documentOperation: {
            createMany: (jest.fn() as any).mockResolvedValue({}),
          },
          document: {
            update: (jest.fn() as any).mockResolvedValue(updatedDoc),
          },
        };
        return callback(tx);
      });

      (prisma.notification.findFirst as any).mockResolvedValue(null);
      (prisma.project.findUnique as any).mockResolvedValue({
        organizationId: 'org1',
      });
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const changes = [
        { id: 'b1', data: 'new' }, // update
        { id: 'b2', _deleted: true }, // delete
        { id: 'b3', data: 'added' }, // create
        { id: 'b4', _deleted: true }, // ignore (not found and deleted)
      ];

      const result = await service.syncDocumentBlocks('d1', 1, changes, 'u1');
      expect(result).toEqual(updatedDoc);
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should just return dbDoc if no operations to create', async () => {
      const dbDoc = { id: 'd1', name: 'Doc 1', version: 1, content: [] } as any;

      (prisma.$transaction as any).mockImplementation(async (callback: any) => {
        const tx: any = {
          $queryRaw: (jest.fn() as any).mockResolvedValue([dbDoc]),
          documentOperation: {
            createMany: (jest.fn() as any).mockResolvedValue({}),
          },
          document: { update: (jest.fn() as any).mockResolvedValue(dbDoc) },
        };
        return callback(tx);
      });

      const result = await service.syncDocumentBlocks('d1', 1, [], 'u1');
      expect(result).toEqual(dbDoc);
    });

    it('should throw NotFoundException if document not found', async () => {
      (prisma.$transaction as any).mockImplementation(async (callback: any) => {
        const tx: any = {
          $queryRaw: (jest.fn() as any).mockResolvedValue([]),
        };
        return callback(tx);
      });

      await expect(
        service.syncDocumentBlocks('d1', 1, [], 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw Conflict Exception if version mismatch', async () => {
      const dbDoc = { id: 'd1', name: 'Doc 1', version: 2, content: [] } as any;
      (prisma.$transaction as any).mockImplementation(async (callback: any) => {
        const tx: any = {
          $queryRaw: (jest.fn() as any).mockResolvedValue([dbDoc]),
        };
        return callback(tx);
      });

      await expect(
        service.syncDocumentBlocks('d1', 1, [], 'u1'),
      ).rejects.toThrow(GraphQLError);
    });

    it('should not notify if existing notification found', async () => {
      const updatedDoc = { id: 'd1', name: 'Doc 1', version: 2 } as any;

      (prisma.$transaction as any).mockImplementation(async (callback: any) => {
        const tx: any = {
          $queryRaw: jest
            .fn()
            .mockImplementation(() =>
              Promise.resolve([{ id: 'd1', version: 1, content: [] }]),
            ),
          documentOperation: {
            createMany: (jest.fn() as any).mockResolvedValue({}),
          },
          document: {
            update: (jest.fn() as any).mockResolvedValue(updatedDoc),
          },
        };
        return callback(tx);
      });

      (prisma.notification.findFirst as any).mockResolvedValue({ id: 'n1' });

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
      (prisma.document.update as any).mockResolvedValue(doc);

      (prisma.project.findUnique as any).mockResolvedValue({
        organizationId: 'org1',
      });
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.deleteDocument({ id: 'd1' }, 'u1');
      expect(result).toEqual(doc);
      expect(prisma.document.update).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should soft delete without notification if userId not provided', async () => {
      const doc = { id: 'd1', name: 'Doc 1', projectId: 'p1' } as any;
      (prisma.document.update as any).mockResolvedValue(doc);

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
      (prisma.document.update as any).mockResolvedValue(doc);

      (prisma.project.findUnique as any).mockResolvedValue({
        organizationId: 'org1',
      });
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.restoreDocument({ id: 'd1' }, 'u1');
      expect(result).toEqual(doc);
      expect(prisma.document.update).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('deletedDocuments', () => {
    it('should return soft-deleted documents', async () => {
      const docs = [{ id: 'd1', deletedAt: new Date() }] as any[];
      (prisma.document.findMany as any).mockResolvedValue(docs);

      const result = await service.deletedDocuments('org1');
      expect(result).toEqual(docs);
    });
  });

  describe('purge functionality', () => {
    it('purgeExpiredDocuments should delete expired documents', async () => {
      (prisma.document.deleteMany as any).mockResolvedValue({
        count: 5,
      } as any);
      const result = await service.purgeExpiredDocuments();
      expect(result).toEqual(5);
    });

    it('purgeExpiredDocumentOperations should delete expired operations', async () => {
      (prisma.documentOperation.deleteMany as any).mockResolvedValue({
        count: 10,
      } as any);
      const result = await service.purgeExpiredDocumentOperations();
      expect(result).toEqual(10);
    });
  });

  describe('syncDocumentLinks', () => {
    it('should delete and create document links', async () => {
      (prisma.documentLink.findMany as any).mockResolvedValue([
        { targetId: 't1' },
        { targetId: 't2' },
      ]);
      (prisma.documentLink.deleteMany as any).mockResolvedValue({} as any);
      (prisma.documentLink.createMany as any).mockResolvedValue({} as any);

      await service.syncDocumentLinks('s1', 'p1', ['t2', 't3']);
      expect(prisma.documentLink.deleteMany).toHaveBeenCalledWith({
        where: { sourceId: 's1', targetId: { in: ['t1'] } },
      });
      expect(prisma.documentLink.createMany).toHaveBeenCalledWith({
        data: [{ sourceId: 's1', targetId: 't3', projectId: 'p1' }],
        skipDuplicates: true,
      });
    });
  });

  describe('graph functionality', () => {
    it('getDocumentGraph should return nodes and edges', async () => {
      (prisma.document.findMany as any).mockResolvedValue([
        { id: 'd1', name: 'Doc 1' },
        { id: 'd2', name: 'Doc 2' },
      ]);
      (prisma.documentLink.findMany as any).mockResolvedValue([
        { sourceId: 'd1', targetId: 'd2' },
      ]);

      const result = await service.getDocumentGraph('p1', 'w1');
      expect(result.nodes).toEqual([
        { id: 'd1', name: 'Doc 1', linkCount: 1 },
        { id: 'd2', name: 'Doc 2', linkCount: 1 },
      ]);
      expect(result.edges).toEqual([{ sourceId: 'd1', targetId: 'd2' }]);
    });

    it('getDocumentBacklinks should return backlinks', async () => {
      (prisma.documentLink.findMany as any).mockResolvedValue([
        { source: { id: 's1' } },
      ]);
      const result = await service.getDocumentBacklinks('t1');
      expect(result).toEqual([{ id: 's1' }]);
    });

    it('getDocumentOutgoingLinks should return outgoing links', async () => {
      (prisma.documentLink.findMany as any).mockResolvedValue([
        { target: { id: 't1' } },
      ]);
      const result = await service.getDocumentOutgoingLinks('s1');
      expect(result).toEqual([{ id: 't1' }]);
    });
  });

  describe('share functionality', () => {
    it('generateShareLink should generate a public url', async () => {
      (prisma.document.findUnique as any).mockResolvedValue({
        shareToken: null,
      });
      (prisma.document.update as any).mockResolvedValue({});

      const url = await service.generateShareLink('d1');
      expect(url).toContain('/share/');
      expect(prisma.document.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'd1' },
          data: expect.objectContaining({ isPublic: true }),
        }),
      );
    });

    it('revokeShareLink should revoke the public share link', async () => {
      (prisma.document.update as any).mockResolvedValue({});
      const result = await service.revokeShareLink('d1');
      expect(result).toBe(true);
      expect(prisma.document.update).toHaveBeenCalledWith({
        where: { id: 'd1' },
        data: { isPublic: false, shareToken: null },
      });
    });

    it('publicDocument should return document if found', async () => {
      const doc = { id: 'd1', isPublic: true } as any;
      (prisma.document.findFirst as any).mockResolvedValue(doc);

      const result = await service.publicDocument('token');
      expect(result).toEqual(doc);
    });
  });
});
