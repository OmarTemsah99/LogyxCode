import { Test, TestingModule } from '@nestjs/testing';
import { UploadsService } from './uploads.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UploadContext } from '../common/enums/db-enums.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('UploadsService - Trash & Attachments Management', () => {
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

    supabaseMock = {
      storage: {
        from: jest.fn().mockReturnThis(),
        remove: (jest.fn() as any).mockResolvedValue({ error: null }),
      },
    };
    (service as any).supabase = supabaseMock;
  });

  describe('restoreUpload', () => {
    it('should restore an upload if user is workspace owner', async () => {
      mockPrisma8.orm.public.Upload.first.mockResolvedValue({
        id: 'u1',
        project: { organizationId: 'ws1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      mockPrisma8.orm.public.Upload.update.mockResolvedValue({});

      const result = await service.restoreUpload('user1', 'u1');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.Upload.update).toHaveBeenCalledWith({
        deletedAt: null,
      });
    });

    it('should throw ForbiddenException if user is not workspace owner', async () => {
      mockPrisma8.orm.public.Upload.first.mockResolvedValue({
        id: 'u1',
        project: { organizationId: 'ws1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'member',
      });

      await expect(service.restoreUpload('user1', 'u1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw NotFoundException if upload does not exist', async () => {
      mockPrisma8.orm.public.Upload.first.mockResolvedValue(null);

      await expect(service.restoreUpload('user1', 'u1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('hardDeleteUpload', () => {
    it('should delete from storage and database when user is authorized', async () => {
      mockPrisma8.orm.public.Upload.first.mockResolvedValue({
        id: 'u1',
        key: 'ws1/file.pdf',
        context: UploadContext.DOCUMENT_ATTACHMENT,
        project: { organizationId: 'ws1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      mockPrisma8.orm.public.Upload.delete.mockResolvedValue({});

      const result = await service.hardDeleteUpload('user1', 'u1');
      expect(result).toBe(true);
      expect(supabaseMock.storage.from).toHaveBeenCalledWith('attachments');
      expect(supabaseMock.storage.from().remove).toHaveBeenCalledWith([
        'ws1/file.pdf',
      ]);
    });
  });

  describe('emptyAllTrash', () => {
    it('should purge all deleted uploads, docs, folders, and projects for owner', async () => {
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      mockPrisma8.orm.public.Upload.all.mockResolvedValue([
        { id: 'u1', key: 'f1.png', context: UploadContext.EDITOR_INLINE },
      ]);
      mockPrisma8.orm.public.Upload.deleteAll.mockResolvedValue({ count: 1 });
      mockPrisma8.orm.public.Document.deleteAll.mockResolvedValue({ count: 2 });
      mockPrisma8.orm.public.Folder.deleteAll.mockResolvedValue({ count: 1 });
      mockPrisma8.orm.public.Project.deleteAll.mockResolvedValue({ count: 1 });

      const totalDeleted = await service.emptyAllTrash('user1', 'ws1');
      expect(totalDeleted).toBe(5);
      expect(mockPrisma8.orm.public.Upload.deleteAll).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Document.deleteAll).toHaveBeenCalled();
    });

    it('should throw ForbiddenException if user is not owner of workspace', async () => {
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

      await expect(service.emptyAllTrash('user1', 'ws1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('deletedUploads', () => {
    it('should return deleted uploads filtered by workspace', async () => {
      const mockUploads = [
        { id: 'u1', project: { organizationId: 'ws1' } },
        { id: 'u2', project: { organizationId: 'ws2' } },
      ];
      mockPrisma8.orm.public.Upload.all.mockResolvedValue(mockUploads);

      const result = await service.deletedUploads('ws1');
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('u1');
    });
  });

  describe('attachments queries', () => {
    it('should fetch document attachments', async () => {
      const mockAtts = [{ id: 'u1', documentId: 'doc1' }];
      mockPrisma8.orm.public.Upload.all.mockResolvedValue(mockAtts);

      const result = await service.documentAttachments('doc1');
      expect(result).toEqual(mockAtts);
    });

    it('should fetch project attachments', async () => {
      const mockAtts = [{ id: 'u2', projectId: 'p1' }];
      mockPrisma8.orm.public.Upload.all.mockResolvedValue(mockAtts);

      const result = await service.projectAttachments('p1');
      expect(result).toEqual(mockAtts);
    });
  });

  describe('hardDelete cascading operations', () => {
    it('should hard delete a document for workspace owner', async () => {
      mockPrisma8.orm.public.Document.first.mockResolvedValue({
        id: 'd1',
        project: { organizationId: 'ws1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      mockPrisma8.orm.public.Document.delete.mockResolvedValue({ id: 'd1' });

      await service.hardDeleteDocument('user1', 'd1');
      expect(mockPrisma8.orm.public.Document.delete).toHaveBeenCalled();
    });

    it('should hard delete a folder for workspace owner', async () => {
      mockPrisma8.orm.public.Folder.first.mockResolvedValue({
        id: 'f1',
        project: { organizationId: 'ws1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      mockPrisma8.orm.public.Folder.delete.mockResolvedValue({ id: 'f1' });

      await service.hardDeleteFolder('user1', 'f1');
      expect(mockPrisma8.orm.public.Folder.delete).toHaveBeenCalled();
    });

    it('should hard delete a project for workspace owner', async () => {
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        id: 'p1',
        organizationId: 'ws1',
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      mockPrisma8.orm.public.Project.delete.mockResolvedValue({ id: 'p1' });

      await service.hardDeleteProject('user1', 'p1');
      expect(mockPrisma8.orm.public.Project.delete).toHaveBeenCalled();
    });
  });

  describe('cleanupOrphanedEditorUploads', () => {
    it('should delete uploads not in currentUrls', async () => {
      mockPrisma8.orm.public.Upload.all.mockResolvedValue([
        { id: 'u1', url: 'https://test/1.png', key: 'k1' },
        { id: 'u2', url: 'https://test/2.png', key: 'k2' },
      ]);
      mockPrisma8.orm.public.Upload.deleteAll.mockResolvedValue({ count: 1 });

      const deletedCount = await service.cleanupOrphanedEditorUploads(
        'user1',
        'doc1',
        ['https://test/1.png'],
      );

      expect(deletedCount).toBe(1);
      expect(supabaseMock.storage.from().remove).toHaveBeenCalledWith(['k2']);
      expect(mockPrisma8.orm.public.Upload.deleteAll).toHaveBeenCalled();
    });
  });
});
