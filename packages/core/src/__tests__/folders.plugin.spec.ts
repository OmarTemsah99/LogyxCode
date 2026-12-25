import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  FOLDER_TRASH_RETENTION_MS,
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  createFoldersPlugin,
  isFolderDescendant,
  type ActorContext,
  type FolderEntity,
} from '../index.js';
import {
  collectDescendantFolderIds,
  isSameDeleteBatch,
} from '../plugins/folders/folders.plugin.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');
const adminActor: ActorContext = { userId: 'u_admin', activeOrganizationId: 'org_1', mode: 'cloud' };
const memberActor: ActorContext = { userId: 'u_member', activeOrganizationId: 'org_1', mode: 'cloud' };
const otherMemberActor: ActorContext = { userId: 'u_member2', activeOrganizationId: 'org_1', mode: 'cloud' };
const viewerActor: ActorContext = { userId: 'u_viewer', activeOrganizationId: 'org_1', mode: 'cloud' };
const outsiderActor: ActorContext = { userId: 'u_out', mode: 'cloud' };

describe('FoldersPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    env = createInMemoryAdapters(BASE_TIME);
    env.state.members.set('org_1:u_admin', { id: 'm_1', organizationId: 'org_1', userId: 'u_admin', role: 'admin', email: null, createdAt: BASE_TIME });
    env.state.members.set('org_1:u_member', { id: 'm_2', organizationId: 'org_1', userId: 'u_member', role: 'member', email: null, createdAt: BASE_TIME });
    env.state.members.set('org_1:u_member2', { id: 'm_3', organizationId: 'org_1', userId: 'u_member2', role: 'member', email: null, createdAt: BASE_TIME });
    env.state.members.set('org_1:u_viewer', { id: 'm_4', organizationId: 'org_1', userId: 'u_viewer', role: 'viewer', email: null, createdAt: BASE_TIME });
    env.state.projects.set('proj_1', {
      id: 'proj_1',
      name: 'Proj 1',
      organizationId: 'org_1',
      authorId: 'u_admin',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createFoldersPlugin());
    await kernel.boot();
  });

  it('enforces viewer restrictions, author-or-admin deletes, admin restores, and cycle-safe moves', async () => {
    await expect(
      kernel.executeCommand('folders.create', { name: 'Denied', projectId: 'proj_1' }, viewerActor),
    ).rejects.toThrow(ForbiddenError);

    const root = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      { name: 'Root', projectId: 'proj_1' },
      memberActor,
    );
    const child = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      { name: 'Child', projectId: 'proj_1', parentId: root.id },
      memberActor,
    );
    const grandchild = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      { name: 'Grandchild', projectId: 'proj_1', parentId: child.id },
      memberActor,
    );

    await expect(
      kernel.executeQuery('folders.listByProject', { projectId: 'proj_1' }, outsiderActor),
    ).rejects.toThrow('Unauthorized access to project folders');

    const byProject = await kernel.executeQuery<FolderEntity[]>(
      'folders.listByProject',
      { projectId: 'proj_1' },
      viewerActor,
    );
    expect(byProject).toHaveLength(3);

    expect(
      await kernel.executeQuery<boolean>(
        'folders.isDescendant',
        { ancestorId: root.id, potentialDescendantId: grandchild.id },
        viewerActor,
      ),
    ).toBe(true);

    // Self-move and descendant-move rejected
    await expect(
      kernel.executeCommand('folders.move', { id: root.id, parentId: root.id }, memberActor),
    ).rejects.toThrow(ValidationError);
    await expect(
      kernel.executeCommand('folders.move', { id: root.id, parentId: grandchild.id }, memberActor),
    ).rejects.toThrow('Cannot move folder into itself');

    // Valid reparent to top level
    const moved = await kernel.executeCommand<FolderEntity>(
      'folders.move',
      { id: grandchild.id, parentId: null },
      memberActor,
    );
    expect(moved.parentId).toBeNull();

    // Another member cannot delete someone else's folder
    await expect(
      kernel.executeCommand('folders.delete', { id: root.id }, otherMemberActor),
    ).rejects.toThrow('Unauthorized: You can only delete your own folders');

    // Admin can delete and restore
    await kernel.executeCommand('folders.delete', { id: root.id }, adminActor);
    await expect(
      kernel.executeQuery('folders.getById', { id: root.id }, adminActor),
    ).rejects.toThrow(NotFoundError);

    const deleted = await kernel.executeQuery<FolderEntity[]>(
      'folders.listDeleted',
      { workspaceId: 'org_1' },
      adminActor,
    );
    expect(deleted.map((f) => f.id)).toEqual([root.id, child.id]);

    await expect(
      kernel.executeCommand('folders.restore', { id: root.id }, memberActor),
    ).rejects.toThrow(UnauthorizedError);

    const restored = await kernel.executeCommand<FolderEntity>(
      'folders.restore',
      { id: root.id },
      adminActor,
    );
    expect(restored.deletedAt).toBeNull();
    expect(env.state.folders.get(child.id)?.deletedAt).toBeNull();

    // Purge after 7 days
    await kernel.executeCommand('folders.delete', { id: root.id }, memberActor);
    env.advanceTime(FOLDER_TRASH_RETENTION_MS + 1000);
    expect(await kernel.executeCommand<number>('folders.purgeExpired', {}, adminActor)).toBe(2);
    expect(env.state.folders.has(root.id)).toBe(false);
    expect(env.state.folders.has(child.id)).toBe(false);
  });

  it('cascades soft delete and batched restore across subtree folders, documents, and uploads with outbox entries', async () => {
    const parent = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      { name: 'Parent', projectId: 'proj_1' },
      adminActor,
    );
    const child = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      { name: 'Child', projectId: 'proj_1', parentId: parent.id },
      adminActor,
    );
    const siblingFolder = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      { name: 'Sibling', projectId: 'proj_1' },
      adminActor,
    );

    const parentDoc = await env.adapters.repos.documents.create({
      name: 'Parent Doc',
      authorId: 'u_admin',
      projectId: 'proj_1',
      folderId: parent.id,
    });
    const childDoc = await env.adapters.repos.documents.create({
      name: 'Child Doc',
      authorId: 'u_admin',
      projectId: 'proj_1',
      folderId: child.id,
    });
    const siblingDoc = await env.adapters.repos.documents.create({
      name: 'Sibling Doc',
      authorId: 'u_admin',
      projectId: 'proj_1',
      folderId: siblingFolder.id,
    });
    const earlierDeletedDoc = await env.adapters.repos.documents.create({
      name: 'Earlier Deleted Doc',
      authorId: 'u_admin',
      projectId: 'proj_1',
      folderId: parent.id,
    });
    const earlierDeletedAt = new Date(BASE_TIME.getTime());
    await env.adapters.repos.documents.softDelete(
      earlierDeletedDoc.id,
      earlierDeletedAt,
    );

    const childFolderUpload = await env.adapters.repos.uploads.create({
      key: 'uploads/child-folder.png',
      url: 'https://cdn.test/child-folder.png',
      filename: 'child-folder.png',
      mimeType: 'image/png',
      size: 100,
      type: 'IMAGE',
      context: 'DOCUMENT_ATTACHMENT',
      uploadedBy: 'u_admin',
      projectId: 'proj_1',
      folderId: child.id,
      documentId: null,
    });
    const parentDocUpload = await env.adapters.repos.uploads.create({
      key: 'uploads/parent-doc.png',
      url: 'https://cdn.test/parent-doc.png',
      filename: 'parent-doc.png',
      mimeType: 'image/png',
      size: 200,
      type: 'IMAGE',
      context: 'DOCUMENT_ATTACHMENT',
      uploadedBy: 'u_admin',
      projectId: 'proj_1',
      folderId: null,
      documentId: parentDoc.id,
    });
    const siblingUpload = await env.adapters.repos.uploads.create({
      key: 'uploads/sibling.png',
      url: 'https://cdn.test/sibling.png',
      filename: 'sibling.png',
      mimeType: 'image/png',
      size: 300,
      type: 'IMAGE',
      context: 'DOCUMENT_ATTACHMENT',
      uploadedBy: 'u_admin',
      projectId: 'proj_1',
      folderId: null,
      documentId: siblingDoc.id,
    });
    const earlierDeletedUpload = await env.adapters.repos.uploads.create({
      key: 'uploads/earlier-deleted.png',
      url: 'https://cdn.test/earlier-deleted.png',
      filename: 'earlier-deleted.png',
      mimeType: 'image/png',
      size: 400,
      type: 'IMAGE',
      context: 'DOCUMENT_ATTACHMENT',
      uploadedBy: 'u_admin',
      projectId: 'proj_1',
      folderId: parent.id,
      documentId: null,
    });
    await env.adapters.repos.uploads.softDelete(
      earlierDeletedUpload.id,
      earlierDeletedAt,
    );

    env.advanceTime(10_000);
    const cascadeDeletedAt = new Date(BASE_TIME.getTime() + 10_000);
    env.state.outbox = [];

    await kernel.executeCommand('folders.delete', { id: parent.id }, adminActor);

    expect(env.state.folders.get(parent.id)?.deletedAt).toEqual(cascadeDeletedAt);
    expect(env.state.folders.get(child.id)?.deletedAt).toEqual(cascadeDeletedAt);
    expect(env.state.folders.get(siblingFolder.id)?.deletedAt).toBeNull();
    expect(env.state.documents.get(parentDoc.id)?.deletedAt).toEqual(cascadeDeletedAt);
    expect(env.state.documents.get(childDoc.id)?.deletedAt).toEqual(cascadeDeletedAt);
    expect(env.state.documents.get(siblingDoc.id)?.deletedAt).toBeNull();
    expect(env.state.documents.get(earlierDeletedDoc.id)?.deletedAt).toEqual(earlierDeletedAt);
    expect(env.state.uploads.get(childFolderUpload.id)?.deletedAt).toEqual(cascadeDeletedAt);
    expect(env.state.uploads.get(parentDocUpload.id)?.deletedAt).toEqual(cascadeDeletedAt);
    expect(env.state.uploads.get(siblingUpload.id)?.deletedAt).toBeNull();
    expect(env.state.uploads.get(earlierDeletedUpload.id)?.deletedAt).toEqual(earlierDeletedAt);

    const deleteSummary = env.state.outbox
      .map((entry) => `${entry.entityType}:${entry.operation}:${entry.entityId}`)
      .sort();
    expect(deleteSummary).toEqual(
      [
        `document:delete:${childDoc.id}`,
        `document:delete:${parentDoc.id}`,
        `folder:delete:${child.id}`,
        `folder:delete:${parent.id}`,
        `upload:delete:${childFolderUpload.id}`,
        `upload:delete:${parentDocUpload.id}`,
      ].sort(),
    );
    expect(
      env.state.outbox.filter(
        (entry) => entry.entityType === 'folder' && entry.entityId === parent.id,
      ),
    ).toHaveLength(1);
    for (const entry of env.state.outbox) {
      expect(entry.workspaceId).toBe('org_1');
      expect(entry.actorId).toBe('u_admin');
      expect(entry.payload).toEqual({
        id: entry.entityId,
        projectId: 'proj_1',
        deletedAt: cascadeDeletedAt,
      });
    }

    env.advanceTime(5_000);
    env.state.outbox = [];

    const restored = await kernel.executeCommand<FolderEntity>(
      'folders.restore',
      { id: parent.id },
      adminActor,
    );
    expect(restored.deletedAt).toBeNull();
    expect(env.state.folders.get(child.id)?.deletedAt).toBeNull();
    expect(env.state.documents.get(parentDoc.id)?.deletedAt).toBeNull();
    expect(env.state.documents.get(childDoc.id)?.deletedAt).toBeNull();
    expect(env.state.uploads.get(childFolderUpload.id)?.deletedAt).toBeNull();
    expect(env.state.uploads.get(parentDocUpload.id)?.deletedAt).toBeNull();

    // Sibling untouched and earlier independent deletions remain deleted
    expect(env.state.folders.get(siblingFolder.id)?.deletedAt).toBeNull();
    expect(env.state.documents.get(siblingDoc.id)?.deletedAt).toBeNull();
    expect(env.state.uploads.get(siblingUpload.id)?.deletedAt).toBeNull();
    expect(env.state.documents.get(earlierDeletedDoc.id)?.deletedAt).toEqual(earlierDeletedAt);
    expect(env.state.uploads.get(earlierDeletedUpload.id)?.deletedAt).toEqual(earlierDeletedAt);

    const restoreSummary = env.state.outbox
      .map((entry) => `${entry.entityType}:${entry.operation}:${entry.entityId}`)
      .sort();
    expect(restoreSummary).toEqual(
      [
        `document:upsert:${childDoc.id}`,
        `document:upsert:${parentDoc.id}`,
        `folder:upsert:${child.id}`,
        `folder:upsert:${parent.id}`,
        `upload:upsert:${childFolderUpload.id}`,
        `upload:upsert:${parentDocUpload.id}`,
      ].sort(),
    );
    expect(
      env.state.outbox.filter(
        (entry) => entry.entityType === 'folder' && entry.entityId === parent.id,
      ),
    ).toHaveLength(1);
    const uploadOutboxEntries = env.state.outbox.filter(
      (entry) => entry.entityType === 'upload',
    );
    for (const entry of uploadOutboxEntries) {
      expect(entry.payload.deletedAt).toBeNull();
      expect(entry.payload).not.toHaveProperty('user');
      expect(entry.payload).not.toHaveProperty('project');
      expect(entry.payload).not.toHaveProperty('document');
      expect(entry.payload).not.toHaveProperty('folder');
    }
  });

  it('collects descendant folder ids safely across cycles and checks delete batch window', () => {
    const cyclicFolders: FolderEntity[] = [
      {
        id: 'cyc_a',
        name: 'A',
        projectId: 'proj_1',
        authorId: 'u_admin',
        parentId: 'cyc_b',
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      },
      {
        id: 'cyc_b',
        name: 'B',
        projectId: 'proj_1',
        authorId: 'u_admin',
        parentId: 'cyc_a',
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      },
      {
        id: 'cyc_c',
        name: 'C',
        projectId: 'proj_1',
        authorId: 'u_admin',
        parentId: 'cyc_b',
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      },
    ];
    expect(Array.from(collectDescendantFolderIds('cyc_a', cyclicFolders)).sort()).toEqual([
      'cyc_a',
      'cyc_b',
      'cyc_c',
    ]);
    expect(Array.from(collectDescendantFolderIds('isolated', cyclicFolders))).toEqual([
      'isolated',
    ]);

    expect(isSameDeleteBatch(BASE_TIME, new Date(BASE_TIME.getTime() + 2_000))).toBe(true);
    expect(isSameDeleteBatch(BASE_TIME, new Date(BASE_TIME.getTime() - 2_000))).toBe(true);
    expect(isSameDeleteBatch(BASE_TIME, new Date(BASE_TIME.getTime() + 2_001))).toBe(false);
    expect(isSameDeleteBatch(null, BASE_TIME)).toBe(false);
    expect(isSameDeleteBatch(BASE_TIME, undefined)).toBe(false);
    expect(isSameDeleteBatch(new Date('invalid'), BASE_TIME)).toBe(false);
  });

  it('terminates safely if pre-existing parent pointers form a cycle', async () => {
    env.state.folders.set('cyc_a', {
      id: 'cyc_a',
      name: 'A',
      projectId: 'proj_1',
      authorId: 'u_admin',
      parentId: 'cyc_b',
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    env.state.folders.set('cyc_b', {
      id: 'cyc_b',
      name: 'B',
      projectId: 'proj_1',
      authorId: 'u_admin',
      parentId: 'cyc_a',
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    expect(await isFolderDescendant(env.adapters.repos.folders, 'cyc_z', 'cyc_a')).toBe(false);
  });
});
