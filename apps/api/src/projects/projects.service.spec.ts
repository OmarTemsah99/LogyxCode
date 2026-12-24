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
  LogyxKernel,
  MAX_ACTIVE_PROJECTS_PER_WORKSPACE,
  TRASH_RETENTION_MS,
  createProjectsPlugin,
  type ActorContext,
} from '@logyx/core';
import { createInMemoryAdapters } from '@logyx/core/testing';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { ProjectsService } from './projects.service.js';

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

const outsiderActor: ActorContext = {
  userId: 'u_out',
  name: 'Outsider',
  email: 'out@logyx.dev',
  emailVerified: true,
  activeOrganizationId: null,
  mode: 'cloud',
  readOnly: false,
};

describe('ProjectsService', () => {
  let service: ProjectsService;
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

    const kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createProjectsPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [ProjectsService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('project', () => {
    it('should return an active project for a workspace member', async () => {
      const created = await service.createProject(
        { name: 'Proj 1', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      const result = await service.project({ id: created.id }, false, memberActor);
      expect(result).toEqual(created);
    });

    it('should return a soft-deleted project when includeDeleted is true', async () => {
      const created = await service.createProject(
        { name: 'Proj 2', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );
      await service.deleteProject({ id: created.id }, adminActor);

      await expect(
        service.project({ id: created.id }, false, adminActor),
      ).rejects.toThrow(NotFoundException);

      const deleted = await service.project({ id: created.id }, true, adminActor);
      expect(deleted?.deletedAt).toBeInstanceOf(Date);
    });

    it('should throw BadRequestException when id is omitted', async () => {
      await expect(service.project({}, false, adminActor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw UNAUTHORIZED GraphQLError for non-members', async () => {
      const created = await service.createProject(
        { name: 'Proj 1', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      await expect(
        service.project({ id: created.id }, false, outsiderActor),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('projects', () => {
    it('should list projects via projects.list when actor is omitted', async () => {
      await service.createProject(
        { name: 'Proj 1', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );
      await service.createProject(
        { name: 'Proj 2', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      const result = await service.projects({ skip: 0, take: 1 });
      expect(result).toHaveLength(1);
    });

    it('should enforce workspace membership via projects.listMine when actor is provided', async () => {
      await service.createProject(
        { name: 'Proj 1', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      const memberList = await service.projects(
        { where: { organizationId: 'org1' } },
        memberActor,
      );
      expect(memberList).toHaveLength(1);

      await expect(
        service.projects({ where: { organizationId: 'org1' } }, outsiderActor),
      ).rejects.toThrow(GraphQLError);

      await expect(
        service.projects({ where: { organizationId: 'org1' } }, null),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('createProject', () => {
    it('should create a project and enforce the 5-project active workspace limit', async () => {
      for (let i = 0; i < MAX_ACTIVE_PROJECTS_PER_WORKSPACE; i++) {
        const created = await service.createProject(
          {
            name: `Proj ${i}`,
            organizationId: 'org1',
            authorId: 'u_admin',
            position: i,
          },
          adminActor,
        );
        expect(created.organizationId).toBe('org1');
      }

      await expect(
        service.createProject(
          { name: 'Overflow', organizationId: 'org1', authorId: 'u_admin' },
          adminActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject creation by non-admin members', async () => {
      await expect(
        service.createProject(
          { name: 'Denied', organizationId: 'org1', authorId: 'u_member' },
          memberActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject creation when actor is explicitly null', async () => {
      await expect(
        service.createProject(
          { name: 'Unauth', organizationId: 'org1', authorId: 'u_admin' },
          null,
        ),
      ).rejects.toThrow(GraphQLError);
    });

    it('should derive actor from authorId when actor is omitted', async () => {
      const created = await service.createProject({
        name: 'Internal',
        organizationId: 'org1',
        authorId: 'u_admin',
      });
      expect(created.authorId).toBe('u_admin');
    });
  });

  describe('updateProject / renameProject', () => {
    it('should update and rename a project for workspace admins', async () => {
      const created = await service.createProject(
        { name: 'Initial', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      const updated = await service.updateProject(
        { where: { id: created.id }, data: { name: 'Updated', position: 3 } },
        adminActor,
      );
      expect(updated.name).toBe('Updated');
      expect(updated.position).toBe(3);

      const renamed = await service.renameProject(
        { id: created.id, name: 'Renamed' },
        adminActor,
      );
      expect(renamed.name).toBe('Renamed');
    });

    it('should reject updates and renames by non-admin members', async () => {
      const created = await service.createProject(
        { name: 'Initial', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      await expect(
        service.updateProject(
          { where: { id: created.id }, data: { name: 'Nope' } },
          memberActor,
        ),
      ).rejects.toThrow(
        'Unauthorized: Only workspace owners and admins can update projects',
      );

      await expect(
        service.renameProject({ id: created.id, name: 'Nope' }, memberActor),
      ).rejects.toThrow(
        'Unauthorized: Only workspace owners and admins can rename projects',
      );
    });
  });

  describe('deleteProject / restoreProject / deletedProjects / purgeExpiredProjects', () => {
    it('should soft delete, list deleted, restore, and purge expired projects', async () => {
      const created = await service.createProject(
        { name: 'Lifecycle', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );

      const deleted = await service.deleteProject({ id: created.id }, adminActor);
      expect(deleted.deletedAt).toBeInstanceOf(Date);

      const trash = await service.deletedProjects('org1', adminActor);
      expect(trash.map((p) => p.id)).toEqual([created.id]);

      const restored = await service.restoreProject(
        { id: created.id },
        adminActor,
      );
      expect(restored.deletedAt).toBeNull();

      await service.deleteProject({ id: created.id }, adminActor);
      env.advanceTime(TRASH_RETENTION_MS + 1000);
      await expect(service.purgeExpiredProjects()).resolves.toBe(1);
      expect(env.state.projects.has(created.id)).toBe(false);
    });
  });

  describe('countDocuments', () => {
    it('should return active document count for a project', async () => {
      const created = await service.createProject(
        { name: 'With Docs', organizationId: 'org1', authorId: 'u_admin' },
        adminActor,
      );
      await env.adapters.repos.documents.create({
        name: 'Doc 1',
        authorId: 'u_admin',
        projectId: created.id,
      });

      await expect(service.countDocuments(created.id)).resolves.toBe(1);
    });
  });
});
