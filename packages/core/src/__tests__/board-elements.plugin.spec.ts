import { describe, expect, it, jest } from '@jest/globals';
import {
  ACCESS_CACHE_TTL_MS,
  BOARD_ELEMENT_CRYPTO_FIELD,
  BoardType,
  ForbiddenError,
  LogyxKernel,
  MAX_OPS_PER_BATCH,
  ValidationError,
  computeCollaboratorColor,
  createBoardElementsPlugin,
  flattenFokeraContentToText,
  shouldAcceptBoardOp,
  type ActorContext,
  type ApplyBoardOpsResult,
  type BoardCollaboratorPresence,
  type BoardElementEntity,
  type ThoughtsBoardEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

const memberActor: ActorContext = {
  userId: 'u_member',
  name: 'Alice',
  email: 'alice@logyx.dev',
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
    email: 'alice@logyx.dev',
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

  // Track encrypt/decrypt calls to verify crypto scope and field name
  const encryptCalls: Array<{ scope: string; scopeId: string; field: string }> = [];
  const decryptCalls: Array<{ scope: string; scopeId: string; field: string }> = [];
  env.adapters.crypto.encryptJson = async (scope, scopeId, field, value) => {
    encryptCalls.push({ scope, scopeId, field });
    return { __enc: true, payload: value };
  };
  env.adapters.crypto.decryptJson = async <T>(
    scope: 'org' | 'user',
    scopeId: string,
    field: string,
    value: unknown,
  ) => {
    decryptCalls.push({ scope, scopeId, field });
    if (value && typeof value === 'object' && '__enc' in value) {
      return (value as { payload: T }).payload;
    }
    return value as T;
  };

  const kernel = new LogyxKernel(env.adapters);
  kernel.registerPlugin(createBoardElementsPlugin());
  await kernel.boot();
  return { ...env, kernel, encryptCalls, decryptCalls };
}

describe('core.board-elements plugin', () => {
  it('implements pure helpers shouldAcceptBoardOp, computeCollaboratorColor, and flattenFokeraContentToText', () => {
    expect(shouldAcceptBoardOp(null, { version: 1, versionNonce: 50 })).toBe(true);
    expect(
      shouldAcceptBoardOp(
        { version: 1, versionNonce: 50 },
        { version: 2, versionNonce: 100 },
      ),
    ).toBe(true);
    expect(
      shouldAcceptBoardOp(
        { version: 2, versionNonce: 50 },
        { version: 1, versionNonce: 10 },
      ),
    ).toBe(false);
    expect(
      shouldAcceptBoardOp(
        { version: 2, versionNonce: 50 },
        { version: 2, versionNonce: 10 },
      ),
    ).toBe(true);
    expect(
      shouldAcceptBoardOp(
        { version: 2, versionNonce: 50 },
        { version: 2, versionNonce: 50 },
      ),
    ).toBe(false);

    expect(computeCollaboratorColor('u_1')).toMatch(/^#[0-9a-f]{6}$/);
    expect(computeCollaboratorColor('u_1')).toBe(computeCollaboratorColor('u_1'));

    expect(flattenFokeraContentToText(null)).toBe('');
    expect(flattenFokeraContentToText('  hello  ')).toBe('hello');
    expect(
      flattenFokeraContentToText([
        { content: 'line 1' },
        { content: [{ text: 'foo' }, { text: ' bar' }] },
        null,
      ]),
    ).toBe('line 1\nfoo bar');
    expect(flattenFokeraContentToText({ not: 'array' })).toBe('');
  });

  it('migrates v1 boards lazily and supports public shareToken read access', async () => {
    const { kernel, adapters } = await setupKernel();
    const board = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      isPublic: true,
      shareToken: 'pub_tok',
      engineVersion: 1,
      strings: [{ id: 'arr_1', fromFokeraId: 'f1', toFokeraId: 'f2', color: '#abc' }],
    });
    await adapters.repos.thoughtBubbles.create({
      id: 'b1',
      thoughtsBoardId: board.id,
      label: 'Cluster A',
      positionX: 0,
      positionY: 0,
    });
    await adapters.repos.fokeras.createMany([
      {
        id: 'f1',
        thoughtsBoardId: board.id,
        name: 'F1',
        content: [{ content: 'Body 1' }],
        positionX: 10,
        positionY: 20,
        thoughtBubbleId: 'b1',
      },
      {
        id: 'f2',
        thoughtsBoardId: board.id,
        name: 'F2',
        positionX: 100,
        positionY: 200,
      },
    ]);

    await expect(
      kernel.executeQuery(
        'boardElements.verifyReadAccess',
        { boardId: board.id },
        null,
      ),
    ).rejects.toThrow('Authentication required');

    const verified = await kernel.executeQuery<ThoughtsBoardEntity>(
      'boardElements.verifyReadAccess',
      { boardId: board.id, shareToken: 'pub_tok' },
      null,
    );
    expect(verified.id).toBe(board.id);

    const elements = await kernel.executeQuery<BoardElementEntity[]>(
      'boardElements.list',
      { boardId: board.id, shareToken: 'pub_tok' },
      null,
    );
    expect(elements).toHaveLength(4);
    expect(elements.map((e) => e.type)).toEqual(['container', 'card', 'card', 'arrow']);
    const migratedBoard = await adapters.repos.thoughtsBoards.findById(board.id);
    expect(migratedBoard?.engineVersion).toBe(2);
    expect(migratedBoard?.seq).toBe(4);
    expect((await adapters.repos.fokeras.findById('f1'))?.elementId).toBe('card-f1');

    // Explicit ensureMigrated command is idempotent
    const after = await kernel.executeCommand<ThoughtsBoardEntity>(
      'boardElements.ensureMigrated',
      { boardId: board.id },
      viewerActor,
    );
    expect(after.engineVersion).toBe(2);
  });

  it('applies batch ops with LWW, batch cap, encryption/decryption, card->Fokera sync, and events', async () => {
    const { kernel, adapters, state, encryptCalls, decryptCalls } = await setupKernel();
    const board = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      engineVersion: 2,
    });

    const oversized = Array.from({ length: MAX_OPS_PER_BATCH + 1 }, (_, i) => ({
      id: `el_${i}`,
      type: 'rect',
      index: `a${i}`,
      data: {},
      version: 1,
      versionNonce: 1,
      isDeleted: false,
    }));
    await expect(
      kernel.executeCommand(
        'boardElements.applyOps',
        { boardId: board.id, ops: oversized },
        memberActor,
      ),
    ).rejects.toThrow(ValidationError);

    const res1 = await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        ops: [
          {
            id: 'card_1',
            type: 'card',
            index: 'a0002',
            data: { title: 'Idea 1', text: 'First text', x: 10, y: 20, width: 320, height: 220 },
            version: 2,
            versionNonce: 100,
            isDeleted: false,
          },
          {
            id: 'rect_1',
            type: 'rect',
            index: 'a0001',
            data: { label: 'Box' },
            version: 1,
            versionNonce: 50,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );
    expect(res1.seq).toBe(2);
    expect(res1.accepted).toHaveLength(2);
    expect(res1.rejected).toHaveLength(0);
    expect(encryptCalls).toEqual([
      { scope: 'org', scopeId: 'org_1', field: BOARD_ELEMENT_CRYPTO_FIELD },
      { scope: 'org', scopeId: 'org_1', field: BOARD_ELEMENT_CRYPTO_FIELD },
    ]);
    expect(state.publishedEvents.some((e) => e.topic === 'boardOps')).toBe(true);
    expect(state.publishedEvents.some((e) => e.topic === 'documentUpdated')).toBe(true);

    const mirrored = await adapters.repos.fokeras.findByElementId('card_1');
    expect(mirrored?.name).toBe('Idea 1');
    expect(mirrored?.content).toBe('First text');

    // Stored raw data is encrypted envelope; list decrypts and sorts by index
    const rawStored = await adapters.repos.boardElements.listByBoard(board.id);
    expect(rawStored.find((r) => r.id === 'card_1')?.data).toHaveProperty('__enc', true);
    const listed = await kernel.executeQuery<BoardElementEntity[]>(
      'boardElements.list',
      { boardId: board.id },
      viewerActor,
    );
    expect(listed.map((el) => el.id)).toEqual(['rect_1', 'card_1']);
    expect(listed[1]?.data).toMatchObject({ title: 'Idea 1' });
    expect(decryptCalls[0]).toEqual({
      scope: 'org',
      scopeId: 'org_1',
      field: BOARD_ELEMENT_CRYPTO_FIELD,
    });

    // Reject stale LWW op, accept update + delete card (removing mirrored Fokera)
    const res2 = await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        ops: [
          {
            id: 'card_1',
            type: 'card',
            index: 'a0002',
            data: { title: 'Stale' },
            version: 1,
            versionNonce: 1,
            isDeleted: false,
          },
          {
            id: 'card_1',
            type: 'card',
            index: 'a0002',
            data: { title: 'Deleted' },
            version: 3,
            versionNonce: 10,
            isDeleted: true,
          },
        ],
      },
      memberActor,
    );
    expect(res2.rejected).toHaveLength(1);
    expect(res2.accepted).toHaveLength(1);
    expect(await adapters.repos.fokeras.findByElementId('card_1')).toBeNull();

    // sinceSeq includes deleted tombstones after seq 2
    const delta = await kernel.executeQuery<BoardElementEntity[]>(
      'boardElements.list',
      { boardId: board.id, sinceSeq: 2 },
      viewerActor,
    );
    expect(delta).toHaveLength(1);
    expect(delta[0]?.isDeleted).toBe(true);
  });

  it('caches access checks within TTL and publishes presence events', async () => {
    const { kernel, adapters, advanceTime, state } = await setupKernel();
    const board = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      engineVersion: 2,
    });
    const findSpy = jest.spyOn(adapters.repos.memberships, 'findMember');

    const p1 = await kernel.executeCommand<BoardCollaboratorPresence>(
      'boardElements.updatePresence',
      { boardId: board.id, cursorX: 12, cursorY: 34, selectedIds: ['card_1'] },
      memberActor,
    );
    expect(p1.cursor).toEqual({ x: 12, y: 34 });
    expect(p1.name).toBe('Alice');
    expect(state.publishedEvents.some((e) => e.topic === 'boardPresence')).toBe(true);

    const callsAfterFirst = findSpy.mock.calls.length;
    await kernel.executeCommand(
      'boardElements.updatePresence',
      { boardId: board.id },
      memberActor,
    );
    expect(findSpy.mock.calls.length).toBe(callsAfterFirst);

    advanceTime(ACCESS_CACHE_TTL_MS + 1);
    await kernel.executeCommand(
      'boardElements.updatePresence',
      { boardId: board.id },
      memberActor,
    );
    expect(findSpy.mock.calls.length).toBeGreaterThan(callsAfterFirst);

    await expect(
      kernel.executeCommand(
        'boardElements.updatePresence',
        { boardId: board.id, chatMessage: 'x'.repeat(141) },
        memberActor,
      ),
    ).rejects.toThrow();

    const pChat = await kernel.executeCommand<BoardCollaboratorPresence>(
      'boardElements.updatePresence',
      { boardId: board.id, cursorX: 5, cursorY: 6, chatMessage: '  Hello live!  ' },
      memberActor,
    );
    expect(pChat.chatMessage).toBe('Hello live!');

    const pBlank = await kernel.executeCommand<BoardCollaboratorPresence>(
      'boardElements.updatePresence',
      { boardId: board.id, chatMessage: '   ' },
      memberActor,
    );
    expect(pBlank.chatMessage).toBeNull();

    await expect(
      kernel.executeCommand(
        'boardElements.updatePresence',
        { boardId: board.id },
        outsiderActor,
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it('serializes concurrent applyOps without seq collisions or lost writes', async () => {
    const { kernel, adapters } = await setupKernel();
    const board = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      engineVersion: 2,
    });

    const results = await Promise.all([
      kernel.executeCommand<ApplyBoardOpsResult>(
        'boardElements.applyOps',
        {
          boardId: board.id,
          clientId: 'dev_a',
          ops: [
            {
              id: 'el_a',
              type: 'rect',
              index: 'a0',
              data: { x: 10, y: 20 },
              version: 1,
              versionNonce: 10,
              isDeleted: false,
            },
          ],
        },
        memberActor,
      ),
      kernel.executeCommand<ApplyBoardOpsResult>(
        'boardElements.applyOps',
        {
          boardId: board.id,
          clientId: 'dev_b',
          ops: [
            {
              id: 'el_b',
              type: 'rect',
              index: 'a1',
              data: { x: 30, y: 40 },
              version: 1,
              versionNonce: 20,
              isDeleted: false,
            },
          ],
        },
        memberActor,
      ),
    ]);

    const seqs = results.map((r) => r.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2]);
    const listed = await kernel.executeQuery<BoardElementEntity[]>(
      'boardElements.list',
      { boardId: board.id },
      viewerActor,
    );
    expect(listed.map((e) => e.id).sort()).toEqual(['el_a', 'el_b']);
  });

  it('merges concurrent non-conflicting field groups via _fieldClocks', async () => {
    const { kernel, adapters } = await setupKernel();
    const board = await adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      engineVersion: 2,
    });

    await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        ops: [
          {
            id: 'card_merge',
            type: 'card',
            index: 'a0',
            data: {
              x: 200,
              y: 150,
              title: 'Original',
              style: { fill: '#111111' },
              _fieldClocks: { geom: 2000, text: 1000, style: 1000 },
            },
            version: 2,
            versionNonce: 50,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );

    const mergedRes = await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        ops: [
          {
            id: 'card_merge',
            type: 'card',
            index: 'a0',
            data: {
              x: 10,
              y: 10,
              title: 'Renamed',
              style: { fill: '#ff0000' },
              _fieldClocks: { geom: 1000, text: 3000, style: 3000 },
            },
            version: 2,
            versionNonce: 99,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );

    expect(mergedRes.accepted).toHaveLength(1);
    expect(mergedRes.accepted[0]?.version).toBe(3);
    expect(mergedRes.accepted[0]?.data).toMatchObject({
      x: 200,
      y: 150,
      title: 'Renamed',
      style: { fill: '#ff0000' },
    });
  });

  it('coalesces rapid room writes, broadcasts clientId and liveTransforms, flushes on shutdown, and invalidates cleanly', async () => {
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
      email: 'alice@logyx.dev',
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
    const kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createBoardElementsPlugin({ flushDebounceMs: 250 }));
    await kernel.boot();

    const board = await env.adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      engineVersion: 2,
    });
    const updateSpy = jest.spyOn(env.adapters.repos.boardElements, 'update');
    const outboxAppendSpy = jest.spyOn(env.adapters.outbox!, 'append');

    await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        clientId: 'cli_1',
        ops: [
          {
            id: 'r1',
            type: 'rect',
            index: 'a0',
            data: { x: 0, y: 0 },
            version: 1,
            versionNonce: 1,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );
    // Creates flush asynchronously (~50ms) outside withBoardLock; wait for create persistence.
    await new Promise((resolve) => setTimeout(resolve, 90));
    outboxAppendSpy.mockClear();

    // Two rapid updates should broadcast immediately while coalescing DB and outbox writes.
    await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        clientId: 'cli_1',
        ops: [
          {
            id: 'r1',
            type: 'rect',
            index: 'a0',
            data: { x: 50, y: 50 },
            version: 2,
            versionNonce: 2,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );
    await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        clientId: 'cli_1',
        ops: [
          {
            id: 'r1',
            type: 'rect',
            index: 'a0',
            data: { x: 90, y: 120 },
            version: 3,
            versionNonce: 3,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );

    expect(updateSpy).toHaveBeenCalledTimes(0);
    expect(outboxAppendSpy).toHaveBeenCalledTimes(0);
    const liveListed = await kernel.executeQuery<BoardElementEntity[]>(
      'boardElements.list',
      { boardId: board.id },
      memberActor,
    );
    expect(liveListed[0]?.data).toMatchObject({ x: 90, y: 120 });

    const opsEvents = env.state.publishedEvents.filter(
      (e) => e.topic === 'boardOps',
    );
    expect(opsEvents).toHaveLength(3);
    expect(opsEvents[2]?.payload).toMatchObject({
      boardOps: { clientId: 'cli_1' },
    });

    const pLive = await kernel.executeCommand<BoardCollaboratorPresence>(
      'boardElements.updatePresence',
      {
        boardId: board.id,
        clientId: 'cli_1',
        liveTransforms: [{ id: 'r1', x: 95, y: 125 }],
      },
      memberActor,
    );
    expect(pLive.clientId).toBe('cli_1');
    expect(pLive.liveTransforms).toEqual([{ id: 'r1', x: 95, y: 125 }]);

    await kernel.shutdown();
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(outboxAppendSpy).toHaveBeenCalledTimes(1);
    expect(outboxAppendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'org_1',
        entityType: 'boardElement',
        entityId: board.id,
        operation: 'upsert',
        actorId: 'u_member',
      }),
    );
    const persisted = await env.adapters.repos.boardElements.listByBoard(board.id);
    expect(persisted[0]?.data).toMatchObject({ x: 90, y: 120 });
  });

  it('broadcasts creates immediately without waiting on delayed DB createMany and flushes on shutdown', async () => {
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
      email: 'alice@logyx.dev',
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
    const kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createBoardElementsPlugin({ flushDebounceMs: 250 }));
    await kernel.boot();

    const board = await env.adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_1',
      engineVersion: 2,
    });
    const origCreateMany = env.adapters.repos.boardElements.createMany.bind(
      env.adapters.repos.boardElements,
    );
    let createFinished = false;
    jest
      .spyOn(env.adapters.repos.boardElements, 'createMany')
      .mockImplementation(async (rows) => {
        await new Promise((resolve) => setTimeout(resolve, 120));
        await origCreateMany(rows);
        createFinished = true;
      });

    const start = Date.now();
    await kernel.executeCommand<ApplyBoardOpsResult>(
      'boardElements.applyOps',
      {
        boardId: board.id,
        clientId: 'cli_fast',
        ops: [
          {
            id: 'r_fast',
            type: 'rect',
            index: 'a0',
            data: { x: 12, y: 24 },
            version: 1,
            versionNonce: 7,
            isDeleted: false,
          },
        ],
      },
      memberActor,
    );
    const elapsedMs = Date.now() - start;
    expect(createFinished).toBe(false);
    expect(elapsedMs).toBeLessThan(100);
    expect(
      env.state.publishedEvents.some(
        (e) => e.topic === `boardOps:${board.id}`,
      ),
    ).toBe(true);

    await kernel.shutdown();
    expect(createFinished).toBe(true);
    const persisted = await env.adapters.repos.boardElements.listByBoard(board.id);
    expect(persisted.some((row) => row.id === 'r_fast')).toBe(true);
  });
});
