import { Test, TestingModule } from '@nestjs/testing';
import { UploadsResolver } from './uploads.resolver.js';
import { UploadsService } from './uploads.service.js';
import { PrismaService } from '../prisma.service.js';
import { UploadContext } from '@prisma/client';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('UploadsResolver', () => {
  let resolver: UploadsResolver;
  let service: UploadsService;
  let prisma: PrismaService;

  const mockUploadsService = {
    getPresignedUploadUrl: jest.fn(),
    confirmUpload: jest.fn(),
    updateUpload: jest.fn(),
    deleteUpload: jest.fn(),
    hardDeleteUpload: jest.fn(),
    hardDeleteDocument: jest.fn(),
    hardDeleteFolder: jest.fn(),
    hardDeleteProject: jest.fn(),
    emptyAllTrash: jest.fn(),
    restoreUpload: jest.fn(),
    deletedUploads: jest.fn(),
    documentAttachments: jest.fn(),
    projectAttachments: jest.fn(),
  };

  const mockPrisma = {
    document: { findUnique: jest.fn() },
    project: { findUnique: jest.fn() },
    member: { findFirst: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsResolver,
        { provide: UploadsService, useValue: mockUploadsService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
        { provide: 'THROTTLER:MODULE_OPTIONS', useValue: {} },
        { provide: Symbol.for('ThrottlerStorage'), useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<UploadsResolver>(UploadsResolver);
    service = module.get<UploadsService>(UploadsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('getUploadUrl', () => {
    it('should return presigned URL', async () => {
      const urlResult = {
        uploadUrl: 'http://test',
        key: 'key',
        token: 'token',
      };
      (service.getPresignedUploadUrl as any).mockResolvedValue(urlResult);
      const session = { user: { id: 'u1' } };

      const result = await resolver.getUploadUrl(
        session as UserSession,
        'file.txt',
        'text/plain',
        100,
        UploadContext.EDITOR_INLINE,
      );
      expect(result).toEqual(urlResult);
      expect(service.getPresignedUploadUrl).toHaveBeenCalledWith('u1', {
        filename: 'file.txt',
        mimeType: 'text/plain',
        size: 100,
        context: UploadContext.EDITOR_INLINE,
      });
    });
  });

  describe('confirmUpload', () => {
    it('should confirm an upload', async () => {
      const upload = { id: 'up1' };
      (service.confirmUpload as any).mockResolvedValue(upload);

      const result = await resolver.confirmUpload(
        { user: { id: 'u1' } } as UserSession,
        'key',
        UploadContext.EDITOR_INLINE,
        'file.txt',
        'text/plain',
        100,
        'd1',
        'p1',
      );
      expect(result).toEqual(upload);
      expect(service.confirmUpload).toHaveBeenCalledWith('u1', {
        key: 'key',
        context: UploadContext.EDITOR_INLINE,
        filename: 'file.txt',
        mimeType: 'text/plain',
        size: 100,
        documentId: 'd1',
        projectId: 'p1',
      });
    });
  });

  describe('updateUpload', () => {
    it('should update an upload', async () => {
      const upload = { id: 'up1', filename: 'new.txt' };
      const input = { id: 'up1', filename: 'new.txt' };
      (service.updateUpload as any).mockResolvedValue(upload);

      const result = await resolver.updateUpload(
        { user: { id: 'u1' } } as UserSession,
        input,
      );
      expect(result).toEqual(upload);
      expect(service.updateUpload).toHaveBeenCalledWith('u1', input);
    });
  });

  describe('delete/restore methods', () => {
    it('should delete upload', async () => {
      (service.deleteUpload as any).mockResolvedValue(true);
      expect(
        await resolver.deleteUpload(
          { user: { id: 'u1' } } as UserSession,
          'up1',
        ),
      ).toBe(true);
      expect(service.deleteUpload).toHaveBeenCalledWith('u1', 'up1');
    });

    it('should hard delete upload', async () => {
      (service.hardDeleteUpload as any).mockResolvedValue(true);
      expect(
        await resolver.hardDeleteUpload(
          { user: { id: 'u1' } } as UserSession,
          'up1',
        ),
      ).toBe(true);
      expect(service.hardDeleteUpload).toHaveBeenCalledWith('u1', 'up1');
    });

    it('should hard delete document', async () => {
      (service.hardDeleteDocument as any).mockResolvedValue(true);
      expect(
        await resolver.hardDeleteDocument(
          { user: { id: 'u1' } } as UserSession,
          'd1',
        ),
      ).toBe(true);
      expect(service.hardDeleteDocument).toHaveBeenCalledWith('u1', 'd1');
    });

    it('should hard delete folder', async () => {
      (service.hardDeleteFolder as any).mockResolvedValue(true);
      expect(
        await resolver.hardDeleteFolder(
          { user: { id: 'u1' } } as UserSession,
          'f1',
        ),
      ).toBe(true);
      expect(service.hardDeleteFolder).toHaveBeenCalledWith('u1', 'f1');
    });

    it('should hard delete project', async () => {
      (service.hardDeleteProject as any).mockResolvedValue(true);
      expect(
        await resolver.hardDeleteProject(
          { user: { id: 'u1' } } as UserSession,
          'p1',
        ),
      ).toBe(true);
      expect(service.hardDeleteProject).toHaveBeenCalledWith('u1', 'p1');
    });

    it('should empty all trash', async () => {
      (service.emptyAllTrash as any).mockResolvedValue(10);
      expect(
        await resolver.emptyAllTrash(
          { user: { id: 'u1' } } as UserSession,
          'w1',
        ),
      ).toBe(10);
      expect(service.emptyAllTrash).toHaveBeenCalledWith('u1', 'w1');
    });

    it('should restore upload', async () => {
      (service.restoreUpload as any).mockResolvedValue(true);
      expect(
        await resolver.restoreUpload(
          { user: { id: 'u1' } } as UserSession,
          'up1',
        ),
      ).toBe(true);
      expect(service.restoreUpload).toHaveBeenCalledWith('u1', 'up1');
    });
  });

  describe('queries', () => {
    it('should query deleted uploads', async () => {
      const uploads = [{ id: 'up1' }];
      (service.deletedUploads as any).mockResolvedValue(uploads);
      expect(await resolver.deletedUploads('workspace-1')).toEqual(uploads);
      expect(service.deletedUploads).toHaveBeenCalledWith('workspace-1');
    });
  });

  describe('documentAttachments', () => {
    it('should return attachments if user has access', async () => {
      (prisma.document.findUnique as any).mockResolvedValue({
        project: { organizationId: 'org1' },
      });
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });
      const attachments = [{ id: 'a1' }];
      (service.documentAttachments as any).mockResolvedValue(attachments);

      const result = await resolver.documentAttachments(
        { user: { id: 'u1' } } as UserSession,
        'd1',
      );
      expect(result).toEqual(attachments);
      expect(service.documentAttachments).toHaveBeenCalledWith('d1');
    });
  });

  describe('projectAttachments', () => {
    it('should return attachments if user has access', async () => {
      (prisma.project.findUnique as any).mockResolvedValue({
        organizationId: 'org1',
      });
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });
      const attachments = [{ id: 'a1' }];
      (service.projectAttachments as any).mockResolvedValue(attachments);

      const result = await resolver.projectAttachments(
        { user: { id: 'u1' } } as UserSession,
        'p1',
      );
      expect(result).toEqual(attachments);
      expect(service.projectAttachments).toHaveBeenCalledWith('p1');
    });
  });
});
