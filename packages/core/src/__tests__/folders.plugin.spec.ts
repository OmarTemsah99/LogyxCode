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
    expect(deleted.map((f) => f.id)).toEqual([root.id]);

    await expect(
      kernel.executeCommand('folders.restore', { id: root.id }, memberActor),
    ).rejects.toThrow(UnauthorizedError);

    const restored = await kernel.executeCommand<FolderEntity>(
      'folders.restore',
      { id: root.id },
      adminActor,
    );
    expect(restored.deletedAt).toBeNull();

    // Purge after 7 days
    await kernel.executeCommand('folders.delete', { id: root.id }, memberActor);
    env.advanceTime(FOLDER_TRASH_RETENTION_MS + 1000);
    expect(await kernel.executeCommand<number>('folders.purgeExpired', {}, adminActor)).toBe(1);
    expect(env.state.folders.has(root.id)).toBe(false);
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
