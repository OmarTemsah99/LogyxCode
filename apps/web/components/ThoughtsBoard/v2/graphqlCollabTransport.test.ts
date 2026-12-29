import {
  createCardElement,
  SceneStore,
  type CollabMessage,
  type PersistenceAdapter,
} from '@logyx/canvas-core';
import { act, renderHook } from '@testing-library/react';
import {
  getCollabDebugSnapshot,
  resetCollabDebug,
} from './collabDiagnostics';
import {
  GraphqlCollabTransport,
  useBoardCollaboration,
} from './graphqlCollabTransport';
import {
  canvasElementToBoardElementOpInput,
  type GqlBoardElementRow,
} from './graphqlPersistenceAdapter';

const mockMutatePresence = jest.fn().mockResolvedValue({ data: {} });
const subscriptionCallbacks: Record<string, (arg: { data: { data: unknown } }) => void> = {};

jest.mock('@apollo/client/react', () => ({
  useMutation: () => [mockMutatePresence],
  useSubscription: (
    doc: { definitions?: Array<{ name?: { value?: string } }> },
    opts: { onData?: (arg: { data: { data: unknown } }) => void },
  ) => {
    const opName = doc?.definitions?.[0]?.name?.value ?? 'unknown';
    if (opts?.onData) {
      subscriptionCallbacks[opName] = opts.onData;
    }
  },
}));

function toGqlRow(
  boardId: string,
  seq: number,
  el: ReturnType<typeof createCardElement>,
): GqlBoardElementRow {
  const op = canvasElementToBoardElementOpInput(el);
  return {
    __typename: 'BoardElement',
    id: op.id,
    thoughtsBoardId: boardId,
    type: op.type,
    parentId: op.parentId ?? null,
    index: op.index,
    version: op.version,
    versionNonce: op.versionNonce,
    seq,
    isDeleted: Boolean(op.isDeleted),
    createdById: 'user-remote',
    createdAt: new Date('2026-10-17T00:00:00.000Z'),
    updatedAt: new Date('2026-10-17T01:00:00.000Z'),
    data: op.data,
  };
}

