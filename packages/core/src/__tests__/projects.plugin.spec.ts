import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ForbiddenError,
  LogyxKernel,
  MAX_ACTIVE_PROJECTS_PER_WORKSPACE,
  NotFoundError,
  TRASH_RETENTION_MS,
  UnauthorizedError,
  createProjectsPlugin,
  type ActorContext,
  type ProjectEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');
const adminActor: ActorContext = { userId: 'u_admin', activeOrganizationId: 'org_1', mode: 'cloud' };
const memberActor: ActorContext = { userId: 'u_member', activeOrganizationId: 'org_1', mode: 'cloud' };
const outsiderActor: ActorContext = { userId: 'u_out', mode: 'cloud' };

describe('ProjectsPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    env = createInMemoryAdapters(BASE_TIME);
    env.state.members.set('org_1:u_admin', {
      id: 'm_1',
      organizationId: 'org_1',
      userId: 'u_admin',
      role: 'admin',
      email: 'admin@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.members.set('org_1:u_member', {
      id: 'm_2',
      organizationId: 'org_1',
      userId: 'u_member',
      role: 'member',
      email: 'member@logyx.dev',
      createdAt: BASE_TIME,
    });
    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createProjectsPlugin());
    await kernel.boot();
  });

  it('enforces admin role and 5-project active workspace quota', async () => {
    await expect(
      kernel.executeCommand('projects.create', { workspaceId: 'org_1', name: 'Denied' }, memberActor),
    ).rejects.toThrow(ForbiddenError);

    for (let i = 0; i < MAX_ACTIVE_PROJECTS_PER_WORKSPACE; i++) {
      await kernel.executeCommand(
        'projects.create',
        { workspaceId: 'org_1', name: `Project ${i}`, position: i },
        adminActor,
      );
    }

    await expect(
      kernel.executeCommand('projects.create', { workspaceId: 'org_1', name: 'Overflow' }, adminActor),
    ).rejects.toThrow('Workspace limit reached. A workspace can only have up to 5 active projects.');

    const mine = await kernel.executeQuery<ProjectEntity[]>(
      'projects.listMine',
      { workspaceId: 'org_1' },
      memberActor,
    );
    expect(mine).toHaveLength(5);
  });

  it('supports getById, update, rename, soft delete, listDeleted, restore, countDocuments, and purgeExpired', async () => {
    const project = await kernel.executeCommand<ProjectEntity>(
      'projects.create',
      { workspaceId: 'org_1', name: 'Core' },
      adminActor,
    );

    await env.adapters.repos.documents.create({
      name: 'Doc 1',
      authorId: 'u_admin',
      projectId: project.id,
    });
    expect(
      await kernel.executeQuery<number>('projects.countDocuments', { projectId: project.id }, memberActor),
    ).toBe(1);

    await expect(
      kernel.executeQuery('projects.getById', { id: project.id }, outsiderActor),
    ).rejects.toThrow(UnauthorizedError);

    await expect(
      kernel.executeCommand('projects.update', { id: project.id, name: 'Nope' }, memberActor),
    ).rejects.toThrow('Unauthorized: Only workspace owners and admins can update projects');

    await expect(
      kernel.executeCommand('projects.rename', { id: project.id, name: 'Nope' }, memberActor),
    ).rejects.toThrow('Unauthorized: Only workspace owners and admins can rename projects');

    const renamed = await kernel.executeCommand<ProjectEntity>(
      'projects.rename',
      { id: project.id, name: 'Core Renamed' },
      adminActor,
    );
    expect(renamed.name).toBe('Core Renamed');

    await expect(
      kernel.executeCommand('projects.delete', { id: project.id }, memberActor),
    ).rejects.toThrow('Unauthorized: Only workspace owners and admins can delete projects');

    await kernel.executeCommand('projects.delete', { id: project.id }, adminActor);
    await expect(
      kernel.executeQuery('projects.getById', { id: project.id }, adminActor),
    ).rejects.toThrow(NotFoundError);

    await expect(
      kernel.executeQuery('projects.listDeleted', { workspaceId: 'org_1' }, memberActor),
    ).rejects.toThrow(ForbiddenError);

    const deleted = await kernel.executeQuery<ProjectEntity[]>(
      'projects.listDeleted',
      { workspaceId: 'org_1' },
      adminActor,
    );
    expect(deleted.map((p) => p.id)).toEqual([project.id]);

    await expect(
      kernel.executeCommand('projects.restore', { id: project.id }, memberActor),
    ).rejects.toThrow('Unauthorized: Only workspace owners and admins can restore projects');

    const restored = await kernel.executeCommand<ProjectEntity>(
      'projects.restore',
      { id: project.id },
      adminActor,
    );
    expect(restored.deletedAt).toBeNull();

    // Soft-delete again and advance past 7 days to test purge
    await kernel.executeCommand('projects.delete', { id: project.id }, adminActor);
    env.advanceTime(TRASH_RETENTION_MS + 1000);
    expect(await kernel.executeCommand<number>('projects.purgeExpired', {}, adminActor)).toBe(1);
    expect(env.state.projects.has(project.id)).toBe(false);
  });
});
