import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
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

function makeActor(
  userId: string,
  activeOrganizationId: string | null = 'ws1',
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

describe('UploadsService - Trash & Attachments Management', () => {
  let service: UploadsService;
  let state: InMemoryDbState;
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
    putBlob = setup.adapters.blobs.putObject;

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(createUploadsPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [UploadsService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<UploadsService>(UploadsService);
  });

  function seedUpload(
    id: string,
    overrides: Partial<{
      key: string;
      url: string;
      context: UploadContext;
      uploadedBy: string;
      projectId: string | null;
      documentId: string | null;
      deletedAt: Date | null;
    }> = {},
  ): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.uploads.set(id, {
      id,
      key: overrides.key ?? `ws1/${id}.png`,
      url: overrides.url ?? `https://test/${id}.png`,
      filename: `${id}.png`,
      mimeType: 'image/png',
      size: 100,
      type: 'IMAGE',
      context: overrides.context ?? UploadContext.EDITOR_INLINE,
      uploadedBy: overrides.uploadedBy ?? 'user1',
      projectId: overrides.projectId ?? null,
      documentId: overrides.documentId ?? null,
      folderId: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: overrides.deletedAt ?? null,
    });
  }

  describe('restoreUpload', () => {
    it('should restore an upload if user is workspace owner', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'owner',
      });
      seedUpload('u1', { projectId: 'p1', deletedAt: new Date() });

      const result = await service.restoreUpload('user1', 'u1');
      expect(result).toBe(true);
      expect(state.uploads.get('u1')?.deletedAt).toBeNull();
    });

    it('should throw ForbiddenException if user is only a member', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'member',
      });
      seedUpload('u1', { projectId: 'p1', deletedAt: new Date() });

      await expect(service.restoreUpload('user1', 'u1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw NotFoundException if upload does not exist', async () => {
      await expect(service.restoreUpload('user1', 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('hardDeleteUpload', () => {
    it('should delete from storage and database when user is workspace owner', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'owner',
      });
      await putBlob(
        'attachments',
        'ws1/file.pdf',
        Buffer.from('pdf-data'),
        'application/pdf',
      );
      seedUpload('u1', {
        key: 'ws1/file.pdf',
        context: UploadContext.DOCUMENT_ATTACHMENT,
        projectId: 'p1',
      });

      const result = await service.hardDeleteUpload('user1', 'u1');
      expect(result).toBe(true);
      expect(state.uploads.has('u1')).toBe(false);
      expect(state.blobs.has('attachments:ws1/file.pdf')).toBe(false);
    });
  });

  describe('emptyAllTrash', () => {
    it('should purge all deleted uploads, docs, folders, and projects for owner', async () => {
      const deletedAt = new Date('2026-01-01T00:00:00.000Z');
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'owner',
      });
      await putBlob(
        'editor-uploads',
        'f1.png',
        new Uint8Array([1, 2, 3]),
        'image/png',
      );
      seedUpload('u1', { key: 'f1.png', uploadedBy: 'user1', deletedAt });
      state.documents.set('d1', {
        id: 'd1',
        sid: 1,
        name: 'Doc 1',
        authorId: 'user1',
        projectId: 'p1',
        folderId: null,
        isPublic: false,
        shareToken: null,
        version: 1,
        updatedBy: null,
        createdAt: deletedAt,
        updatedAt: deletedAt,
        deletedAt,
      });
      state.documents.set('d2', {
        id: 'd2',
        sid: 2,
        name: 'Doc 2',
        authorId: 'user1',
        projectId: 'p1',
        folderId: null,
        isPublic: false,
        shareToken: null,
        version: 1,
        updatedBy: null,
        createdAt: deletedAt,
        updatedAt: deletedAt,
        deletedAt,
      });
      state.folders.set('f1', {
        id: 'f1',
        projectId: 'p1',
        authorId: 'user1',
        deletedAt,
      });
      state.projects.set('p1', {
        id: 'p1',
        organizationId: 'ws1',
        authorId: 'user1',
        deletedAt,
      });

      const totalDeleted = await service.emptyAllTrash('user1', 'ws1');
      expect(totalDeleted).toBe(5);
      expect(state.blobs.has('editor-uploads:f1.png')).toBe(false);
    });

    it('should throw ForbiddenException if user is not owner of workspace', async () => {
      await expect(service.emptyAllTrash('user1', 'ws1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('deletedUploads', () => {
    it('should return deleted uploads filtered by workspace for admin', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.projects.set('p2', { id: 'p2', organizationId: 'ws2' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'admin',
      });
      seedUpload('u1', { projectId: 'p1', deletedAt: new Date() });
      seedUpload('u2', { projectId: 'p2', deletedAt: new Date() });

      const result = await service.deletedUploads('ws1', makeActor('user1', 'ws1'));
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('u1');
    });

    it('should fail closed with UNAUTHORIZED GraphQLError when actor is omitted', async () => {
      await expect(service.deletedUploads('ws1')).rejects.toThrow(GraphQLError);
    });

    it('should throw ForbiddenException when caller is only a member', async () => {
      state.members.set('ws1:user2', {
        id: 'm2',
        organizationId: 'ws1',
        userId: 'user2',
        role: 'member',
      });
      await expect(
        service.deletedUploads('ws1', makeActor('user2', 'ws1')),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('attachments queries', () => {
    it('should fetch document attachments for authorized viewer', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'viewer',
      });
      state.documents.set('doc1', {
        id: 'doc1',
        sid: 1,
        name: 'Doc',
        authorId: 'user1',
        projectId: 'p1',
        folderId: null,
        isPublic: false,
        shareToken: null,
        version: 1,
        updatedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });
      seedUpload('u1', { documentId: 'doc1', projectId: 'p1' });

      const result = await service.documentAttachments(
        'doc1',
        makeActor('user1', 'ws1'),
      );
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('u1');
    });

    it('should fail closed with UNAUTHORIZED GraphQLError when actor is omitted', async () => {
      await expect(service.documentAttachments('doc1')).rejects.toThrow(
        GraphQLError,
      );
    });

    it('should throw ForbiddenException for non-member document attachments access', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.documents.set('doc1', {
        id: 'doc1',
        sid: 1,
        name: 'Doc',
        authorId: 'user1',
        projectId: 'p1',
        folderId: null,
        isPublic: false,
        shareToken: null,
        version: 1,
        updatedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });
      await expect(
        service.documentAttachments('doc1', makeActor('outsider', 'ws1')),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should fetch project attachments for authorized viewer', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'viewer',
      });
      seedUpload('u2', { projectId: 'p1' });

      const result = await service.projectAttachments(
        'p1',
        makeActor('user1', 'ws1'),
      );
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('u2');
    });
  });

  describe('hardDelete cascading operations', () => {
    it('should hard delete a document for workspace owner', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'owner',
      });
      state.documents.set('d1', {
        id: 'd1',
        sid: 1,
        name: 'Doc',
        authorId: 'user1',
        projectId: 'p1',
        folderId: null,
        isPublic: false,
        shareToken: null,
        version: 1,
        updatedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: new Date(),
      });

      await expect(service.hardDeleteDocument('user1', 'd1')).resolves.toBe(
        true,
      );
      expect(state.documents.has('d1')).toBe(false);
    });

    it('should hard delete a folder for workspace owner', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'owner',
      });
      state.folders.set('f1', { id: 'f1', projectId: 'p1' });

      await expect(service.hardDeleteFolder('user1', 'f1')).resolves.toBe(true);
      expect(state.folders.has('f1')).toBe(false);
    });

    it('should hard delete a project for workspace owner', async () => {
      state.projects.set('p1', { id: 'p1', organizationId: 'ws1' });
      state.members.set('ws1:user1', {
        id: 'm1',
        organizationId: 'ws1',
        userId: 'user1',
        role: 'owner',
      });

      await expect(service.hardDeleteProject('user1', 'p1')).resolves.toBe(
        true,
      );
      expect(state.projects.has('p1')).toBe(false);
    });
  });

  describe('cleanupOrphanedEditorUploads', () => {
    it('should delete inline uploads not in currentUrls from storage and DB', async () => {
      await putBlob(
        'editor-uploads',
        'k1',
        new Uint8Array([1]),
        'image/png',
      );
      await putBlob(
        'editor-uploads',
        'k2',
        new Uint8Array([2]),
        'image/png',
      );
      seedUpload('u1', {
        documentId: 'doc1',
        url: 'https://test/1.png',
        key: 'k1',
      });
      seedUpload('u2', {
        documentId: 'doc1',
        url: 'https://test/2.png',
        key: 'k2',
      });

      const deletedCount = await service.cleanupOrphanedEditorUploads(
        'user1',
        'doc1',
        ['https://test/1.png'],
      );

      expect(deletedCount).toBe(1);
      expect(state.uploads.has('u1')).toBe(true);
      expect(state.uploads.has('u2')).toBe(false);
      expect(state.blobs.has('editor-uploads:k2')).toBe(false);
    });
  });
});
