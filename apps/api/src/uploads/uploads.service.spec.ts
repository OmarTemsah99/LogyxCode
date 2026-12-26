import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import {
  LogyxKernel,
  createUploadsPlugin,
  type ActorContext,
} from '@logyx/core';
import {
  createInMemoryAdapters,
  type InMemoryDbState,
} from '@logyx/core/testing';
import { UploadContext } from '../common/enums/db-enums.js';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { UploadsService } from './uploads.service.js';

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function makeActor(
  userId: string,
  activeOrganizationId: string | null = null,
): ActorContext {
  return {
    userId,
    name: userId,
    email: `${userId}@test.local`,
    emailVerified: true,
    activeOrganizationId,
    mode: 'cloud',
    readOnly: false,
  };
}

describe('UploadsService', () => {
  let service: UploadsService;
  let state: InMemoryDbState;
  let advanceTime: (ms: number) => void;
  let putBlob: (
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType: string,
  ) => Promise<void>;

  beforeEach(async () => {
    let idSeq = 0;
    jest.mocked(createId).mockImplementation(() => `cuid-${++idSeq}`);

    const setup = createInMemoryAdapters(new Date('2026-01-01T00:00:00.000Z'));
    state = setup.state;
    advanceTime = setup.advanceTime;
    putBlob = setup.adapters.blobs.putObject;

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(createUploadsPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [UploadsService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<UploadsService>(UploadsService);
  });

  function seedProject(
    projectId: string,
    orgId: string,
    authorId = 'user1',
  ): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.projects.set(projectId, {
      id: projectId,
      organizationId: orgId,
      name: projectId,
      authorId,
      position: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  function seedMember(
    orgId: string,
    userId: string,
    role: string,
    id = `m-${orgId}-${userId}`,
  ): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.members.set(`${orgId}:${userId}`, {
      id,
      organizationId: orgId,
      userId,
      role,
      email: `${userId}@test.local`,
      createdAt: now,
    });
  }

  function seedFolder(id: string, projectId: string, name: string): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.folders.set(id, {
      id,
      projectId,
      name,
      authorId: 'user1',
      parentId: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  function seedProjectAndMember(
    projectId: string,
    orgId: string,
    userId: string,
    role: string,
  ): void {
    seedProject(projectId, orgId, userId);
    seedMember(orgId, userId, role);
  }

  function seedDocument(
    docId: string,
    projectId: string,
    authorId: string,
  ): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.documents.set(docId, {
      id: docId,
      sid: state.nextSid++,
      name: docId,
      authorId,
      projectId,
      folderId: null,
      isPublic: false,
      shareToken: null,
      version: 1,
      updatedBy: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getPresignedUploadUrl', () => {
    it('should throw BadRequestException if context requires valid mime type but receives an invalid one', async () => {
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'test.exe',
          mimeType: 'application/x-msdownload',
          size: 1000,
          context: UploadContext.EDITOR_INLINE,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if image exceeds 5MB limit', async () => {
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'huge.jpg',
          mimeType: 'image/jpeg',
          size: 6 * 1024 * 1024,
          context: UploadContext.EDITOR_INLINE,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if ticket attachment is an unsupported binary like docx', async () => {
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'doc.docx',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: 1000,
          context: UploadContext.TICKET_ATTACHMENT,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject docx and exe across ticket, document, and editor contexts and restrict avatars to raster images', async () => {
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'sheet.docx',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: 1000,
          context: UploadContext.DOCUMENT_ATTACHMENT,
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'malware.exe',
          mimeType: 'application/x-msdownload',
          size: 1000,
          context: UploadContext.EDITOR_INLINE,
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'avatar.svg',
          mimeType: 'image/svg+xml',
          size: 1000,
          context: UploadContext.USER_AVATAR,
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'avatar.pdf',
          mimeType: 'application/pdf',
          size: 1000,
          context: UploadContext.USER_AVATAR,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow PDF, HTML, and QuickTime video for ticket, document, and editor contexts', async () => {
      seedProjectAndMember('p1', 'org1', 'user1', 'member');
      const actor = makeActor('user1', 'org1');

      for (const context of [
        UploadContext.TICKET_ATTACHMENT,
        UploadContext.DOCUMENT_ATTACHMENT,
        UploadContext.EDITOR_INLINE,
      ]) {
        for (const [filename, mimeType] of [
          ['spec.pdf', 'application/pdf'],
          ['mockup.html', 'text/html'],
          ['clip.mov', 'video/quicktime'],
        ] as const) {
          const result = await service.getPresignedUploadUrl(
            'user1',
            { filename, mimeType, size: 1024, context, workspaceId: 'org1' },
            actor,
          );
          expect(result.key).toMatch(/^user1\/.+/);
          expect(result.token).toBeTruthy();
        }
      }
    });

    it('should generate a presigned url for EDITOR_INLINE', async () => {
      seedProjectAndMember('p1', 'org1', 'user1', 'member');

      const result = await service.getPresignedUploadUrl(
        'user1',
        {
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 1000,
          context: UploadContext.EDITOR_INLINE,
          workspaceId: 'org1',
        },
        makeActor('user1', 'org1'),
      );

      expect(result.uploadUrl).toContain('editor-uploads/user1/');
      expect(result.key).toMatch(/^user1\/.+\.jpg$/);
      expect(result.token).toBeTruthy();
    });

    it('should throw ForbiddenException if workspaceId is provided but user is not member of that workspace', async () => {
      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 1000,
          context: UploadContext.EDITOR_INLINE,
          workspaceId: 'org1',
        }),
      ).rejects.toThrow('You are not a member of this workspace');
    });

    it('should throw ForbiddenException if user is viewer in workspace', async () => {
      seedProjectAndMember('p1', 'org1', 'user1', 'viewer');

      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 1000,
          context: UploadContext.EDITOR_INLINE,
          workspaceId: 'org1',
        }),
      ).rejects.toThrow('Viewers cannot upload files in this workspace');
    });

    it('should throw ForbiddenException if quota is exceeded', async () => {
      seedProjectAndMember('p1', 'org1', 'user1', 'member');
      const now = new Date('2026-01-01T00:00:00.000Z');
      state.uploads.set('existing-large', {
        id: 'existing-large',
        key: 'user1/large.bin',
        url: 'https://cdn.fake.storage/editor-uploads/user1/large.bin',
        filename: 'large.bin',
        mimeType: 'application/octet-stream',
        size: 197 * 1024 * 1024,
        type: 'FILE',
        context: UploadContext.DOCUMENT_ATTACHMENT,
        uploadedBy: 'user1',
        documentId: null,
        projectId: 'p1',
        folderId: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });

      await expect(
        service.getPresignedUploadUrl('user1', {
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 4 * 1024 * 1024,
          context: UploadContext.EDITOR_INLINE,
          workspaceId: 'org1',
        }),
      ).rejects.toThrow('Workspace storage limit reached (200MB).');
    });
  });

  describe('confirmUpload', () => {
    it('should confirm an upload and create a typed upload record', async () => {
      await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');

      const result = await service.confirmUpload('user1', {
        key: 'user1/test.jpg',
        context: UploadContext.EDITOR_INLINE,
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 100,
      });

      expect(result.id).toBeTruthy();
      expect(result.type).toBe('IMAGE');
      expect(result.url).toContain('editor-uploads/user1/test.jpg');
    });

    it('should rotate previous user avatar and update user profile image', async () => {
      const now = new Date('2026-01-01T00:00:00.000Z');
      state.users.set('user1', {
        id: 'user1',
        name: 'User 1',
        email: 'user1@test.local',
        emailVerified: true,
        image: 'https://cdn.fake.storage/avatars/user1/old.jpg',
        settings: null,
        createdAt: now,
        updatedAt: now,
      });
      await putBlob('avatars', 'user1/old.jpg', JPEG_BYTES, 'image/jpeg');
      await putBlob('avatars', 'user1/new.jpg', JPEG_BYTES, 'image/jpeg');

      const first = await service.confirmUpload('user1', {
        key: 'user1/old.jpg',
        context: UploadContext.USER_AVATAR,
        filename: 'old.jpg',
        mimeType: 'image/jpeg',
        size: 100,
      });
      const second = await service.confirmUpload('user1', {
        key: 'user1/new.jpg',
        context: UploadContext.USER_AVATAR,
        filename: 'new.jpg',
        mimeType: 'image/jpeg',
        size: 100,
      });

      expect(state.uploads.has(first.id)).toBe(false);
      expect(state.uploads.has(second.id)).toBe(true);
      expect(state.blobs.has('avatars:user1/old.jpg')).toBe(false);
      expect(state.users.get('user1')?.image).toBe(second.url);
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
      it('should confirm document upload if user is active member', async () => {
        seedProjectAndMember('p1', 'o1', 'user1', 'member');
        seedDocument('doc1', 'p1', 'user1');
        await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          documentId: 'doc1',
        });
        expect(result.documentId).toBe('doc1');
      });

      it('should confirm document upload if user is active admin even if not document owner', async () => {
        seedProjectAndMember('p1', 'o1', 'user1', 'admin');
        seedDocument('doc1', 'p1', 'user2');
        await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          documentId: 'doc1',
        });
        expect(result.documentId).toBe('doc1');
      });

      it('should throw ForbiddenException if user is not member of document workspace', async () => {
        seedProject('p1', 'o1');
        seedDocument('doc1', 'p1', 'user1');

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

      it('should throw ForbiddenException if user is viewer', async () => {
        seedProjectAndMember('p1', 'o1', 'user1', 'viewer');
        seedDocument('doc1', 'p1', 'user2');

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            documentId: 'doc1',
          }),
        ).rejects.toThrow('Viewers cannot upload files in this workspace');
      });

      it('should throw ForbiddenException if document does not exist', async () => {
        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            documentId: 'missing',
          }),
        ).rejects.toThrow('Document not found');
      });
    });

    describe('with projectId context', () => {
      it('should confirm project upload if user is active member', async () => {
        seedProjectAndMember('p1', 'o1', 'user1', 'member');
        await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          projectId: 'p1',
        });
        expect(result.projectId).toBe('p1');
      });

      it('should confirm project upload if user is active admin even if not project owner', async () => {
        seedProject('p1', 'o1', 'user2');
        seedMember('o1', 'user1', 'admin', 'm1');
        await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.jpg',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.jpg',
          mimeType: 'image/jpeg',
          size: 100,
          projectId: 'p1',
        });
        expect(result.projectId).toBe('p1');
      });

      it('should throw ForbiddenException if user is not member of project workspace', async () => {
        seedProject('p1', 'o1');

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

      it('should throw ForbiddenException if user is viewer in project workspace', async () => {
        seedProjectAndMember('p1', 'o1', 'user1', 'viewer');

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            projectId: 'p1',
          }),
        ).rejects.toThrow('Viewers cannot upload files in this workspace');
      });

      it('should throw ForbiddenException if project does not exist', async () => {
        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
            projectId: 'missing',
          }),
        ).rejects.toThrow('Project not found');
      });
    });

    describe('signature and magic bytes validation', () => {
      it('should succeed with valid PNG signature', async () => {
        await putBlob('editor-uploads', 'user1/test.png', PNG_BYTES, 'image/png');

        const result = await service.confirmUpload('user1', {
          key: 'user1/test.png',
          context: UploadContext.EDITOR_INLINE,
          filename: 'test.png',
          mimeType: 'image/png',
          size: 100,
        });
        expect(result.id).toBeTruthy();
      });

      it('should throw BadRequestException and remove blob if JPEG magic bytes are invalid', async () => {
        await putBlob(
          'editor-uploads',
          'user1/test.jpg',
          new Uint8Array([0x00, 0x00, 0x00]),
          'image/jpeg',
        );

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.jpg',
            mimeType: 'image/jpeg',
            size: 100,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(state.blobs.has('editor-uploads:user1/test.jpg')).toBe(false);
      });

      it('should throw BadRequestException and remove blob if text file contains script tags', async () => {
        await putBlob(
          'editor-uploads',
          'user1/test.txt',
          Buffer.from('<script>alert(1)</script>'),
          'text/plain',
        );

        await expect(
          service.confirmUpload('user1', {
            key: 'user1/test.txt',
            context: UploadContext.EDITOR_INLINE,
            filename: 'test.txt',
            mimeType: 'text/plain',
            size: 100,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(state.blobs.has('editor-uploads:user1/test.txt')).toBe(false);
      });

      it('should throw BadRequestException if download from storage fails', async () => {
        await expect(
          service.confirmUpload('user1', {
            key: 'user1/missing.jpg',
            context: UploadContext.EDITOR_INLINE,
            filename: 'missing.jpg',
            mimeType: 'image/jpeg',
            size: 100,
          }),
        ).rejects.toThrow(BadRequestException);
      });
    });
  });

  describe('updateUpload', () => {
    it('should update filename and folderId within the same project', async () => {
      seedProjectAndMember('p1', 'org1', 'user1', 'member');
      seedFolder('f1', 'p1', 'Assets');
      await putBlob('editor-uploads', 'user1/a.jpg', JPEG_BYTES, 'image/jpeg');
      const created = await service.confirmUpload('user1', {
        key: 'user1/a.jpg',
        context: UploadContext.EDITOR_INLINE,
        filename: 'a.jpg',
        mimeType: 'image/jpeg',
        size: 100,
        projectId: 'p1',
      });

      const updated = await service.updateUpload('user1', {
        id: created.id,
        filename: 'renamed.jpg',
        folderId: 'f1',
      });
      expect(updated.filename).toBe('renamed.jpg');
      expect(updated.folderId).toBe('f1');
    });

    it('should throw ForbiddenException when moving to a folder in another project', async () => {
      seedProjectAndMember('p1', 'org1', 'user1', 'member');
      seedFolder('f2', 'p2', 'Other');
      await putBlob('editor-uploads', 'user1/a.jpg', JPEG_BYTES, 'image/jpeg');
      const created = await service.confirmUpload('user1', {
        key: 'user1/a.jpg',
        context: UploadContext.EDITOR_INLINE,
        filename: 'a.jpg',
        mimeType: 'image/jpeg',
        size: 100,
        projectId: 'p1',
      });

      await expect(
        service.updateUpload('user1', { id: created.id, folderId: 'f2' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('deleteUpload', () => {
    it('should soft delete upload while retaining blob in storage', async () => {
      await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');
      const created = await service.confirmUpload('user1', {
        key: 'user1/test.jpg',
        context: UploadContext.EDITOR_INLINE,
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 100,
      });

      const result = await service.deleteUpload('user1', created.id);
      expect(result).toBe(true);
      expect(state.uploads.get(created.id)?.deletedAt).toBeInstanceOf(Date);
      expect(state.blobs.has('editor-uploads:user1/test.jpg')).toBe(true);
    });

    it('should throw NotFoundException if upload does not exist', async () => {
      await expect(service.deleteUpload('user1', 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('purgeExpiredUploads', () => {
    it('should purge expired soft-deleted uploads using a system actor', async () => {
      await putBlob('editor-uploads', 'user1/test.jpg', JPEG_BYTES, 'image/jpeg');
      const created = await service.confirmUpload('user1', {
        key: 'user1/test.jpg',
        context: UploadContext.EDITOR_INLINE,
        filename: 'test.jpg',
        mimeType: 'image/jpeg',
        size: 100,
      });
      await service.deleteUpload('user1', created.id);

      advanceTime(4 * 24 * 60 * 60 * 1000);
      const purged = await service.purgeExpiredUploads();

      expect(purged).toBe(1);
      expect(state.uploads.has(created.id)).toBe(false);
      expect(state.blobs.has('editor-uploads:user1/test.jpg')).toBe(false);
    });
  });
});
