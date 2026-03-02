import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DocumentsService } from './documents.service.js';
import { PrismaService } from '../prisma.service.js';

describe('DocumentsService — share functionality', () => {
  let service: DocumentsService;

  type AnyMock = jest.MockedFunction<(...args: any[]) => any>;

  type PrismaDocumentDelegateMock = {
    findUnique: AnyMock;
    update: AnyMock;
    findFirst: AnyMock;
  };

  type PrismaServiceMock = {
    document: PrismaDocumentDelegateMock;
  };

  const mockPrisma = {
    document: {
      findUnique: jest.fn() as AnyMock,
      update: jest.fn() as AnyMock,
      findFirst: jest.fn() as AnyMock,
    },
  } satisfies PrismaServiceMock;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        {
          provide: PrismaService,
          useValue: mockPrisma as unknown as PrismaService,
        },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);

    jest.clearAllMocks();
  });

  describe('generateShareLink', () => {
    it('reuses existing shareToken if present and returns URL containing it', async () => {
      const id = 'doc-1';
      const existingToken = 'existing-token';

      mockPrisma.document.findUnique.mockResolvedValue({
        shareToken: existingToken,
      });

      mockPrisma.document.update.mockResolvedValue({});

      const url = await service.generateShareLink(id);

      expect(mockPrisma.document.findUnique).toHaveBeenCalledWith({
        where: { id },
        select: { shareToken: true },
      });

      expect(mockPrisma.document.update).toHaveBeenCalledWith({
        where: { id },
        data: { isPublic: true, shareToken: existingToken },
      });

      expect(url).toContain('/share/');
      const [, tokenFromUrl] = url.split('/share/');
      expect(tokenFromUrl).toBe(existingToken);
    });

    it('generates a new shareToken when none exists and returns URL containing it', async () => {
      const id = 'doc-2';

      mockPrisma.document.findUnique.mockResolvedValue({
        shareToken: null,
      });

      let capturedUpdateArgs: any;
      mockPrisma.document.update.mockImplementation(async (args: any) => {
        capturedUpdateArgs = args;
        return {};
      });

      const url = await service.generateShareLink(id);

      expect(mockPrisma.document.findUnique).toHaveBeenCalledWith({
        where: { id },
        select: { shareToken: true },
      });

      expect(mockPrisma.document.update).toHaveBeenCalled();
      expect(capturedUpdateArgs.where).toEqual({ id });
      expect(capturedUpdateArgs.data.isPublic).toBe(true);
      expect(typeof capturedUpdateArgs.data.shareToken).toBe('string');
      expect(capturedUpdateArgs.data.shareToken).toBeTruthy();

      expect(url).toContain('/share/');
      const [, tokenFromUrl] = url.split('/share/');
      expect(tokenFromUrl).toBe(capturedUpdateArgs.data.shareToken);
    });
  });

  describe('revokeShareLink', () => {
    it('sets isPublic to false and clears shareToken', async () => {
      const id = 'doc-3';

      mockPrisma.document.update.mockResolvedValue({});

      const result = await service.revokeShareLink(id);

      expect(mockPrisma.document.update).toHaveBeenCalledWith({
        where: { id },
        data: { isPublic: false, shareToken: null },
      });

      expect(result).toBe(true);
    });
  });

  describe('publicDocument', () => {
    it('returns document when shareToken matches and document is public', async () => {
      const token = 'share-token';
      const mockDocument = { id: 'doc-4', isPublic: true, deletedAt: null };

      mockPrisma.document.findFirst.mockResolvedValue(mockDocument);

      const result = await service.publicDocument(token);

      expect(mockPrisma.document.findFirst).toHaveBeenCalledWith({
        where: { shareToken: token, isPublic: true, deletedAt: null },
        include: { author: true },
      });

      expect(result).toBe(mockDocument);
    });

    it('returns null when no matching public document is found', async () => {
      const token = 'missing-token';

      mockPrisma.document.findFirst.mockResolvedValue(null);

      const result = await service.publicDocument(token);

      expect(mockPrisma.document.findFirst).toHaveBeenCalledWith({
        where: { shareToken: token, isPublic: true, deletedAt: null },
        include: { author: true },
      });

      expect(result).toBeNull();
    });
  });
});
