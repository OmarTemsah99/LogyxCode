import { describe, expect, it } from '@jest/globals';
import {
  BoardType,
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  createThoughtBubblePlugin,
  type ActorContext,
  type ThoughtBubbleEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

const memberActor: ActorContext = {
  userId: 'u_member',
  name: 'Member',
  email: 'member@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const viewerActor: ActorContext = {
  userId: 'u_viewer',
  name: 'Viewer',
  email: 'viewer@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const outsiderActor: ActorContext = {
  userId: 'u_outsider',
  name: 'Outsider',
  email: 'outsider@logyx.dev',
  mode: 'cloud',
};

async function setupKernel() {
  const env = createInMemoryAdapters(BASE_TIME);
  env.state.organizations.set('org_1', {
    id: 'org_1',
    name: 'Org One',
    slug: 'org-one',
    logo: null,
    metadata: null,
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_1:u_member', {
    id: 'm_1',
    organizationId: 'org_1',
    userId: 'u_member',
    role: 'member',
    email: 'member@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_1:u_viewer', {
    id: 'm_2',
    organizationId: 'org_1',
    userId: 'u_viewer',
    role: 'viewer',
    email: 'viewer@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.projects.set('proj_1', {
    id: 'proj_1',
    name: 'Proj 1',
    organizationId: 'org_1',
    authorId: 'u_member',
    position: 0,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    deletedAt: null,
  });
  const boardA = await env.adapters.repos.thoughtsBoards.create({
    id: 'board_a',
    type: BoardType.TEAM,
    projectId: 'proj_1',
  });
  const boardB = await env.adapters.repos.thoughtsBoards.create({
    id: 'board_b',
    type: BoardType.PERSONAL,
    userId: 'u_outsider',
  });

  const kernel = new LogyxKernel(env.adapters);
  kernel.registerPlugin(createThoughtBubblePlugin());
  await kernel.boot();
  return { ...env, kernel, boardA, boardB };
}

describe('core.thought-bubble plugin', () => {
  it('supports getById, create, update, updatePosition, and updateSize', async () => {
    const { kernel, state, boardA } = await setupKernel();

    const bubble = await kernel.executeCommand<ThoughtBubbleEntity>(
      'thoughtBubble.create',
      { thoughtsBoardId: boardA.id, positionX: 10, positionY: 20, label: 'Main' },
      memberActor,
    );
    expect(bubble.width).toBe(600);
    expect(bubble.height).toBe(500);

    const fetched = await kernel.executeQuery<ThoughtBubbleEntity>(
      'thoughtBubble.getById',
      { id: bubble.id },
      viewerActor,
    );
    expect(fetched.label).toBe('Main');

    await expect(
      kernel.executeQuery('thoughtBubble.getById', { id: 'missing' }, viewerActor),
    ).rejects.toThrow('Bubble not found');
    await expect(
      kernel.executeQuery('thoughtBubble.getById', { id: bubble.id }, outsiderActor),
    ).rejects.toThrow(ForbiddenError);

    const updated = await kernel.executeCommand<ThoughtBubbleEntity>(
      'thoughtBubble.update',
      { id: bubble.id, label: 'Renamed', color: '#22c55e' },
      memberActor,
    );
    expect(updated.label).toBe('Renamed');
    expect(updated.color).toBe('#22c55e');

    const moved = await kernel.executeCommand<ThoughtBubbleEntity>(
      'thoughtBubble.updatePosition',
      { id: bubble.id, positionX: 50, positionY: 60 },
      memberActor,
    );
    expect(moved.positionX).toBe(50);
    expect(moved.positionY).toBe(60);

    const resized = await kernel.executeCommand<ThoughtBubbleEntity>(
      'thoughtBubble.updateSize',
      { id: bubble.id, width: 800, height: 640 },
      memberActor,
    );
    expect(resized.width).toBe(800);
    expect(resized.height).toBe(640);
    expect(state.publishedEvents.every((e) => e.topic === 'documentUpdated')).toBe(true);
  });

  it('releases or deletes child fokeras and ungroups sub-bubbles atomically on delete', async () => {
    const { kernel, adapters, boardA } = await setupKernel();
    const parent = await kernel.executeCommand<ThoughtBubbleEntity>(
      'thoughtBubble.create',
      { thoughtsBoardId: boardA.id, positionX: 0, positionY: 0, label: 'Parent' },
      memberActor,
    );
    const child = await kernel.executeCommand<ThoughtBubbleEntity>(
      'thoughtBubble.create',
      {
        thoughtsBoardId: boardA.id,
        positionX: 10,
        positionY: 10,
        thoughtBubbleId: parent.id,
      },
      memberActor,
    );
    const fokeraKeep = await adapters.repos.fokeras.create({
      thoughtsBoardId: boardA.id,
      positionX: 1,
      positionY: 1,
      thoughtBubbleId: parent.id,
    });

    await kernel.executeCommand(
      'thoughtBubble.delete',
      { id: parent.id, deleteFokeras: false },
      memberActor,
    );
    expect(await adapters.repos.thoughtBubbles.findById(parent.id)).toBeNull();
    expect((await adapters.repos.thoughtBubbles.findById(child.id))?.thoughtBubbleId).toBeNull();
    expect((await adapters.repos.fokeras.findById(fokeraKeep.id))?.thoughtBubbleId).toBeNull();

    const fokeraDelete = await adapters.repos.fokeras.create({
      thoughtsBoardId: boardA.id,
      positionX: 2,
      positionY: 2,
      thoughtBubbleId: child.id,
    });
    await kernel.executeCommand(
      'thoughtBubble.delete',
      { id: child.id, deleteFokeras: true },
      memberActor,
    );
    expect(await adapters.repos.fokeras.findById(fokeraDelete.id)).toBeNull();

    await expect(
      kernel.executeCommand(
        'thoughtBubble.delete',
        { id: 'missing', deleteFokeras: false },
        memberActor,
      ),
    ).rejects.toThrow(NotFoundError);
  });

  it('enforces permissions across all unique affected boards on deleteMany', async () => {
    const { kernel, adapters, boardA, boardB } = await setupKernel();
    const bA = await adapters.repos.thoughtBubbles.create({
      thoughtsBoardId: boardA.id,
      positionX: 0,
      positionY: 0,
    });
    const bB = await adapters.repos.thoughtBubbles.create({
      thoughtsBoardId: boardB.id,
      positionX: 0,
      positionY: 0,
    });

    expect(
      await kernel.executeCommand<boolean>(
        'thoughtBubble.deleteMany',
        { ids: [], deleteFokeras: false },
        memberActor,
      ),
    ).toBe(true);

    await expect(
      kernel.executeCommand(
        'thoughtBubble.deleteMany',
        { ids: [bA.id, bB.id], deleteFokeras: true },
        memberActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    expect(await adapters.repos.thoughtBubbles.findById(bA.id)).not.toBeNull();
    expect(await adapters.repos.thoughtBubbles.findById(bB.id)).not.toBeNull();

    expect(
      await kernel.executeCommand<boolean>(
        'thoughtBubble.deleteMany',
        { ids: [bA.id], deleteFokeras: false },
        memberActor,
      ),
    ).toBe(true);
    expect(await adapters.repos.thoughtBubbles.findById(bA.id)).toBeNull();
  });
});
