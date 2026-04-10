import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsService } from './documents.service.js';
import { PrismaService } from '../prisma.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { Document, Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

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
      const doc = { id: 'd1', name: 'Doc 1' };
      (prisma.document.findFirst as any).mockResolvedValue(doc);

      const result = await service.document({ id: 'd1' });
      expect(result).toEqual(doc);
    });
  });

  describe('documents', () => {
    it('should return an array of documents', async () => {
      const docs = [{ id: 'd1', name: 'Doc 1' }];
      (prisma.document.findMany as any).mockResolvedValue(docs);

      const result = await service.documents({ where: { projectId: 'p1' } });
      expect(result).toEqual(docs);
    });
  });

  describe('createDocument', () => {
    it('should create a new document and notify members', async () => {
      const data = { name: 'New Doc', projectId: 'p1', authorId: 'u1' };
      const doc = { id: 'd1', ...data };
      (prisma.document.create as any).mockResolvedValue(doc);

      // For notifyDocumentMembers
      (prisma.project.findUnique as any).mockResolvedValue({
        organizationId: 'org1',
      });
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.createDocument(data as Prisma.DocumentUncheckedCreateInput);
      expect(result).toEqual(doc);
      expect(prisma.document.create).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('syncDocumentBlocks', () => {
    it('should throw an error if the transaction fails', async () => {
      (prisma.$transaction as any).mockRejectedValue(
        new Error('Transaction failed'),
      );

      await expect(
        service.syncDocumentBlocks('d1', 1, [], 'u1'),
      ).rejects.toThrow('Transaction failed');
    });
  });

  describe('deleteDocument', () => {
    it('should soft delete a document', async () => {
      const doc = { id: 'd1', deletedAt: new Date() };
      (prisma.document.update as any).mockResolvedValue(doc);

      // Avoid notify mocking crash
      (prisma.project.findUnique as any).mockResolvedValue(null);

      const result = await service.deleteDocument({ id: 'd1' });
      expect(result).toEqual(doc);
      expect(prisma.document.update).toHaveBeenCalled();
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

    it('publicDocument should return document if found', async () => {
      const doc = { id: 'd1', isPublic: true };
      (prisma.document.findFirst as any).mockResolvedValue(doc);

      const result = await service.publicDocument('token');
      expect(result).toEqual(doc);
    });
  });
});
