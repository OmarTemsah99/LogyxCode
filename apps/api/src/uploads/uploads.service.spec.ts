import { Test, TestingModule } from '@nestjs/testing';
import { UploadsService } from './uploads.service.js';
import { PrismaService } from '../prisma.service.js';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UploadContext, UploadType } from '@prisma/client';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn().mockReturnValue({
    storage: {
      from: jest.fn().mockReturnThis(),
      createSignedUploadUrl: jest.fn(),
      remove: jest.fn(),
      getPublicUrl: jest.fn(),
    },
  }),
}));

import { createClient } from '@supabase/supabase-js';

describe('UploadsService', () => {
  let service: UploadsService;
  let prisma: PrismaService;
  let supabaseMock: any;

  const mockPrisma = {
    upload: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    member: {
      findUnique: jest.fn(),
    },
    document: {
      findUnique: jest.fn(),
    },
    kanbanTicket: {
      findUnique: jest.fn(),
    },
    project: {
      findUnique: jest.fn(),
    },
    ticketAttachment: {
      create: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    process.env.PROJECT_URL = 'http://localhost';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';

    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UploadsService>(UploadsService);
    prisma = module.get<PrismaService>(PrismaService);
    supabaseMock = (createClient as jest.Mock).mock.results[0].value;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getPresignedUploadUrl', () => {
    it('should throw BadRequestException if context requires valid mime type but receives an invalid one', async () => {
      const input = {
        filename: 'test.exe',
        mimeType: 'application/x-msdownload',
        size: 1000,
        context: UploadContext.EDITOR_INLINE,
        organizationId: 'org1',
      };
      await expect(
        service.getPresignedUploadUrl('user1', input),
      ).rejects.toThrow(BadRequestException);
    });

    it('should generate a presigned url and create an upload record for EDITOR_INLINE', async () => {
      const input = {
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 1000,
        context: UploadContext.EDITOR_INLINE,
        organizationId: 'org1',
      };

      mockPrisma.member.findUnique.mockResolvedValue({ id: 'member1' });
      supabaseMock.storage.from().createSignedUploadUrl.mockResolvedValue({
        data: {
          signedUrl: 'http://upload-url',
          path: 'org1/uuid.jpg',
          token: 'token',
        },
        error: null,
      });
      mockPrisma.upload.create.mockResolvedValue({ id: 'u1' });

      const result = await service.getPresignedUploadUrl('user1', input);
      expect(result.uploadUrl).toBe('http://upload-url');
    });
  });

  describe('confirmUpload', () => {
    it('should confirm an upload by setting status to COMPLETED', async () => {
      mockPrisma.upload.findUnique.mockResolvedValue({
        id: 'u1',
        uploaderId: 'user1',
        uploadedBy: 'user1',
        bucket: 'editor-uploads',
        path: 'test.jpg',
      });
      supabaseMock.storage.from().getPublicUrl.mockReturnValue({
        data: { publicUrl: 'http://public-url' },
      });
      mockPrisma.upload.update.mockResolvedValue({
        id: 'u1',
        status: 'COMPLETED',
      });

      const result = await service.confirmUpload('user1', {
        key: 'user1/test.jpg',
        context: UploadContext.EDITOR_INLINE,
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 100,
      });
      expect(result.id).toBe('u1');
    });

    it('should throw ForbiddenException if uploaderId does not match', async () => {
      mockPrisma.upload.findUnique.mockResolvedValue({
        id: 'u1',
        uploaderId: 'user1',
        uploadedBy: 'user1',
        bucket: 'editor-uploads',
        path: 'test.jpg',
      });
      await expect(
        service.confirmUpload('user1', {
          key: 'user2/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('deleteUpload', () => {
    it('should delete upload from storage and database', async () => {
      mockPrisma.upload.findUnique.mockResolvedValue({
        id: 'u1',
        uploaderId: 'user1',
        uploadedBy: 'user1',
        bucket: 'editor-uploads',
        path: 'test.jpg',
      });
      supabaseMock.storage.from().remove.mockResolvedValue({ error: null });
      mockPrisma.upload.update.mockResolvedValue({
        id: 'u1',
        deletedAt: new Date(),
      });

      const result = await service.deleteUpload('user1', 'u1');
      expect(result).toBe(true);
      expect(mockPrisma.upload.update).toHaveBeenCalled();
    });
  });

  describe('purgeExpiredUploads', () => {
    it('should purge expired pending uploads', async () => {
      const expiredUploads = [
        {
          id: 'u1',
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
        },
      ];
      mockPrisma.upload.findMany.mockResolvedValue(expiredUploads);
      supabaseMock.storage.from().remove.mockResolvedValue({ error: null });
      mockPrisma.upload.deleteMany.mockResolvedValue({ count: 1 });

      const result = await service.purgeExpiredUploads();
      expect(result).toBe(1);
      expect(supabaseMock.storage.from().remove).toHaveBeenCalled();
    });
  });
});
