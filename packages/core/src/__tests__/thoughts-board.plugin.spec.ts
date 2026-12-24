import { describe, expect, it } from '@jest/globals';
import {
  BoardType,
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  assertBoardPermission,
  createThoughtsBoardPlugin,
  resolveBoardCryptoScope,
  type ActorContext,
  type ThoughtsBoardEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

const ownerActor: ActorContext = {
  userId: 'u_owner',
  name: 'Owner User',
  email: 'owner@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const adminActor: ActorContext = {
  userId: 'u_admin',
  name: 'Admin User',
  email: 'admin@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const memberActor: ActorContext = {
  userId: 'u_member',
  name: 'Member User',
  email: 'member@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const viewerActor: ActorContext = {
  userId: 'u_viewer',
  name: 'Viewer User',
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

const readOnlyOwner: ActorContext = {
  ...ownerActor,
  readOnly: true,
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
  for (const [uid, role] of [
    ['u_owner', 'owner'],
    ['u_admin', 'admin'],
    ['u_member', 'member'],
    ['u_viewer', 'viewer'],
  ] as const) {
    env.state.members.set(`org_1:${uid}`, {
      id: `mem_${uid}`,
      organizationId: 'org_1',
      userId: uid,
      role,
      email: `${uid}@logyx.dev`,
      createdAt: BASE_TIME,
    });
  }
  env.state.projects.set('proj_1', {
    id: 'proj_1',
    name: 'Alpha',
    organizationId: 'org_1',
    authorId: 'u_owner',
    position: 0,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    deletedAt: null,
  });

  const kernel = new LogyxKernel(env.adapters);
  kernel.registerPlugin(createThoughtsBoardPlugin());
  await kernel.boot();
  return { ...env, kernel };
}

describe('core.thoughts-board plugin', () => {
  it('handles getOrCreateTeam, getByProject, getOrCreatePersonal, and shareToken lookups', async () => {
    const { kernel, adapters } = await setupKernel();

    expect(
      await kernel.executeQuery<ThoughtsBoardEntity | null>(
        'thoughtsBoard.getByProject',
        { projectId: 'proj_1' },
        memberActor,
      ),
    ).toBeNull();

    const team = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreateTeam',
      { projectId: 'proj_1' },
      viewerActor,
    );
    expect(team.type).toBe(BoardType.TEAM);
    expect(team.projectId).toBe('proj_1');
    expect(
      (
        await kernel.executeQuery<ThoughtsBoardEntity>(
          'thoughtsBoard.getOrCreateTeam',
          { projectId: 'proj_1' },
          memberActor,
        )
      ).id,
    ).toBe(team.id);
    expect(
      (
        await kernel.executeQuery<ThoughtsBoardEntity | null>(
          'thoughtsBoard.getByProject',
          { projectId: 'proj_1' },
          viewerActor,
        )
      )?.id,
    ).toBe(team.id);

    await expect(
      kernel.executeQuery(
        'thoughtsBoard.getByProject',
        { projectId: 'proj_1' },
        outsiderActor,
      ),
    ).rejects.toThrow(UnauthorizedError);

    const personal = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreatePersonal',
      {},
      ownerActor,
    );
    expect(personal.type).toBe(BoardType.PERSONAL);
    expect(personal.userId).toBe(ownerActor.userId);
    expect(
      (
        await kernel.executeQuery<ThoughtsBoardEntity>(
          'thoughtsBoard.getOrCreatePersonal',
          {},
          ownerActor,
        )
      ).id,
    ).toBe(personal.id);

    await adapters.repos.thoughtsBoards.update(personal.id, {
      shareToken: 'share_abc',
      isPublic: false,
    });
    expect(
      await kernel.executeQuery(
        'thoughtsBoard.findByShareToken',
        { shareToken: 'share_abc' },
        null,
      ),
    ).toBeNull();

    await kernel.executeCommand(
      'thoughtsBoard.togglePublic',
      { boardId: personal.id, isPublic: true },
      ownerActor,
    );
    expect(
      (
        await kernel.executeQuery<ThoughtsBoardEntity | null>(
          'thoughtsBoard.findByShareToken',
          { shareToken: 'share_abc' },
          null,
        )
      )?.id,
    ).toBe(personal.id);
  });

  it('enforces exact permission checks and crypto scope resolution', async () => {
    const { kernel, adapters } = await setupKernel();
    const team = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreateTeam',
      { projectId: 'proj_1' },
      ownerActor,
    );
    const personal = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreatePersonal',
      {},
      ownerActor,
    );

    expect(
      await kernel.executeQuery<boolean>(
        'thoughtsBoard.checkPermission',
        { boardId: team.id, minRole: 'member' },
        memberActor,
      ),
    ).toBe(true);

    await expect(
      assertBoardPermission(adapters.repos, 'missing', ownerActor.userId),
    ).rejects.toThrow('Board not found');
    await expect(
      assertBoardPermission(adapters.repos, personal.id, outsiderActor.userId),
    ).rejects.toThrow('Only the owner can modify this board');
    await expect(
      assertBoardPermission(adapters.repos, team.id, outsiderActor.userId),
    ).rejects.toThrow('You must be a member of the workspace to modify this board');
    await expect(
      assertBoardPermission(adapters.repos, team.id, viewerActor.userId, 'member'),
    ).rejects.toThrow(
      "Requires at least 'member' role in this workspace to modify this board",
    );

    const orphanTeam = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: null,
    });
    await expect(
      assertBoardPermission(adapters.repos, orphanTeam.id, ownerActor.userId),
    ).rejects.toThrow('Internal error: Team board missing project');
    const danglingTeam = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_missing',
    });
    await expect(
      assertBoardPermission(adapters.repos, danglingTeam.id, ownerActor.userId),
    ).rejects.toThrow('Internal error: Team board missing project');

    expect(await resolveBoardCryptoScope(adapters.repos, team)).toEqual({
      scope: 'org',
      scopeId: 'org_1',
    });
    expect(await resolveBoardCryptoScope(adapters.repos, personal)).toEqual({
      scope: 'user',
      scopeId: ownerActor.userId,
    });
    expect(await resolveBoardCryptoScope(adapters.repos, orphanTeam)).toBeNull();
  });

  it('validates togglePublic, updateStrings, clear, notifications, and readOnly actors', async () => {
    const { kernel, state, adapters } = await setupKernel();
    const team = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreateTeam',
      { projectId: 'proj_1' },
      ownerActor,
    );
    const personal = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreatePersonal',
      {},
      ownerActor,
    );

    await expect(
      kernel.executeCommand(
        'thoughtsBoard.togglePublic',
        { boardId: 'missing', isPublic: true },
        ownerActor,
      ),
    ).rejects.toThrow(NotFoundError);
    await expect(
      kernel.executeCommand(
        'thoughtsBoard.togglePublic',
        { boardId: team.id, isPublic: true },
        ownerActor,
      ),
    ).rejects.toThrow('Team boards cannot be shared publicly');
    await expect(
      kernel.executeCommand(
        'thoughtsBoard.togglePublic',
        { boardId: personal.id, isPublic: true },
        memberActor,
      ),
    ).rejects.toThrow('Only the owner can share this board');
    await expect(
      kernel.executeCommand(
        'thoughtsBoard.togglePublic',
        { boardId: personal.id, isPublic: true },
        readOnlyOwner,
      ),
    ).rejects.toThrow(ForbiddenError);

    const updated = await kernel.executeCommand<ThoughtsBoardEntity>(
      'thoughtsBoard.updateStrings',
      {
        boardId: team.id,
        strings: [{ fromFokeraId: 'f1', toFokeraId: 'f2', color: '#fff' }],
      },
      memberActor,
    );
    expect(updated.strings).toHaveLength(1);
    expect(state.notifications.some((n) => n.action === 'updated' && n.type === 'BOARD_UPDATED')).toBe(
      true,
    );
    expect(state.notifications.some((n) => n.recipientId === memberActor.userId)).toBe(false);
    expect(state.publishedEvents.some((e) => e.topic === 'documentUpdated')).toBe(true);

    await adapters.repos.boardElements.create({
      id: 'el_c1',
      thoughtsBoardId: team.id,
      type: 'card',
      index: 'a0001',
      data: {},
      version: 1,
      versionNonce: 1,
      seq: 1,
      isDeleted: false,
    });
    await adapters.repos.fokeras.create({
      thoughtsBoardId: team.id,
      positionX: 0,
      positionY: 0,
    });
    await adapters.repos.thoughtBubbles.create({
      thoughtsBoardId: team.id,
      positionX: 0,
      positionY: 0,
    });

    await expect(
      kernel.executeCommand('thoughtsBoard.clear', { boardId: team.id }, memberActor),
    ).rejects.toThrow(ForbiddenError);

    expect(
      await kernel.executeCommand<boolean>(
        'thoughtsBoard.clear',
        { boardId: team.id },
        adminActor,
      ),
    ).toBe(true);
    expect(await adapters.repos.boardElements.listByBoard(team.id)).toHaveLength(0);
    expect(await adapters.repos.fokeras.listByBoard(team.id)).toHaveLength(0);
    expect(await adapters.repos.thoughtBubbles.listByBoard(team.id)).toHaveLength(0);
    const cleared = await adapters.repos.thoughtsBoards.findById(team.id);
    expect(cleared?.strings).toEqual([]);
    expect(cleared?.seq).toBe(0);
    expect(state.notifications.some((n) => n.action === 'cleared' && n.type === 'BOARD_UPDATED')).toBe(
      true,
    );
  });

  it('imports legacy bubbles/fokeras/strings and v2 elements from personal board atomically', async () => {
    const { kernel, adapters, state } = await setupKernel();

    await expect(
      kernel.executeCommand(
        'thoughtsBoard.importFromPersonal',
        { targetProjectId: 'proj_1' },
        ownerActor,
      ),
    ).rejects.toThrow('Personal board not found');

    const personal = await kernel.executeQuery<ThoughtsBoardEntity>(
      'thoughtsBoard.getOrCreatePersonal',
      {},
      ownerActor,
    );

    // Legacy hierarchy: parentBubble -> childBubble, f1 inside childBubble, f2 outside, plus fUnselected
    const parentBubble = await adapters.repos.thoughtBubbles.create({
      id: 'pb_1',
      thoughtsBoardId: personal.id,
      label: 'Parent Bubble',
      positionX: 0,
      positionY: 0,
    });
    const childBubble = await adapters.repos.thoughtBubbles.create({
      id: 'pb_2',
      thoughtsBoardId: personal.id,
      label: 'Child Bubble',
      positionX: 10,
      positionY: 10,
      thoughtBubbleId: parentBubble.id,
    });
    const f1 = await adapters.repos.fokeras.create({
      id: 'pf_1',
      thoughtsBoardId: personal.id,
      name: 'Node 1',
      content: 'hello',
      positionX: 20,
      positionY: 20,
      thoughtBubbleId: childBubble.id,
    });
    const f2 = await adapters.repos.fokeras.create({
      id: 'pf_2',
      thoughtsBoardId: personal.id,
      name: 'Node 2',
      positionX: 50,
      positionY: 50,
    });
    await adapters.repos.fokeras.create({
      id: 'pf_keep',
      thoughtsBoardId: personal.id,
      name: 'Keep',
      positionX: 90,
      positionY: 90,
    });
    await adapters.repos.thoughtsBoards.update(personal.id, {
      strings: [
        { id: 's1', fromFokeraId: f1.id, toFokeraId: f2.id, color: '#111' },
        { id: 's_keep', fromFokeraId: f1.id, toFokeraId: 'pf_keep', color: '#222' },
      ],
    });

    // v2 board elements: container -> card1, card2, arrow between card1 and card2
    await adapters.repos.boardElements.createMany([
      {
        id: 'pe_container',
        thoughtsBoardId: personal.id,
        type: 'container',
        index: 'a0001',
        data: { label: 'V2 Box', meta: { bubbleId: 'v2_b1' } },
        version: 1,
        versionNonce: 1,
        seq: 1,
        isDeleted: false,
      },
      {
        id: 'pe_card1',
        thoughtsBoardId: personal.id,
        type: 'card',
        parentId: 'pe_container',
        index: 'a0002',
        data: { title: 'V2 Card 1', text: 'body 1', x: 100, y: 200, width: 320, height: 180 },
        version: 1,
        versionNonce: 2,
        seq: 2,
        isDeleted: false,
      },
      {
        id: 'pe_card2',
        thoughtsBoardId: personal.id,
        type: 'card',
        index: 'a0003',
        data: { title: 'V2 Card 2', body: 'body 2', x: 300, y: 400 },
        version: 1,
        versionNonce: 3,
        seq: 3,
        isDeleted: false,
      },
      {
        id: 'pe_arrow',
        thoughtsBoardId: personal.id,
        type: 'arrow',
        index: 'a0004',
        data: {
          startBinding: { elementId: 'pe_card1', focus: 0, gap: 4 },
          endBinding: { elementId: 'pe_card2', focus: 0, gap: 4 },
        },
        version: 1,
        versionNonce: 4,
        seq: 4,
        isDeleted: false,
      },
    ]);
    await adapters.repos.fokeras.createMany([
      {
        id: 'pf_v2_1',
        thoughtsBoardId: personal.id,
        elementId: 'pe_card1',
        name: 'V2 Card 1',
        positionX: 100,
        positionY: 200,
      },
      {
        id: 'pf_v2_2',
        thoughtsBoardId: personal.id,
        elementId: 'pe_card2',
        name: 'V2 Card 2',
        positionX: 300,
        positionY: 400,
      },
    ]);

    await expect(
      kernel.executeCommand(
        'thoughtsBoard.importFromPersonal',
        { targetProjectId: 'proj_1' },
        outsiderActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    const target = await kernel.executeCommand<ThoughtsBoardEntity>(
      'thoughtsBoard.importFromPersonal',
      {
        targetProjectId: 'proj_1',
        fokeraIds: [f2.id, 'pe_card2'],
        bubbleIds: [parentBubble.id, 'v2_b1'],
      },
      ownerActor,
    );

    expect(target.engineVersion).toBe(2);
    expect(target.seq).toBe(4);
    expect((target.strings as Array<{ id: string }>)).toHaveLength(1);
    expect((target.strings as Array<{ id: string }>)[0]?.id.startsWith('edge-')).toBe(
      true,
    );

    const targetBubbles = await adapters.repos.thoughtBubbles.listByBoard(target.id);
    expect(targetBubbles).toHaveLength(2);
    const targetParent = targetBubbles.find((b) => b.thoughtBubbleId === null);
    const targetChild = targetBubbles.find((b) => b.thoughtBubbleId !== null);
    expect(targetChild?.thoughtBubbleId).toBe(targetParent?.id);

    const targetElements = await adapters.repos.boardElements.listByBoard(target.id);
    expect(targetElements).toHaveLength(4);
    const importedContainer = targetElements.find((e) => e.type === 'container');
    const importedCards = targetElements.filter((e) => e.type === 'card');
    const importedArrow = targetElements.find((e) => e.type === 'arrow');
    expect(importedCards).toHaveLength(2);
    const card1 = importedCards.find((c) => c.data.title === 'V2 Card 1');
    const card2 = importedCards.find((c) => c.data.title === 'V2 Card 2');
    expect(card1?.parentId).toBe(importedContainer?.id);
    expect((importedArrow?.data.startBinding as { elementId: string }).elementId).toBe(
      card1?.id,
    );
    expect((importedArrow?.data.endBinding as { elementId: string }).elementId).toBe(
      card2?.id,
    );

    const targetFokeras = await adapters.repos.fokeras.listByBoard(target.id);
    // 2 legacy + 2 v2 mirrored
    expect(targetFokeras).toHaveLength(4);
    expect(targetFokeras.some((f) => f.elementId === card1?.id && f.content === 'body 1')).toBe(
      true,
    );
    expect(targetFokeras.some((f) => f.elementId === card2?.id && f.content === 'body 2')).toBe(
      true,
    );

    // Source personal board retains only unselected legacy fokera and removes consumed elements/strings
    const remainingPersonalFokeras = await adapters.repos.fokeras.listByBoard(personal.id);
    expect(remainingPersonalFokeras.map((f) => f.id)).toEqual(['pf_keep']);
    expect(await adapters.repos.boardElements.listByBoard(personal.id)).toHaveLength(0);
    const refreshedPersonal = await adapters.repos.thoughtsBoards.findById(personal.id);
    expect(refreshedPersonal?.strings).toEqual([]);
    expect(state.publishedEvents.some((e) => e.topic === 'documentUpdated')).toBe(true);
  });
});
