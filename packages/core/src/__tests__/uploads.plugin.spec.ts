import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  UploadContext,
  ValidationError,
  createUploadsPlugin,
  type ActorContext,
  type UploadEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const ownerActor: ActorContext = { userId: 'owner_1', activeOrganizationId: 'org_1', mode: 'cloud' };
const memberActor: ActorContext = { userId: 'mem_1', activeOrganizationId: 'org_1', mode: 'cloud' };
const viewerActor: ActorContext = { userId: 'view_1', activeOrganizationId: 'org_1', mode: 'cloud' };

describe('UploadsPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;
  let docId: string;

  beforeEach(async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    env = createInMemoryAdapters(now);
    env.state.users.set('owner_1', { id: 'owner_1', name: 'Owner', email: 'owner@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.users.set('mem_1', { id: 'mem_1', name: 'Member', email: 'mem@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.users.set('view_1', { id: 'view_1', name: 'Viewer', email: 'view@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.members.set('org_1:owner_1', { id: 'm_owner', organizationId: 'org_1', userId: 'owner_1', role: 'owner', email: 'owner@logyx.dev', createdAt: now });
    env.state.members.set('org_1:mem_1', { id: 'm_mem', organizationId: 'org_1', userId: 'mem_1', role: 'member', email: 'mem@logyx.dev', createdAt: now });
    env.state.members.set('org_1:view_1', { id: 'm_view', organizationId: 'org_1', userId: 'view_1', role: 'viewer', email: 'view@logyx.dev', createdAt: now });
    env.state.projects.set('proj_1', { id: 'proj_1', name: 'Proj 1', organizationId: 'org_1', authorId: 'owner_1', position: 0, createdAt: now, updatedAt: now, deletedAt: null });
    env.state.folders.set('folder_1', { id: 'folder_1', name: 'Folder 1', projectId: 'proj_1', authorId: 'owner_1', parentId: null, createdAt: now, updatedAt: now, deletedAt: null });
    env.state.folders.set('folder_other', { id: 'folder_other', name: 'Folder Other', projectId: 'proj_2', authorId: 'owner_1', parentId: null, createdAt: now, updatedAt: now, deletedAt: null });
    const doc = await env.adapters.repos.documents.create({
      name: 'Doc',
      authorId: 'owner_1',
      projectId: 'proj_1',
    });
    docId = doc.id;

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createUploadsPlugin());
    await kernel.boot();
  });

  it('validates MIME, size, viewer role, and workspace quota for presigned URLs', async () => {
    await expect(
      kernel.executeCommand(
        'uploads.getUploadUrl',
        {
          filename: 'doc.docx',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: 100,
          context: UploadContext.EDITOR_INLINE,
        },
        ownerActor,
      ),
    ).rejects.toThrow(ValidationError);

    const signedPdf = await kernel.executeCommand<{ key: string }>(
      'uploads.getUploadUrl',
      { filename: 'doc.pdf', mimeType: 'application/pdf', size: 100, context: UploadContext.EDITOR_INLINE },
      ownerActor,
    );
    expect(signedPdf.key.endsWith('.pdf')).toBe(true);

    await expect(
      kernel.executeCommand(
        'uploads.getUploadUrl',
        { filename: 'big.png', mimeType: 'image/png', size: 6 * 1024 * 1024, context: UploadContext.EDITOR_INLINE },
        ownerActor,
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      kernel.executeCommand(
        'uploads.getUploadUrl',
        {
          filename: 'a.png',
          mimeType: 'image/png',
          size: 100,
          context: UploadContext.EDITOR_INLINE,
          workspaceId: 'org_1',
        },
        viewerActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    const signed = await kernel.executeCommand<{ key: string; uploadUrl: string; token: string }>(
      'uploads.getUploadUrl',
      {
        filename: 'photo.png',
        mimeType: 'image/png',
        size: 1000,
        context: UploadContext.EDITOR_INLINE,
        workspaceId: 'org_1',
      },
      ownerActor,
    );
    expect(signed.key.startsWith('owner_1/')).toBe(true);
    expect(signed.key.endsWith('.png')).toBe(true);

    // Exhaust quota
    await env.adapters.repos.uploads.create({
      key: 'owner_1/huge.bin',
      url: 'https://cdn/huge',
      filename: 'huge.bin',
      mimeType: 'application/octet-stream',
      size: 200 * 1024 * 1024,
      type: 'FILE',
      context: UploadContext.DOCUMENT_ATTACHMENT,
      uploadedBy: 'owner_1',
      projectId: 'proj_1',
    });
    await expect(
      kernel.executeCommand(
        'uploads.getUploadUrl',
        {
          filename: 'b.png',
          mimeType: 'image/png',
          size: 1,
          context: UploadContext.EDITOR_INLINE,
          workspaceId: 'org_1',
        },
        ownerActor,
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it('confirms uploads, rejects invalid signatures, and rotates user avatars', async () => {
    await expect(
      kernel.executeCommand(
        'uploads.confirmUpload',
        {
          key: 'other_user/pic.png',
          context: UploadContext.USER_AVATAR,
          filename: 'pic.png',
          mimeType: 'image/png',
          size: 9,
        },
        ownerActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    await env.adapters.blobs.putObject('avatars', 'owner_1/bad.png', new Uint8Array([1, 2, 3]), 'image/png');
    await expect(
      kernel.executeCommand(
        'uploads.confirmUpload',
        {
          key: 'owner_1/bad.png',
          context: UploadContext.USER_AVATAR,
          filename: 'bad.png',
          mimeType: 'image/png',
          size: 3,
        },
        ownerActor,
      ),
    ).rejects.toThrow(ValidationError);
    expect(env.state.blobs.has('avatars:owner_1/bad.png')).toBe(false);

    await env.adapters.blobs.putObject('avatars', 'owner_1/av1.png', PNG_BYTES, 'image/png');
    const av1 = await kernel.executeCommand<UploadEntity>(
      'uploads.confirmUpload',
      {
        key: 'owner_1/av1.png',
        context: UploadContext.USER_AVATAR,
        filename: 'av1.png',
        mimeType: 'image/png',
        size: PNG_BYTES.length,
      },
      ownerActor,
    );
    expect(env.state.users.get('owner_1')?.image).toBe(av1.url);

    await env.adapters.blobs.putObject('avatars', 'owner_1/av2.png', PNG_BYTES, 'image/png');
    const av2 = await kernel.executeCommand<UploadEntity>(
      'uploads.confirmUpload',
      {
        key: 'owner_1/av2.png',
        context: UploadContext.USER_AVATAR,
        filename: 'av2.png',
        mimeType: 'image/png',
        size: PNG_BYTES.length,
      },
      ownerActor,
    );
    expect(env.state.users.get('owner_1')?.image).toBe(av2.url);
    expect(env.state.blobs.has('avatars:owner_1/av1.png')).toBe(false);
    expect(env.state.uploads.has(av1.id)).toBe(false);
  });

  it('enforces folder checks, delete/restore/hardDelete permissions, purge, and orphan cleanup', async () => {
    await env.adapters.blobs.putObject('editor-uploads', 'mem_1/inline1.png', PNG_BYTES, 'image/png');
    const u1 = await kernel.executeCommand<UploadEntity>(
      'uploads.confirmUpload',
      {
        key: 'mem_1/inline1.png',
        context: UploadContext.EDITOR_INLINE,
        filename: 'inline1.png',
        mimeType: 'image/png',
        size: PNG_BYTES.length,
        documentId: docId,
        projectId: 'proj_1',
      },
      memberActor,
    );

    await expect(
      kernel.executeCommand('uploads.update', { id: u1.id, folderId: 'folder_other' }, memberActor),
    ).rejects.toThrow(ForbiddenError);
    const updated = await kernel.executeCommand<UploadEntity>(
      'uploads.update',
      { id: u1.id, filename: 'renamed.png', folderId: 'folder_1' },
      memberActor,
    );
    expect(updated.filename).toBe('renamed.png');

    await kernel.executeCommand('uploads.delete', { id: u1.id }, memberActor);
    await expect(
      kernel.executeCommand('uploads.restore', { id: u1.id }, memberActor),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      kernel.executeCommand('uploads.hardDelete', { id: u1.id }, memberActor),
    ).rejects.toThrow(ForbiddenError);

    expect(
      await kernel.executeQuery<UploadEntity[]>('uploads.deleted', { workspaceId: 'org_1' }, ownerActor),
    ).toHaveLength(1);
    await kernel.executeCommand('uploads.restore', { id: u1.id }, ownerActor);
    expect(
      await kernel.executeQuery<UploadEntity[]>('uploads.documentAttachments', { documentId: docId }, viewerActor),
    ).toHaveLength(1);

    const cleaned = await kernel.executeCommand<number>(
      'uploads.cleanupOrphanedInline',
      { documentId: docId, currentUrls: [] },
      memberActor,
    );
    expect(cleaned).toBe(1);
    expect(env.state.blobs.has('editor-uploads:mem_1/inline1.png')).toBe(false);

    // Purge expired uploads (>3 days old)
    await env.adapters.blobs.putObject('attachments', 'owner_1/old.txt', new TextEncoder().encode('ok'), 'text/plain');
    const oldUp = await kernel.executeCommand<UploadEntity>(
      'uploads.confirmUpload',
      {
        key: 'owner_1/old.txt',
        context: UploadContext.DOCUMENT_ATTACHMENT,
        filename: 'old.txt',
        mimeType: 'text/plain',
        size: 2,
        projectId: 'proj_1',
      },
      ownerActor,
    );
    await kernel.executeCommand('uploads.delete', { id: oldUp.id }, ownerActor);
    env.advanceTime(4 * 24 * 60 * 60 * 1000);
    expect(await kernel.executeCommand<number>('uploads.purgeExpired', {}, ownerActor)).toBe(1);
    await expect(
      kernel.executeCommand('uploads.delete', { id: 'missing' }, ownerActor),
    ).rejects.toThrow(NotFoundError);

    // Admin/owner can soft-delete a member's upload and emptyTrash(workspaceId) purges workspace-wide uploads
    await env.adapters.blobs.putObject('attachments', 'mem_1/team.txt', new TextEncoder().encode('team'), 'text/plain');
    const memberUp = await kernel.executeCommand<UploadEntity>(
      'uploads.confirmUpload',
      {
        key: 'mem_1/team.txt',
        context: UploadContext.DOCUMENT_ATTACHMENT,
        filename: 'team.txt',
        mimeType: 'text/plain',
        size: 4,
        projectId: 'proj_1',
      },
      memberActor,
    );
    await kernel.executeCommand('uploads.delete', { id: memberUp.id }, ownerActor);
    expect(
      await kernel.executeCommand<number>(
        'uploads.emptyTrash',
        { workspaceId: 'org_1' },
        ownerActor,
      ),
    ).toBe(1);
    expect(env.state.uploads.has(memberUp.id)).toBe(false);
  });
});
