import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UploadContext } from '../common/enums/db-enums.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { WorkspaceOwnerGuard } from '../organizations/workspace-owner.guard.js';
import { UploadsResolver } from './uploads.resolver.js';
import { UploadsService } from './uploads.service.js';

describe('UploadsResolver', () => {
  let resolver: UploadsResolver;
  let service: UploadsService;

  const session = { user: { id: 'u1' } } as UserSession;
  const expectedActor = expect.objectContaining({
    userId: 'u1',
    mode: 'cloud',
    readOnly: false,
  });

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

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsResolver,
        { provide: UploadsService, useValue: mockUploadsService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
        { provide: 'THROTTLER:MODULE_OPTIONS', useValue: {} },
        { provide: Symbol.for('ThrottlerStorage'), useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceOwnerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceAdminGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<UploadsResolver>(UploadsResolver);
    service = module.get<UploadsService>(UploadsService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('getUploadUrl', () => {
    it('should return presigned URL and forward ActorContext', async () => {
      const urlResult = {
        uploadUrl: 'http://test',
        key: 'key',
        token: 'token',
      };
      mockUploadsService.getPresignedUploadUrl.mockResolvedValue(
        urlResult as never,
      );

      const result = await resolver.getUploadUrl(
        session,
        'file.txt',
        'text/plain',
        100,
        UploadContext.EDITOR_INLINE,
      );
      expect(result).toEqual(urlResult);
      expect(service.getPresignedUploadUrl).toHaveBeenCalledWith(
        'u1',
        {
          filename: 'file.txt',
          mimeType: 'text/plain',
          size: 100,
          context: UploadContext.EDITOR_INLINE,
        },
        expectedActor,
      );
    });
  });

  describe('confirmUpload', () => {
    it('should confirm an upload and forward ActorContext', async () => {
      const upload = { id: 'up1' };
      mockUploadsService.confirmUpload.mockResolvedValue(upload as never);

      const result = await resolver.confirmUpload(
        session,
        'key',
        UploadContext.EDITOR_INLINE,
        'file.txt',
        'text/plain',
        100,
        'd1',
        'p1',
      );
      expect(result).toEqual(upload);
      expect(service.confirmUpload).toHaveBeenCalledWith(
        'u1',
        {
          key: 'key',
          context: UploadContext.EDITOR_INLINE,
          filename: 'file.txt',
          mimeType: 'text/plain',
          size: 100,
          documentId: 'd1',
          projectId: 'p1',
        },
        expectedActor,
      );
    });
  });

  describe('updateUpload', () => {
    it('should update an upload and forward ActorContext', async () => {
      const upload = { id: 'up1', filename: 'new.txt' };
      const input = { id: 'up1', filename: 'new.txt' };
      mockUploadsService.updateUpload.mockResolvedValue(upload as never);

      const result = await resolver.updateUpload(session, input);
      expect(result).toEqual(upload);
      expect(service.updateUpload).toHaveBeenCalledWith(
        'u1',
        input,
        expectedActor,
      );
    });
  });

  describe('delete/restore methods', () => {
    it('should delete upload', async () => {
      mockUploadsService.deleteUpload.mockResolvedValue(true as never);
      expect(await resolver.deleteUpload(session, 'up1')).toBe(true);
      expect(service.deleteUpload).toHaveBeenCalledWith(
        'u1',
        'up1',
        expectedActor,
      );
    });

    it('should hard delete upload', async () => {
      mockUploadsService.hardDeleteUpload.mockResolvedValue(true as never);
      expect(await resolver.hardDeleteUpload(session, 'up1')).toBe(true);
      expect(service.hardDeleteUpload).toHaveBeenCalledWith(
        'u1',
        'up1',
        expectedActor,
      );
    });

    it('should hard delete document', async () => {
      mockUploadsService.hardDeleteDocument.mockResolvedValue(true as never);
      expect(await resolver.hardDeleteDocument(session, 'd1')).toBe(true);
      expect(service.hardDeleteDocument).toHaveBeenCalledWith(
        'u1',
        'd1',
        expectedActor,
      );
    });

    it('should hard delete folder', async () => {
      mockUploadsService.hardDeleteFolder.mockResolvedValue(true as never);
      expect(await resolver.hardDeleteFolder(session, 'f1')).toBe(true);
      expect(service.hardDeleteFolder).toHaveBeenCalledWith(
        'u1',
        'f1',
        expectedActor,
      );
    });

    it('should hard delete project', async () => {
      mockUploadsService.hardDeleteProject.mockResolvedValue(true as never);
      expect(await resolver.hardDeleteProject(session, 'p1')).toBe(true);
      expect(service.hardDeleteProject).toHaveBeenCalledWith(
        'u1',
        'p1',
        expectedActor,
      );
    });

    it('should empty all trash', async () => {
      mockUploadsService.emptyAllTrash.mockResolvedValue(10 as never);
      expect(await resolver.emptyAllTrash(session, 'w1')).toBe(10);
      expect(service.emptyAllTrash).toHaveBeenCalledWith(
        'u1',
        'w1',
        expectedActor,
      );
    });

    it('should restore upload', async () => {
      mockUploadsService.restoreUpload.mockResolvedValue(true as never);
      expect(await resolver.restoreUpload(session, 'up1')).toBe(true);
      expect(service.restoreUpload).toHaveBeenCalledWith(
        'u1',
        'up1',
        expectedActor,
      );
    });
  });

  describe('queries', () => {
    it('should query deleted uploads with ActorContext', async () => {
      const uploads = [{ id: 'up1' }];
      mockUploadsService.deletedUploads.mockResolvedValue(uploads as never);
      expect(await resolver.deletedUploads('workspace-1', session)).toEqual(
        uploads,
      );
      expect(service.deletedUploads).toHaveBeenCalledWith(
        'workspace-1',
        expectedActor,
      );
    });

    it('should forward ActorContext to documentAttachments', async () => {
      const attachments = [{ id: 'a1' }];
      mockUploadsService.documentAttachments.mockResolvedValue(
        attachments as never,
      );

      const result = await resolver.documentAttachments(session, 'd1');
      expect(result).toEqual(attachments);
      expect(service.documentAttachments).toHaveBeenCalledWith(
        'd1',
        expectedActor,
      );
    });

    it('should forward ActorContext to projectAttachments', async () => {
      const attachments = [{ id: 'a1' }];
      mockUploadsService.projectAttachments.mockResolvedValue(
        attachments as never,
      );

      const result = await resolver.projectAttachments(session, 'p1');
      expect(result).toEqual(attachments);
      expect(service.projectAttachments).toHaveBeenCalledWith(
        'p1',
        expectedActor,
      );
    });
  });
});
