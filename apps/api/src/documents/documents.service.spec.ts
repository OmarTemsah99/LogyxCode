import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsService } from './documents.service.js';
import { PrismaService } from '../prisma.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('DocumentsService', () => {
  let service: DocumentsService;
  let prisma: PrismaService;

  const mockPrisma = {
    document: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockNotificationService = {
    createNotification: jest.fn(),
  };

  beforeEach(async () => {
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

      const result = await service.documents({ projectId: 'p1' });
      expect(result).toEqual(docs);
    });
  });

  describe('createDocument', () => {
    it('should create a new document and notify members', async () => {
      const data = { name: 'New Doc', projectId: 'p1', authorId: 'u1' };
      const doc = { id: 'd1', ...data };
      (prisma.document.create as any).mockResolvedValue(doc);

      // For notifyDocumentMembers
      (prisma.project as any) = { findUnique: jest.fn().mockResolvedValue({ organizationId: 'org1' }) };
      (prisma.member as any) = { findMany: jest.fn().mockResolvedValue([{ userId: 'u2' }]) };

      const result = await service.createDocument(data as any, 'u1');
      expect(result).toEqual(doc);
      expect(prisma.document.create).toHaveBeenCalled();
      expect(mockNotificationService.createNotification).toHaveBeenCalled();
    });
  });

  describe('syncDocumentBlocks', () => {
    it('should throw an error if the transaction fails', async () => {
      (prisma.$transaction as any).mockRejectedValue(new Error('Transaction failed'));

      await expect(service.syncDocumentBlocks('d1', 'u1', 1, [])).rejects.toThrow('Transaction failed');
    });
  });

  describe('deleteDocument', () => {
    it('should soft delete a document', async () => {
      const doc = { id: 'd1', deletedAt: new Date() };
      (prisma.document.update as any).mockResolvedValue(doc);

      // Avoid notify mocking crash
      (prisma.project as any) = { findUnique: jest.fn().mockResolvedValue(null) };

      const result = await service.deleteDocument({ id: 'd1' });
      expect(result).toEqual(doc);
      expect(prisma.document.update).toHaveBeenCalled();
    });
  });

  describe('share functionality', () => {
    it('generateShareLink should generate a public url', async () => {
      (prisma.document.findUnique as any).mockResolvedValue({ shareToken: null });
      (prisma.document.update as any).mockResolvedValue({});

      const url = await service.generateShareLink('d1');
      expect(url).toContain('/share/');
      expect(prisma.document.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'd1' },
        data: expect.objectContaining({ isPublic: true })
      }));
    });

    it('publicDocument should return document if found', async () => {
      const doc = { id: 'd1', isPublic: true };
      (prisma.document.findFirst as any).mockResolvedValue(doc);

      const result = await service.publicDocument('token');
      expect(result).toEqual(doc);
    });
  });
});
