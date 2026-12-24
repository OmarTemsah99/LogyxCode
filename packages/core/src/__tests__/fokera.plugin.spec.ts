import { describe, expect, it } from '@jest/globals';
import {
  BoardType,
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  createFokeraPlugin,
  type ActorContext,
  type FokeraEntity,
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
    userId: 'u_member',
  });

  const kernel = new LogyxKernel(env.adapters);
  kernel.registerPlugin(createFokeraPlugin());
  await kernel.boot();
  return { ...env, kernel, boardA, boardB };
}

describe('core.fokera plugin', () => {
  it('supports create, updates, workspace listing, notifications, and events', async () => {
    const { kernel, state, boardA, advanceTime } = await setupKernel();

    const f1 = await kernel.executeCommand<FokeraEntity>(
      'fokera.create',
      { thoughtsBoardId: boardA.id, positionX: 10, positionY: 20, name: 'First' },
      memberActor,
    );
    expect(f1.width).toBe(400);
    expect(f1.height).toBe(300);

    advanceTime(1000);
    const f2 = await kernel.executeCommand<FokeraEntity>(
      'fokera.create',
      { thoughtsBoardId: boardA.id, positionX: 30, positionY: 40 },
      memberActor,
    );

    const renamed = await kernel.executeCommand<FokeraEntity>(
      'fokera.updateName',
      { id: f1.id, name: 'Renamed Node' },
      memberActor,
    );
    expect(renamed.name).toBe('Renamed Node');

    const withContent = await kernel.executeCommand<FokeraEntity>(
      'fokera.updateContent',
      { id: f1.id, content: [{ type: 'paragraph', text: 'hello' }] },
      memberActor,
    );
    expect(withContent.content).toEqual([{ type: 'paragraph', text: 'hello' }]);
    expect(
      state.notifications.filter((n) => n.type === 'FOKERA_UPDATED' && n.recipientId === 'u_viewer'),
    ).toHaveLength(2);

    const moved = await kernel.executeCommand<FokeraEntity>(
      'fokera.updatePosition',
      { id: f1.id, positionX: 99, positionY: 88, thoughtBubbleId: 'b_1' },
      memberActor,
    );
    expect(moved.positionX).toBe(99);
    expect(moved.thoughtBubbleId).toBe('b_1');

    const resized = await kernel.executeCommand<FokeraEntity>(
      'fokera.updateSize',
      { id: f1.id, width: 550, height: 420 },
      memberActor,
    );
    expect(resized.width).toBe(550);

    const colored = await kernel.executeCommand<FokeraEntity>(
      'fokera.updateColor',
      { id: f1.id, color: '#0ea5e9' },
      memberActor,
    );
    expect(colored.color).toBe('#0ea5e9');

    const assigned = await kernel.executeCommand<FokeraEntity>(
      'fokera.assignToBubble',
      { id: f1.id, thoughtBubbleId: null },
      memberActor,
    );
    expect(assigned.thoughtBubbleId).toBeNull();

    const listNoContent = await kernel.executeQuery<FokeraEntity[]>(
      'fokera.listByWorkspace',
      { workspaceId: 'org_1', projectId: 'proj_1' },
      viewerActor,
    );
    expect(listNoContent.map((f) => f.id)).toEqual([f2.id, f1.id]);
    expect(listNoContent[1]?.content).toBeUndefined();

    const listWithContent = await kernel.executeQuery<FokeraEntity[]>(
      'fokera.listByWorkspace',
      { workspaceId: 'org_1', includeContent: true },
      viewerActor,
    );
    expect(listWithContent[1]?.content).toEqual([{ type: 'paragraph', text: 'hello' }]);

    await expect(
      kernel.executeQuery(
        'fokera.listByWorkspace',
        { workspaceId: 'org_1' },
        outsiderActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    expect(state.publishedEvents.every((e) => e.topic === 'documentUpdated')).toBe(true);
  });

  it('enforces not-found and cross-board ownership errors on delete and deleteMany', async () => {
    const { kernel, adapters, boardA, boardB } = await setupKernel();
    const fa = await kernel.executeCommand<FokeraEntity>(
      'fokera.create',
      { thoughtsBoardId: boardA.id, positionX: 0, positionY: 0, name: 'A' },
      memberActor,
    );
    const fa2 = await kernel.executeCommand<FokeraEntity>(
      'fokera.create',
      { thoughtsBoardId: boardA.id, positionX: 5, positionY: 5, name: 'A2' },
      memberActor,
    );
    const fb = await kernel.executeCommand<FokeraEntity>(
      'fokera.create',
      { thoughtsBoardId: boardB.id, positionX: 0, positionY: 0, name: 'B' },
      memberActor,
    );

    await expect(
      kernel.executeCommand(
        'fokera.updateName',
        { id: 'missing', name: 'X' },
        memberActor,
      ),
    ).rejects.toThrow('Fokera not found');

    await expect(
      kernel.executeCommand(
        'fokera.delete',
        { id: fb.id, boardId: boardA.id, strings: [] },
        memberActor,
      ),
    ).rejects.toThrow('Fokera does not belong to the specified board');

    await expect(
      kernel.executeCommand(
        'fokera.deleteMany',
        { ids: [fa.id, 'missing'], boardId: boardA.id, strings: [] },
        memberActor,
      ),
    ).rejects.toThrow('One or more Fokeras not found');

    await expect(
      kernel.executeCommand(
        'fokera.deleteMany',
        { ids: [fa.id, fb.id], boardId: boardA.id, strings: [] },
        memberActor,
      ),
    ).rejects.toThrow('One or more Fokeras do not belong to the specified board');

    await expect(
      kernel.executeCommand(
        'fokera.delete',
        { id: fa.id, boardId: boardA.id, strings: [] },
        viewerActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    expect(
      await kernel.executeCommand<boolean>(
        'fokera.delete',
        {
          id: fa.id,
          boardId: boardA.id,
          strings: [{ fromFokeraId: 'x', toFokeraId: 'y' }],
        },
        memberActor,
      ),
    ).toBe(true);
    expect(await adapters.repos.fokeras.findById(fa.id)).toBeNull();
    expect((await adapters.repos.thoughtsBoards.findById(boardA.id))?.strings).toHaveLength(1);

    expect(
      await kernel.executeCommand<boolean>(
        'fokera.deleteMany',
        { ids: [fa2.id], boardId: boardA.id, strings: [] },
        memberActor,
      ),
    ).toBe(true);
    expect(await adapters.repos.fokeras.listByBoard(boardA.id)).toHaveLength(0);
    expect((await adapters.repos.thoughtsBoards.findById(boardA.id))?.strings).toEqual([]);

    await expect(
      kernel.executeCommand(
        'fokera.delete',
        { id: 'missing', boardId: boardA.id, strings: [] },
        memberActor,
      ),
    ).rejects.toThrow(NotFoundError);
  });
});
