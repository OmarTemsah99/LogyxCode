import { Test, TestingModule } from '@nestjs/testing';
import { UploadsService } from './uploads.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UploadContext } from '../common/enums/db-enums.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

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

describe('UploadsService', () => {
  let service: UploadsService;
  let mockPrisma8: any;
  let supabaseMock: any;

  beforeEach(async () => {
    process.env.PROJECT_URL = 'http://localhost';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';

    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<UploadsService>(UploadsService);

    // Create a mock manually instead of relying on the jest.mock which behaves differently in ESM
    supabaseMock = {
      storage: {
        from: jest.fn().mockReturnThis(),
        createSignedUploadUrl: jest.fn(),
        remove: jest.fn(),
        getPublicUrl: jest.fn(),
        download: (jest.fn() as any).mockResolvedValue({
          data: {
            arrayBuffer: (jest.fn() as any).mockResolvedValue(
              Buffer.from([0xff, 0xd8, 0xff]),
            ),
          },
          error: null,
        }),
      },
    };
    (service as any).supabase = supabaseMock;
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

      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'member1',
      });
      supabaseMock.storage.from().createSignedUploadUrl.mockResolvedValue({
        data: {
          signedUrl: 'http://upload-url',
          path: 'org1/uuid.jpg',
          token: 'token',
        },
        error: null,
      });
      mockPrisma8.orm.public.Upload.create.mockResolvedValue({ id: 'u1' });

      const result = await service.getPresignedUploadUrl('user1', input);
      expect(result.uploadUrl).toBe('http://upload-url');
    });

    it('should throw ForbiddenException if workspaceId is provided but user is not member of that workspace', async () => {
      const input = {
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 1000,
        context: UploadContext.EDITOR_INLINE,
        workspaceId: 'org1',
      };
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

      await expect(
        service.getPresignedUploadUrl('user1', input),
      ).rejects.toThrow('You are not a member of this workspace');
    });

    it('should throw ForbiddenException if quota is exceeded', async () => {
      const input = {
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 4 * 1024 * 1024, // 4MB (below 5MB image limit)
        context: UploadContext.EDITOR_INLINE,
        workspaceId: 'org1',
      };
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      mockPrisma8.orm.public.Upload.aggregate.mockResolvedValue({
        size: 197 * 1024 * 1024,
        _sum: { size: 197 * 1024 * 1024 }, // 197MB used (total 201MB > 200MB)
      });

      await expect(
        service.getPresignedUploadUrl('user1', input),
      ).rejects.toThrow('Workspace storage limit reached (200MB).');
    });
  });

  describe('confirmUpload', () => {
    it('should confirm an upload by setting status to COMPLETED', async () => {
      mockPrisma8.orm.public.Upload.create.mockResolvedValue({
        id: 'u1',
        status: 'COMPLETED',
      });
      supabaseMock.storage.from().getPublicUrl.mockReturnValue({
        data: { publicUrl: 'http://public-url' },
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

    it('should throw ForbiddenException if key prefix does not match userId', async () => {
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

    describe('with documentId context', () => {
      it('should confirm document upload if user is active member and document owner', async () => {
        mockPrisma8.orm.public.Document.first.mockResolvedValue({
          id: 'doc1',
          authorId: 'user1',
          project: { organizationId: 'o1' },
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue({
          id: 'm1',
          role: 'member',
        });
        mockPrisma8.orm.public.Upload.create.mockResolvedValue({ id: 'u1' });
        supabaseMock.storage.from().getPublicUrl.mockReturnValue({
          data: { publicUrl: 'http://public-url' },
        });

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          documentId: 'doc1',
        });
        expect(result.id).toBe('u1');
      });

      it('should confirm document upload if user is active admin even if not document owner', async () => {
        mockPrisma8.orm.public.Document.first.mockResolvedValue({
          id: 'doc1',
          authorId: 'user2',
          project: { organizationId: 'o1' },
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue({
          id: 'm1',
          role: 'admin',
        });
        mockPrisma8.orm.public.Upload.create.mockResolvedValue({ id: 'u1' });
        supabaseMock.storage.from().getPublicUrl.mockReturnValue({
          data: { publicUrl: 'http://public-url' },
        });

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          documentId: 'doc1',
        });
        expect(result.id).toBe('u1');
      });

      it('should throw ForbiddenException if user is not member of document workspace (offboarded)', async () => {
        mockPrisma8.orm.public.Document.first.mockResolvedValue({
          id: 'doc1',
          authorId: 'user1',
          project: { organizationId: 'o1' },
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            documentId: 'doc1',
          }),
        ).rejects.toThrow('You are not a member of this workspace');
      });

      it('should throw ForbiddenException if user is member but not document owner and not admin', async () => {
        mockPrisma8.orm.public.Document.first.mockResolvedValue({
          id: 'doc1',
          authorId: 'user2',
          project: { organizationId: 'o1' },
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue({
          id: 'm1',
          role: 'member',
        });

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            documentId: 'doc1',
          }),
        ).rejects.toThrow('You do not own this document');
      });

      it('should throw ForbiddenException if document does not exist', async () => {
        mockPrisma8.orm.public.Document.first.mockResolvedValue(null);

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            documentId: 'doc1',
          }),
        ).rejects.toThrow('Document not found');
      });
    });


    describe('with projectId context', () => {
      it('should confirm project upload if user is active member and project owner', async () => {
        mockPrisma8.orm.public.Project.first.mockResolvedValue({
          id: 'p1',
          authorId: 'user1',
          organizationId: 'o1',
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue({
          id: 'm1',
          role: 'member',
        });
        mockPrisma8.orm.public.Upload.create.mockResolvedValue({ id: 'u1' });
        supabaseMock.storage.from().getPublicUrl.mockReturnValue({
          data: { publicUrl: 'http://public-url' },
        });

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          projectId: 'p1',
        });
        expect(result.id).toBe('u1');
      });

      it('should confirm project upload if user is active admin even if not project owner', async () => {
        mockPrisma8.orm.public.Project.first.mockResolvedValue({
          id: 'p1',
          authorId: 'user2',
          organizationId: 'o1',
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue({
          id: 'm1',
          role: 'admin',
        });
        mockPrisma8.orm.public.Upload.create.mockResolvedValue({ id: 'u1' });
        supabaseMock.storage.from().getPublicUrl.mockReturnValue({
          data: { publicUrl: 'http://public-url' },
        });

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          projectId: 'p1',
        });
        expect(result.id).toBe('u1');
      });

      it('should throw ForbiddenException if user is not member of project workspace (offboarded)', async () => {
        mockPrisma8.orm.public.Project.first.mockResolvedValue({
          id: 'p1',
          authorId: 'user1',
          organizationId: 'o1',
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            projectId: 'p1',
          }),
        ).rejects.toThrow('You are not a member of this workspace');
      });

      it('should throw ForbiddenException if user is member but not project owner and not admin', async () => {
        mockPrisma8.orm.public.Project.first.mockResolvedValue({
          id: 'p1',
          authorId: 'user2',
          organizationId: 'o1',
        });
        mockPrisma8.orm.public.Member.first.mockResolvedValue({
          id: 'm1',
          role: 'member',
        });

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            projectId: 'p1',
          }),
        ).rejects.toThrow('You do not own this project');
      });

      it('should throw ForbiddenException if project does not exist', async () => {
        mockPrisma8.orm.public.Project.first.mockResolvedValue(null);

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            projectId: 'p1',
          }),
        ).rejects.toThrow('Project not found');
      });
    });

    describe('signature and magic bytes validation', () => {
      it('should succeed with valid PNG signature', async () => {
        (supabaseMock.storage.from().download as any).mockResolvedValue({
          data: {
            arrayBuffer: (jest.fn() as any).mockResolvedValue(
              Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            ),
          },
          error: null,
        });
        mockPrisma8.orm.public.Upload.create.mockResolvedValue({ id: 'u1' });
        supabaseMock.storage.from().getPublicUrl.mockReturnValue({
          data: { publicUrl: 'http://public-url' },
        });

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.png',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.png',
          mimeType: 'image/png',
          size: 100,
        });
        expect(result.id).toBe('u1');
      });

      it('should throw BadRequestException if JPEG magic bytes are invalid', async () => {
        (supabaseMock.storage.from().download as any).mockResolvedValue({
          data: {
            arrayBuffer: (jest.fn() as any).mockResolvedValue(
              Buffer.from([0x00, 0x00, 0x00]),
            ),
          },
          error: null,
        });

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(supabaseMock.storage.from().remove).toHaveBeenCalledWith([
          'user1/test.jpg',
        ]);
      });

      it('should throw BadRequestException if text file contains html/script tags', async () => {
        (supabaseMock.storage.from().download as any).mockResolvedValue({
          data: {
            arrayBuffer: (jest.fn() as any).mockResolvedValue(
              Buffer.from('<script>alert(1)</script>'),
            ),
          },
          error: null,
        });

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.txt',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.txt',
            mimeType: 'text/plain',
            size: 100,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(supabaseMock.storage.from().remove).toHaveBeenCalledWith([
          'user1/test.txt',
        ]);
      });

      it('should throw BadRequestException if download from storage fails', async () => {
        (supabaseMock.storage.from().download as any).mockResolvedValue({
          data: null,
          error: new Error('Storage error'),
        });

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
          }),
        ).rejects.toThrow(BadRequestException);
      });
    });
  });

  describe('deleteUpload', () => {
    it('should delete upload from storage and database', async () => {
      mockPrisma8.orm.public.Upload.first.mockResolvedValue({
        id: 'u1',
        uploaderId: 'user1',
        uploadedBy: 'user1',
        bucket: 'editor-uploads',
        path: 'test.jpg',
      });
      supabaseMock.storage.from().remove.mockResolvedValue({ error: null });
      mockPrisma8.orm.public.Upload.update.mockResolvedValue({
        id: 'u1',
        deletedAt: new Date(),
      });

      const result = await service.deleteUpload('user1', 'u1');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.Upload.update).toHaveBeenCalled();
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
      mockPrisma8.orm.public.Upload.all.mockResolvedValue(expiredUploads);
      supabaseMock.storage.from().remove.mockResolvedValue({ error: null });
      mockPrisma8.orm.public.Upload.deleteAll.mockResolvedValue({ count: 1 });

      const result = await service.purgeExpiredUploads();
      expect(result).toBe(1);
      expect(supabaseMock.storage.from().remove).toHaveBeenCalled();
    });
  });
});