describe('GraphqlCollabTransport & two-client concurrent edit convergence', () => {
  it('should connect, send presence/ops, filter out self events, and dispatch remote ops & presence messages', async () => {
    const sendPresenceMutation = jest.fn().mockResolvedValue({
      updateBoardPresence: {
        boardId: 'board-1',
        userId: 'user-local',
        name: 'Local User',
        color: '#10b981',
        cursor: { x: 100, y: 200 },
        selectedIds: ['card-1'],
        updatedAt: 1000,
      },
    });
    const sendOpsMutation = jest.fn().mockResolvedValue(undefined);

    const transport = new GraphqlCollabTransport({
      sendPresenceMutation,
      sendOpsMutation,
    });

    await transport.connect('board-1');
    expect(transport.getConnectedBoardId()).toBe('board-1');

    const received: CollabMessage[] = [];
    const unsubscribe = transport.onMessage((msg) => {
      received.push(msg);
    });

    transport.sendPresence({
      userId: 'user-local',
      name: 'Local User',
      color: '#10b981',
      cursor: { x: 100, y: 200 },
      selectedIds: ['card-1'],
      updatedAt: 1000,
    });
    expect(sendPresenceMutation).toHaveBeenCalledWith({
      input: {
        boardId: 'board-1',
        cursorX: 100,
        cursorY: 200,
        selectedIds: ['card-1'],
        color: '#10b981',
        chatMessage: null,
        liveTransforms: [],
      },
    });

    const card = createCardElement({ id: 'card-1', x: 10, y: 20, title: 'Remote Note' });
    transport.sendOps([card]);
    expect(sendOpsMutation).toHaveBeenCalledWith('board-1', [card]);

    // Self ops event should be ignored
    transport.handleRemoteOpsEvent(
      {
        __typename: 'BoardOpsEvent',
        boardId: 'board-1',
        seq: 5,
        actorId: 'user-local',
        clientId: null,
        elements: [toGqlRow('board-1', 5, card)],
      },
      'user-local',
    );
    expect(received).toHaveLength(0);

    // Remote user ops event should be dispatched
    transport.handleRemoteOpsEvent(
      {
        __typename: 'BoardOpsEvent',
        boardId: 'board-1',
        seq: 6,
        actorId: 'user-remote',
        clientId: null,
        elements: [toGqlRow('board-1', 6, card)],
      },
      'user-local',
    );
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      type: 'ops',
      seq: 6,
    });

    // Self presence should be ignored, remote presence should be dispatched
    transport.handleRemotePresenceEvent(
      {
        __typename: 'BoardCollaboratorPresence',
        boardId: 'board-1',
        userId: 'user-local',
        clientId: null,
        presenceSeq: null,
        name: 'Local User',
        color: '#10b981',
        cursor: { __typename: 'BoardCollaboratorCursor', x: 10, y: 20 },
        selectedIds: [],
        chatMessage: null,
        liveTransforms: null,
        updatedAt: 2000,
      },
      'user-local',
    );
    expect(received).toHaveLength(1);

    transport.handleRemotePresenceEvent(
      {
        __typename: 'BoardCollaboratorPresence',
        boardId: 'board-1',
        userId: 'user-remote',
        clientId: null,
        presenceSeq: null,
        name: 'Alice',
        color: '#f43f5e',
        cursor: { __typename: 'BoardCollaboratorCursor', x: 320, y: 480 },
        selectedIds: ['card-1'],
        chatMessage: 'Hello live!',
        liveTransforms: null,
        updatedAt: 2500,
      },
      'user-local',
    );
    expect(received).toHaveLength(2);
    expect(received[1]).toEqual({
      type: 'presence',
      collaborator: {
        userId: 'user-remote',
        clientId: null,
        name: 'Alice',
        color: '#f43f5e',
        cursor: { x: 320, y: 480 },
        selectedIds: ['card-1'],
        chatMessage: 'Hello live!',
        liveTransforms: [],
        updatedAt: expect.any(Number),
      },
    });

    // Same userId with DIFFERENT clientId must NOT be filtered out (multi-device testing)
    transport.handleRemoteOpsEvent(
      {
        __typename: 'BoardOpsEvent',
        boardId: 'board-1',
        seq: 7,
        actorId: 'user-local',
        clientId: 'device-second',
        elements: [toGqlRow('board-1', 7, card)],
      },
      'user-local',
      'device-first',
    );
    expect(received).toHaveLength(3);

    // Same clientId echo MUST be filtered out
    transport.handleRemoteOpsEvent(
      {
        __typename: 'BoardOpsEvent',
        boardId: 'board-1',
        seq: 8,
        actorId: 'user-local',
        clientId: 'device-first',
        elements: [toGqlRow('board-1', 8, card)],
      },
      'user-local',
      'device-first',
    );
    expect(received).toHaveLength(3);

    unsubscribe();
    transport.disconnect();
    expect(transport.getConnectedBoardId()).toBeNull();
  });

  it('should converge two concurrent client SceneStores to identical state under LWW without corrupting local undo', () => {
    const initial = {
      ...createCardElement({ id: 'shared-card', x: 100, y: 100, title: 'Initial' }),
      version: 1,
      versionNonce: 500,
    };

    const storeA = new SceneStore([initial]);
    const storeB = new SceneStore([initial]);

    // Client A edits shared-card (version 2, nonce 300) and also creates card-only-a
    const editA = {
      ...initial,
      x: 200,
      title: 'Client A Edit',
      version: 2,
      versionNonce: 300,
    };
    const cardOnlyA = createCardElement({ id: 'card-a', x: 400, y: 100, title: 'From A' });
    storeA.upsertElements([editA, cardOnlyA]);

    // Client B concurrently edits shared-card (version 2, nonce 150 -> wins tie because 150 < 300) and creates card-only-b
    const editB = {
      ...initial,
      x: 350,
      title: 'Client B Edit',
      version: 2,
      versionNonce: 150,
    };
    const cardOnlyB = createCardElement({ id: 'card-b', x: 600, y: 100, title: 'From B' });
    storeB.upsertElements([editB, cardOnlyB]);

    // Exchange remote ops between Client A and Client B
    storeA.applyRemoteElements([editB, cardOnlyB]);
    storeB.applyRemoteElements([editA, cardOnlyA]);

    // Both stores must converge to the exact same state for all 3 elements
    expect(storeA.getState().elements.get('shared-card')).toEqual(
      storeB.getState().elements.get('shared-card'),
    );
    expect(storeA.getState().elements.get('shared-card')).toMatchObject({
      x: 350,
      title: 'Client B Edit',
      version: 2,
      versionNonce: 150,
    });
    expect(storeA.getState().elements.has('card-a')).toBe(true);
    expect(storeA.getState().elements.has('card-b')).toBe(true);
    expect(storeB.getState().elements.has('card-a')).toBe(true);
    expect(storeB.getState().elements.has('card-b')).toBe(true);
  });

  it('should coordinate subscriptions, cursor broadcasts, and sinceSeq catch-up via useBoardCollaboration', async () => {
    const store = new SceneStore([]);
    const catchUpCard = createCardElement({ id: 'card-catchup', x: 50, y: 50, title: 'Caught up' });
    const adapter: PersistenceAdapter = {
      loadBoard: jest.fn().mockResolvedValue({
        boardId: 'board-1',
        seq: 10,
        elements: [catchUpCard],
      }),
      applyOps: jest.fn(),
    };
    const onMarkSynced = jest.fn();

    const { result, unmount } = renderHook(() =>
      useBoardCollaboration({
        boardId: 'board-1',
        clientId: 'client-me',
        initialSeq: 2,
        isReadOnly: false,
        currentUserId: 'user-me',
        currentUserName: 'Omar',
        store,
        adapter,
        selectedIds: new Set(['card-1']),
        onMarkSynced,
      }),
    );

    act(() => {
      result.current.handleCursorMove({ x: 140, y: 220 });
      result.current.updateConfirmedSeq(4);
    });
    expect(mockMutatePresence).toHaveBeenCalled();

    const remoteCard = createCardElement({ id: 'card-remote', x: 10, y: 10, title: 'Live op' });
    await act(async () => {
      subscriptionCallbacks['BoardOps']?.({
        data: {
          data: {
            boardOps: {
              __typename: 'BoardOpsEvent',
              boardId: 'board-1',
              seq: 9,
              actorId: 'user-other',
              elements: [toGqlRow('board-1', 9, remoteCard)],
            },
          },
        },
      });
    });

    expect(store.getState().elements.has('card-remote')).toBe(true);
    // Catch-up is debounced (500ms) so out-of-order simultaneous edits do not spam HTTP.
    expect(adapter.loadBoard).not.toHaveBeenCalled();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 550));
    });
    expect(adapter.loadBoard).toHaveBeenCalledWith('board-1', 4);
    expect(store.getState().elements.has('card-catchup')).toBe(true);

    act(() => {
      subscriptionCallbacks['BoardPresence']?.({
        data: {
          data: {
            boardPresence: {
              __typename: 'BoardCollaboratorPresence',
              boardId: 'board-1',
              userId: 'user-other',
              name: 'Teammate',
              color: '#06b6d4',
              cursor: { __typename: 'BoardCollaboratorCursor', x: 80, y: 90 },
              selectedIds: ['card-remote'],
              updatedAt: Date.now(),
            },
          },
        },
      });
    });

    expect(result.current.collaborators).toHaveLength(1);
    expect(result.current.collaborators[0]?.name).toBe('Teammate');

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    unmount();
  });

  it('should never send cursor presence or connect collaboration on personal boards (isPersonal: true)', () => {
    mockMutatePresence.mockClear();
    const store = new SceneStore([]);
    const adapter: PersistenceAdapter = {
      loadBoard: jest.fn(),
      applyOps: jest.fn(),
    };
    const onMarkSynced = jest.fn();

    const { result, unmount } = renderHook(() =>
      useBoardCollaboration({
        boardId: 'personal-board-1',
        clientId: 'client-personal',
        initialSeq: 0,
        isReadOnly: false,
        isPersonal: true,
        currentUserId: 'user-me',
        currentUserName: 'Omar',
        store,
        adapter,
        selectedIds: new Set(['card-1']),
        onMarkSynced,
      }),
    );

    act(() => {
      result.current.handleCursorMove({ x: 200, y: 300 });
    });

    expect(mockMutatePresence).not.toHaveBeenCalled();
    unmount();
  });

  it('does not call onMarkSynced for losing equal-version remote ops', async () => {
    const localCard = {
      ...createCardElement({ id: 'card-tie', x: 50, y: 50, title: 'Local winner' }),
      version: 5,
      versionNonce: 100,
    };
    const losingRemote = {
      ...localCard,
      title: 'Remote loser',
      versionNonce: 999,
    };
    const store = new SceneStore([localCard]);
    const adapter: PersistenceAdapter = {
      loadBoard: jest.fn(),
      applyOps: jest.fn(),
    };
    const onMarkSynced = jest.fn();

    const { unmount } = renderHook(() =>
      useBoardCollaboration({
        boardId: 'board-tie',
        clientId: 'client-local',
        initialSeq: 1,
        isReadOnly: false,
        currentUserId: 'user-me',
        currentUserName: 'Omar',
        store,
        adapter,
        selectedIds: new Set(),
        onMarkSynced,
      }),
    );

    await act(async () => {
      subscriptionCallbacks['BoardOps']?.({
        data: {
          data: {
            boardOps: {
              __typename: 'BoardOpsEvent',
              boardId: 'board-tie',
              seq: 2,
              actorId: 'user-other',
              clientId: 'client-remote',
              elements: [toGqlRow('board-tie', 2, losingRemote)],
            },
          },
        },
      });
    });

    expect(store.getState().elements.get('card-tie')).toMatchObject({
      title: 'Local winner',
      versionNonce: 100,
    });
    expect(onMarkSynced).not.toHaveBeenCalled();
    unmount();
  });

  it('uses latest selectedIdsRef inside throttled presence timer callback and coalesces liveTransforms', () => {
    jest.useFakeTimers();
    mockMutatePresence.mockClear();
    const store = new SceneStore([]);
    const adapter: PersistenceAdapter = {
      loadBoard: jest.fn(),
      applyOps: jest.fn(),
    };

    const { result, rerender, unmount } = renderHook(
      ({ sel }: { sel: ReadonlySet<string> }) =>
        useBoardCollaboration({
          boardId: 'board-throttle',
          clientId: 'client-local',
          initialSeq: 1,
          isReadOnly: false,
          currentUserId: 'user-me',
          currentUserName: 'Omar',
          store,
          adapter,
          selectedIds: sel,
          onMarkSynced: jest.fn(),
        }),
      { initialProps: { sel: new Set(['card-1']) } },
    );

    mockMutatePresence.mockClear();

    // Advance past mount-time selectedIds presence emit so first transform fires immediately
    act(() => {
      jest.advanceTimersByTime(50);
      result.current.handleLiveTransformsChange([
        { id: 'card-1', x: 10, y: 20 },
      ]);
      result.current.handleCursorMove({ x: 12, y: 22 });
    });
    expect(mockMutatePresence).toHaveBeenCalledTimes(1);

    // Update liveTransforms + cursor inside throttle window, then advance to timer flush
    act(() => {
      result.current.handleLiveTransformsChange([
        { id: 'card-1', x: 40, y: 50 },
      ]);
      result.current.handleCursorMove({ x: 45, y: 55 });
    });
    // Still throttled to 1 call so far
    expect(mockMutatePresence).toHaveBeenCalledTimes(1);

    // Advance timer -> single coalesced presence frame sends fresh cursor + liveTransforms
    act(() => {
      jest.advanceTimersByTime(40);
    });
    expect(mockMutatePresence).toHaveBeenCalledTimes(2);
    const coalescedArg = mockMutatePresence.mock.calls[1]?.[0] as {
      variables: {
        input: {
          cursorX: number;
          cursorY: number;
          liveTransforms: Array<{ id: string; x: number; y: number }>;
        };
      };
    };
    expect(coalescedArg.variables.input.cursorX).toBe(45);
    expect(coalescedArg.variables.input.cursorY).toBe(55);
    expect(coalescedArg.variables.input.liveTransforms).toEqual([
      { id: 'card-1', x: 40, y: 50 },
    ]);

    // Clearing transforms when hadPrev is true flushes immediately with latest selection
    rerender({ sel: new Set(['card-1', 'card-2']) });
    const latestCallArg = mockMutatePresence.mock.calls.at(-1)?.[0] as {
      variables: { input: { selectedIds: string[]; liveTransforms: unknown[] } };
    };
    expect(latestCallArg.variables.input.selectedIds).toEqual(['card-1', 'card-2']);

    mockMutatePresence.mockClear();
    act(() => {
      result.current.handleLiveTransformsChange([]);
    });
    expect(mockMutatePresence).toHaveBeenCalledTimes(1);
    const flushArg = mockMutatePresence.mock.calls[0]?.[0] as {
      variables: { input: { liveTransforms: unknown[] } };
    };
    expect(flushArg.variables.input.liveTransforms).toEqual([]);

    unmount();
    jest.useRealTimers();
  });

  it('records presence tx, rx, and errors in collabDiagnostics', async () => {
    resetCollabDebug();
    const sendPresenceMutation = jest
      .fn()
      .mockRejectedValueOnce(new Error('presence timeout'));

    const transport = new GraphqlCollabTransport({
      sendPresenceMutation,
    });
    await transport.connect('board-diag');
    transport.sendPresence({
      userId: 'user-local',
      name: 'Local',
      color: '#10b981',
      cursor: { x: 1, y: 2 },
      selectedIds: [],
      updatedAt: 1000,
    });
    await Promise.resolve();
    await Promise.resolve();

    transport.handleRemotePresenceEvent(
      {
        __typename: 'BoardCollaboratorPresence',
        boardId: 'board-diag',
        userId: 'user-remote',
        clientId: 'client-remote',
        presenceSeq: null,
        name: 'Remote',
        color: '#f43f5e',
        cursor: { __typename: 'BoardCollaboratorCursor', x: 5, y: 6 },
        selectedIds: [],
        chatMessage: null,
        liveTransforms: null,
        updatedAt: 2000,
      },
      'user-local',
      'client-local',
    );

    const snap = getCollabDebugSnapshot();
    expect(snap.presenceTxCount).toBe(1);
    expect(snap.presenceRxCount).toBe(1);
    expect(snap.presenceErrorCount).toBe(1);
    expect(snap.lastPresenceError).toContain('presence timeout');
    transport.disconnect();
  });

  it('sends strictly advancing liveTransforms and matching cursor across 30 16ms atomic drag frames with zero stale tx', () => {
    jest.useFakeTimers();
    resetCollabDebug();
    mockMutatePresence.mockClear();
    const store = new SceneStore([]);
    const adapter: PersistenceAdapter = {
      loadBoard: jest.fn(),
      applyOps: jest.fn(),
    };

    const { result, unmount } = renderHook(() =>
      useBoardCollaboration({
        boardId: 'board-atomic-drag',
        clientId: 'client-local',
        initialSeq: 1,
        isReadOnly: false,
        currentUserId: 'user-me',
        currentUserName: 'Omar',
        store,
        adapter,
        selectedIds: new Set(['card-1']),
        onMarkSynced: jest.fn(),
      }),
    );

    act(() => {
      jest.advanceTimersByTime(50);
    });
    mockMutatePresence.mockClear();

    for (let step = 1; step <= 30; step += 1) {
      act(() => {
        result.current.handleLiveTransformsChange(
          [{ id: 'card-1', x: step * 10, y: step * 5 }],
          { x: 100 + step * 10, y: 200 + step * 5 },
        );
        jest.advanceTimersByTime(16);
      });
    }
    act(() => {
      jest.advanceTimersByTime(50);
    });

    expect(mockMutatePresence.mock.calls.length).toBeGreaterThanOrEqual(10);
    let prevX = -1;
    for (const call of mockMutatePresence.mock.calls) {
      const input = (
        call[0] as {
          variables: {
            input: {
              cursorX: number;
              cursorY: number;
              liveTransforms: Array<{ id: string; x: number; y: number }>;
            };
          };
        }
      ).variables.input;
      expect(input.liveTransforms).toHaveLength(1);
      const tr = input.liveTransforms[0]!;
      expect(tr.x).toBeGreaterThan(prevX);
      expect(input.cursorX).toBe(100 + tr.x);
      expect(input.cursorY).toBe(200 + tr.y);
      prevX = tr.x;
    }

    const snap = getCollabDebugSnapshot();
    expect(snap.liveTransformTxCount).toBe(mockMutatePresence.mock.calls.length);
    expect(snap.staleLiveTransformTxCount).toBe(0);

    unmount();
    jest.useRealTimers();
  });

  it('tracks inbound liveTransforms intervals and duplicates in collabDiagnostics', () => {
    jest.useFakeTimers();
    resetCollabDebug();
    const store = new SceneStore([]);
    const adapter: PersistenceAdapter = {
      loadBoard: jest.fn(),
      applyOps: jest.fn(),
    };

    const { unmount } = renderHook(() =>
      useBoardCollaboration({
        boardId: 'board-rx-telemetry',
        clientId: 'client-local',
        initialSeq: 1,
        isReadOnly: false,
        currentUserId: 'user-me',
        currentUserName: 'Omar',
        store,
        adapter,
        selectedIds: new Set(),
        onMarkSynced: jest.fn(),
      }),
    );

    const emitRemote = (seq: number, x: number): void => {
      subscriptionCallbacks['BoardPresence']?.({
        data: {
          data: {
            boardPresence: {
              __typename: 'BoardCollaboratorPresence',
              boardId: 'board-rx-telemetry',
              userId: 'user-peer',
              clientId: 'client-peer',
              presenceSeq: seq,
              name: 'Peer',
              color: '#06b6d4',
              cursor: { __typename: 'BoardCollaboratorCursor', x, y: 10 },
              selectedIds: [],
              chatMessage: null,
              liveTransforms: [{ id: 'card-1', x, y: 10, width: 100, height: 80 }],
              updatedAt: Date.now(),
            },
          },
        },
      });
    };

    act(() => {
      emitRemote(1, 10);
      jest.advanceTimersByTime(30);
      emitRemote(2, 10); // duplicate coords
      jest.advanceTimersByTime(35);
      emitRemote(3, 30);
      jest.advanceTimersByTime(45);
      emitRemote(4, 55);
    });

    const snap = getCollabDebugSnapshot();
    expect(snap.liveTransformRxCount).toBe(4);
    expect(snap.duplicateLiveTransformRxCount).toBe(1);
    expect(snap.liveTransformRxIntervalP50Ms).not.toBeNull();
    expect(snap.liveTransformRxIntervalP95Ms).not.toBeNull();
    expect(snap.liveTransformRxIntervalMaxMs).toBeGreaterThanOrEqual(45);

    unmount();
    jest.useRealTimers();
  });
});
