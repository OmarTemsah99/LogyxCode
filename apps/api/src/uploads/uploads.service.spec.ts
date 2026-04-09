import { Test, TestingModule } from '@nestjs/testing';
import { UploadsService } from './uploads.service.js';
import { PrismaService } from '../prisma.service.js';
import { UploadContext } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Mock Supabase
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    storage: {
      from: jest.fn(() => ({
        createSignedUploadUrl: jest.fn(),
        getPublicUrl: jest.fn(),
        remove: jest.fn(),
      })),
    },
  })),
}));

describe('UploadsService', () => {
  let service: UploadsService;
  let prisma: PrismaService;

  const mockPrisma = {
    upload: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    process.env.PROJECT_URL = 'http://localhost:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock_key';
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UploadsService>(UploadsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getPresignedUploadUrl', () => {
    it('should throw BadRequestException for invalid mime type in restricted context', async () => {
      const input = {
        filename: 'test.exe',
        mimeType: 'application/x-msdownload',
        size: 1024,
        context: UploadContext.USER_AVATAR,
      };
      await expect(
        service.getPresignedUploadUrl('user1', input),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('documentAttachments', () => {
    it('should call prisma.upload.findMany with correct arguments', async () => {
      const documentId = 'doc1';
      await service.documentAttachments(documentId);
      expect(prisma.upload.findMany).toHaveBeenCalledWith({
        where: {
          documentId,
          context: UploadContext.DOCUMENT_ATTACHMENT,
          deletedAt: null,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });
    });
  });
});
