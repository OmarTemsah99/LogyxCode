import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import {
  FOLDER_TRASH_RETENTION_MS,
  LogyxKernel,
  createFoldersPlugin,
  type ActorContext,
} from '@logyx/core';
import { createInMemoryAdapters } from '@logyx/core/testing';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { FoldersService } from './folders.service.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

const adminActor: ActorContext = {
  userId: 'u_admin',
  name: 'Admin',
  email: 'admin@logyx.dev',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

const memberActor: ActorContext = {
  userId: 'u_member',
  name: 'Member',
  email: 'member@logyx.dev',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

const otherMemberActor: ActorContext = {
  userId: 'u_member2',
  name: 'Other Member',
  email: 'member2@logyx.dev',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

const viewerActor: ActorContext = {
  userId: 'u_viewer',
  name: 'Viewer',
  email: 'viewer@logyx.dev',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

const outsiderActor: ActorContext = {
  userId: 'u_out',
  name: 'Outsider',
  email: 'out@logyx.dev',
  emailVerified: true,
  activeOrganizationId: null,
  mode: 'cloud',
  readOnly: false,
};

describe('FoldersService', () => {
  let service: FoldersService;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    let idSeq = 0;
    jest.mocked(createId).mockImplementation(() => `cuid-${++idSeq}`);

    env = createInMemoryAdapters(BASE_TIME);
    env.state.members.set('org1:u_admin', {
      id: 'm1',
      organizationId: 'org1',
      userId: 'u_admin',
      role: 'admin',
      email: 'admin@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.members.set('org1:u_member', {
      id: 'm2',
      organizationId: 'org1',
      userId: 'u_member',
      role: 'member',
      email: 'member@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.members.set('org1:u_member2', {
      id: 'm3',
      organizationId: 'org1',
      userId: 'u_member2',
      role: 'member',
      email: 'member2@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.members.set('org1:u_viewer', {
      id: 'm4',
      organizationId: 'org1',
      userId: 'u_viewer',
      role: 'viewer',
      email: 'viewer@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.projects.set('p1', {
      id: 'p1',
      name: 'Proj 1',
      authorId: 'u_admin',
      organizationId: 'org1',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });

    const kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createFoldersPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [FoldersService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<FoldersService>(FoldersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('folder', () => {
    it('should return an active folder for a workspace member', async () => {
      const created = await service.createFolder(
        { name: 'Folder 1', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );

      const result = await service.folder({ id: created.id }, false, viewerActor);
      expect(result?.id).toBe(created.id);
    });

    it('should throw BadRequestException when id is omitted', async () => {
      await expect(service.folder({}, false, memberActor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException when folder is soft deleted and includeDeleted is false', async () => {
      const created = await service.createFolder(
        { name: 'Folder 1', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );
      await service.deleteFolder({ id: created.id }, memberActor);

      await expect(
        service.folder({ id: created.id }, false, adminActor),
      ).rejects.toThrow(NotFoundException);

      const deleted = await service.folder({ id: created.id }, true, adminActor);
      expect(deleted?.deletedAt).toBeInstanceOf(Date);
    });
  });

  describe('folders', () => {
    it('should list folders via folders.list when actor is omitted', async () => {
      await service.createFolder(
        { name: 'F1', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );
      await service.createFolder(
        { name: 'F2', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );

      const result = await service.folders({ skip: 0, take: 1 });
      expect(result).toHaveLength(1);
    });

    it('should enforce membership via folders.listByProject when actor is provided', async () => {
      await service.createFolder(
        { name: 'F1', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );

      const allowed = await service.folders(
        { where: { projectId: 'p1' } },
        viewerActor,
      );
      expect(allowed).toHaveLength(1);

      await expect(
        service.folders({ where: { projectId: 'p1' } }, outsiderActor),
      ).rejects.toThrow('Unauthorized access to project folders');
    });
  });

  describe('createFolder / updateFolder / renameFolder', () => {
    it('should reject viewer writes and allow member updates and renames', async () => {
      await expect(
        service.createFolder(
          { name: 'Denied', projectId: 'p1', authorId: 'u_viewer' },
          viewerActor,
        ),
      ).rejects.toThrow(ForbiddenException);

      const created = await service.createFolder(
        { name: 'Initial', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );

      const updated = await service.updateFolder(
        { where: { id: created.id }, data: { name: 'Updated' } },
        memberActor,
      );
      expect(updated.name).toBe('Updated');

      const renamed = await service.renameFolder(
        { id: created.id, name: 'Renamed' },
        memberActor,
      );
      expect(renamed.name).toBe('Renamed');

      await expect(
        service.renameFolder({ id: created.id, name: 'Nope' }, viewerActor),
      ).rejects.toThrow(
        'Forbidden: Viewers cannot rename folders in this workspace',
      );
    });

    it('should reject createFolder when actor is explicitly null', async () => {
      await expect(
        service.createFolder(
          { name: 'Unauth', projectId: 'p1', authorId: 'u_member' },
          null,
        ),
      ).rejects.toThrow(GraphQLError);
    });

    it('should derive actor from authorId when actor is omitted', async () => {
      const created = await service.createFolder({
        name: 'Internal',
        projectId: 'p1',
        authorId: 'u_member',
      });
      expect(created.authorId).toBe('u_member');
    });
  });

  describe('moveFolder / isFolderDescendant', () => {
    it('should detect descendants and reject self or descendant moves', async () => {
      const root = await service.createFolder(
        { name: 'Root', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );
      const child = await service.createFolder(
        {
          name: 'Child',
          projectId: 'p1',
          authorId: 'u_member',
          parentId: root.id,
        },
        memberActor,
      );

      await expect(
        service.isFolderDescendant(root.id, child.id),
      ).resolves.toBe(true);
      await expect(
        service.isFolderDescendant(child.id, root.id),
      ).resolves.toBe(false);

      await expect(
        service.moveFolder({ id: root.id, parentId: root.id }, memberActor),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.moveFolder({ id: root.id, parentId: child.id }, memberActor),
      ).rejects.toThrow('Cannot move folder into itself');

      const moved = await service.moveFolder(
        { id: child.id, parentId: null },
        memberActor,
      );
      expect(moved.parentId).toBeNull();
    });
  });

  describe('deleteFolder / restoreFolder / deletedFolders / purgeExpiredFolders', () => {
    it('should enforce author-or-admin delete, admin restore, trash listing, and purge', async () => {
      const created = await service.createFolder(
        { name: 'Lifecycle', projectId: 'p1', authorId: 'u_member' },
        memberActor,
      );

      await expect(
        service.deleteFolder({ id: created.id }, otherMemberActor),
      ).rejects.toThrow('Unauthorized: You can only delete your own folders');

      const deleted = await service.deleteFolder({ id: created.id }, memberActor);
      expect(deleted.deletedAt).toBeInstanceOf(Date);

      const trash = await service.deletedFolders('org1', adminActor);
      expect(trash.map((f) => f.id)).toEqual([created.id]);

      await expect(
        service.restoreFolder({ id: created.id }, memberActor),
      ).rejects.toThrow(
        'Unauthorized: Only workspace owners and admins can restore folders',
      );

      const restored = await service.restoreFolder(
        { id: created.id },
        adminActor,
      );
      expect(restored.deletedAt).toBeNull();

      await service.deleteFolder({ id: created.id }, adminActor);
      env.advanceTime(FOLDER_TRASH_RETENTION_MS + 1000);
      await expect(service.purgeExpiredFolders()).resolves.toBe(1);
      expect(env.state.folders.has(created.id)).toBe(false);
    });
  });
});
