import {
  BoardOpsDocument,
  BoardPresenceDocument,
  UpdateBoardPresenceDocument,
  type BoardOpsSubscription,
  type BoardPresenceSubscription,
  type UpdateBoardPresenceMutation,
  type UpdateBoardPresenceMutationVariables,
} from '@/src/gql/graphql';
import { useMutation, useSubscription } from '@apollo/client/react';
import {
  getCollaboratorColor,
  PresenceStore,
  type CanvasElement,
  type CollaboratorPresence,
  type CollabMessage,
  type CollabTransport,
  type ElementLiveTransform,
  type PersistenceAdapter,
  type Point,
  type ReconcileResult,
  type SceneStore,
} from '@logyx/canvas-core';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  recordCatchUp,
  recordLiveTransformRx,
  recordLiveTransformTx,
  recordOpsRx,
  recordPresenceError,
  recordPresenceInterval,
  recordPresenceOutOfOrder,
  recordPresenceRx,
  recordPresenceTx,
} from './collabDiagnostics';
import { boardElementRowToCanvasElement } from './graphqlPersistenceAdapter';

export type UpdateBoardPresenceExecutor = (
  variables: UpdateBoardPresenceMutationVariables,
) => Promise<UpdateBoardPresenceMutation | null | undefined>;

export interface GraphqlCollabTransportOptions {
  readonly sendPresenceMutation: UpdateBoardPresenceExecutor;
  readonly sendOpsMutation?: (
    boardId: string,
    elements: readonly CanvasElement[],
    clientId?: string,
  ) => Promise<void>;
}

export function createBoardClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `client_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class GraphqlCollabTransport implements CollabTransport {
  private activeBoardId: string | null = null;
  private readonly handlers = new Set<(message: CollabMessage) => void>();
  private readonly sendPresenceMutation: UpdateBoardPresenceExecutor;
  private readonly sendOpsMutation?: (
    boardId: string,
    elements: readonly CanvasElement[],
    clientId?: string,
  ) => Promise<void>;

  public constructor(options: GraphqlCollabTransportOptions) {
    this.sendPresenceMutation = options.sendPresenceMutation;
    this.sendOpsMutation = options.sendOpsMutation;
  }

  public async connect(boardId: string): Promise<void> {
    this.activeBoardId = boardId;
  }

  public disconnect(): void {
    this.activeBoardId = null;
  }

  public getConnectedBoardId(): string | null {
    return this.activeBoardId;
  }

  public sendOps(elements: readonly CanvasElement[]): void {
    if (!this.activeBoardId || !this.sendOpsMutation || elements.length === 0) {
      return;
    }
    void this.sendOpsMutation(this.activeBoardId, elements);
  }

  public sendPresence(presence: CollaboratorPresence): void {
    if (!this.activeBoardId) return;
    recordPresenceTx((presence.liveTransforms?.length ?? 0) > 0);
    void this.sendPresenceMutation({
      input: {
        boardId: this.activeBoardId,
        ...(presence.clientId ? { clientId: presence.clientId } : {}),
        ...(typeof presence.presenceSeq === 'number'
          ? { presenceSeq: presence.presenceSeq }
          : {}),
        cursorX: presence.cursor ? presence.cursor.x : null,
        cursorY: presence.cursor ? presence.cursor.y : null,
        selectedIds: [...presence.selectedIds],
        color: presence.color,
        chatMessage: presence.chatMessage ?? null,
        liveTransforms: (presence.liveTransforms ?? []).slice(0, 50).map((t) => ({
          id: t.id,
          x: t.x,
          y: t.y,
          ...(t.width != null ? { width: t.width } : {}),
          ...(t.height != null ? { height: t.height } : {}),
          ...(t.angle != null ? { angle: t.angle } : {}),
        })),
      },
    }).catch((err: unknown) => {
      recordPresenceError(err);
    });
  }

  public onMessage(handler: (message: CollabMessage) => void): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  public handleRemoteOpsEvent(
    event: BoardOpsSubscription['boardOps'] | null | undefined,
    currentUserId?: string,
    currentClientId?: string,
  ): void {
    if (!event || !this.activeBoardId || event.boardId !== this.activeBoardId) {
      return;
    }
    if (event.clientId && currentClientId) {
      if (event.clientId === currentClientId) {
        return;
      }
    } else if (currentUserId && event.actorId === currentUserId) {
      return;
    }
    const elements = event.elements.map(boardElementRowToCanvasElement);
    recordOpsRx(elements.length);
    const msg: CollabMessage = {
      type: 'ops',
      seq: event.seq,
      clientId: event.clientId ?? null,
      elements,
    };
    for (const handler of this.handlers) {
      handler(msg);
    }
  }

  public handleRemotePresenceEvent(
    event: BoardPresenceSubscription['boardPresence'] | null | undefined,
    currentUserId?: string,
    currentClientId?: string,
  ): void {
    if (!event || !this.activeBoardId || event.boardId !== this.activeBoardId) {
      return;
    }
    if (event.clientId && currentClientId) {
      if (event.clientId === currentClientId) {
        return;
      }
    } else if (currentUserId && event.userId === currentUserId) {
      return;
    }
    const rawPresenceSeq = (event as { presenceSeq?: number | null }).presenceSeq;
    const collaborator: CollaboratorPresence = {
      userId: event.userId,
      clientId: event.clientId ?? null,
      ...(typeof rawPresenceSeq === 'number' ? { presenceSeq: rawPresenceSeq } : {}),
      name: event.name,
      color: event.color || getCollaboratorColor(event.userId),
      cursor: event.cursor ? { x: event.cursor.x, y: event.cursor.y } : null,
      selectedIds: event.selectedIds,
      chatMessage: event.chatMessage ?? null,
      liveTransforms: (event.liveTransforms ?? []).map((t) => ({
        id: t.id,
        x: t.x,
        y: t.y,
        ...(t.width != null ? { width: t.width } : {}),
        ...(t.height != null ? { height: t.height } : {}),
        ...(t.angle != null ? { angle: t.angle } : {}),
      })),
      // Stamp local arrival time so peer clock skew never prematurely prunes collaborators.
      updatedAt: Date.now(),
    };
    const msg: CollabMessage = {
      type: 'presence',
      collaborator,
    };
    recordPresenceRx((collaborator.liveTransforms?.length ?? 0) > 0);
    for (const handler of this.handlers) {
      handler(msg);
    }
  }
}

export interface UseBoardCollaborationParams {
  readonly boardId: string;
  readonly clientId: string;
  readonly initialSeq: number;
  readonly isReadOnly: boolean;
  readonly isPersonal?: boolean;
  readonly currentUserId?: string;
  readonly currentUserName?: string;
  readonly store: SceneStore;
  readonly adapter: PersistenceAdapter;
  readonly selectedIds: ReadonlySet<string>;
  readonly onMarkSynced: (elements: readonly CanvasElement[]) => void;
  readonly onApplyRemoteElements?: (
    elements: readonly CanvasElement[],
  ) => ReconcileResult;
}

export interface UseBoardCollaborationResult {
  readonly collaborators: readonly CollaboratorPresence[];
  readonly collaboratorsCount: number;
  readonly presenceStore: PresenceStore;
  readonly handleCursorMove: (worldPoint: Point | null) => void;
  readonly handleCursorChatChange: (message: string | null) => void;
  readonly handleLiveTransformsChange: (
    transforms: readonly ElementLiveTransform[],
    cursor?: Point | null,
  ) => void;
  readonly updateConfirmedSeq: (seq: number) => void;
}

const PRESENCE_THROTTLE_MS = 33;
const CHAT_THROTTLE_MS = 40;
const CURSOR_MIN_DELTA_PX = 2;
const MAX_LIVE_TRANSFORMS = 50;
const CATCH_UP_DEBOUNCE_MS = 500;

function serializeTransforms(
  transforms: readonly ElementLiveTransform[],
): string {
  if (transforms.length === 0) return '';
  return transforms
    .map((t) => `${t.id}:${Math.round(t.x)}:${Math.round(t.y)}:${t.width ?? ''}:${t.height ?? ''}`)
    .join('|');
}

export function useBoardCollaboration({
  boardId,
  clientId,
  initialSeq,
  isReadOnly,
  isPersonal = false,
  currentUserId,
  currentUserName,
  store,
  adapter,
  selectedIds,
  onMarkSynced,
  onApplyRemoteElements,
}: UseBoardCollaborationParams): UseBoardCollaborationResult {
  const isCollabDisabled = isReadOnly || isPersonal;
  const [mutatePresence] = useMutation(UpdateBoardPresenceDocument);
  const presenceStore = useMemo(() => new PresenceStore(), [boardId]); // eslint-disable-line react-hooks/exhaustive-deps
  const collaborators = useSyncExternalStore(
    useCallback((cb: () => void) => presenceStore.subscribeOverlay(cb), [presenceStore]),
    () => presenceStore.getOverlaySnapshot(),
    () => presenceStore.getOverlaySnapshot(),
  );
  const collaboratorsCount = useSyncExternalStore(
    useCallback((cb: () => void) => presenceStore.subscribeCount(cb), [presenceStore]),
    () => presenceStore.getCount(),
    () => presenceStore.getCount(),
  );

  const lastSeqRef = useRef<number>(initialSeq);
  const pendingCatchUpFromSeqRef = useRef<number | null>(null);
  const selectedIdsRef = useRef<ReadonlySet<string>>(selectedIds);
  selectedIdsRef.current = selectedIds;
  const onApplyRemoteRef = useRef(onApplyRemoteElements);
  onApplyRemoteRef.current = onApplyRemoteElements;
  const presenceSeqRef = useRef<number>(1);
  const lastCursorRef = useRef<Point | null>(null);
  const lastSentCursorRef = useRef<Point | null>(null);
  const lastSentSelectionSigRef = useRef<string>('');
  const chatMessageRef = useRef<string | null>(null);
  const lastSentChatRef = useRef<string | null>(null);
  const liveTransformsRef = useRef<readonly ElementLiveTransform[]>([]);
  const lastSentTransformsSigRef = useRef<string>('');
  const lastLiveSigByPeerRef = useRef<Map<string, string>>(new Map());
  const lastLiveRxAtByPeerRef = useRef<Map<string, number>>(new Map());
  const lastPresenceSentAtRef = useRef<number>(0);
  const presenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const catchUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const transport = useMemo(
    () =>
      new GraphqlCollabTransport({
        sendPresenceMutation: async (vars) =>
          (await mutatePresence({ variables: vars })).data,
      }),
    [mutatePresence],
  );

  const applyRemoteBatch = useCallback(
    (elements: readonly CanvasElement[]): void => {
      if (onApplyRemoteRef.current) {
        onApplyRemoteRef.current(elements);
        return;
      }
      const res = store.applyRemoteElements(elements);
      if (res.accepted.length > 0) {
        onMarkSynced(res.accepted);
      }
    },
    [onMarkSynced, store],
  );

  const catchUpSinceSeq = useCallback(async (): Promise<void> => {
    if (isCollabDisabled) return;
    const sinceSeq = pendingCatchUpFromSeqRef.current ?? lastSeqRef.current;
    pendingCatchUpFromSeqRef.current = null;
    recordCatchUp();
    try {
      const envelope = await adapter.loadBoard(boardId, sinceSeq);
      if (envelope.elements.length > 0) {
        applyRemoteBatch(envelope.elements);
      }
      if (envelope.seq > lastSeqRef.current) {
        lastSeqRef.current = envelope.seq;
      }
    } catch {
      // Ignore transient network errors during background catch-up
    }
  }, [adapter, applyRemoteBatch, boardId, isCollabDisabled]);

  const scheduleCatchUp = useCallback(
    (gapFromSeq: number): void => {
      if (isCollabDisabled) return;
      pendingCatchUpFromSeqRef.current =
        pendingCatchUpFromSeqRef.current === null
          ? gapFromSeq
          : Math.min(pendingCatchUpFromSeqRef.current, gapFromSeq);
      if (catchUpTimerRef.current !== null) return;
      catchUpTimerRef.current = setTimeout(() => {
        catchUpTimerRef.current = null;
        void catchUpSinceSeq();
      }, CATCH_UP_DEBOUNCE_MS);
    },
    [catchUpSinceSeq, isCollabDisabled],
  );

  useEffect(() => {
    if (isCollabDisabled) return undefined;
    const lastLiveSigByPeer = lastLiveSigByPeerRef.current;
    const lastLiveRxAtByPeer = lastLiveRxAtByPeerRef.current;
    void transport.connect(boardId);
    const unsubscribe = transport.onMessage((msg) => {
      if (msg.type === 'ops') {
        const expectedMaxSeq = lastSeqRef.current + msg.elements.length;
        const gapBaseSeq = lastSeqRef.current;
        applyRemoteBatch(msg.elements);
        if (msg.seq > expectedMaxSeq && gapBaseSeq > 0) {
          scheduleCatchUp(gapBaseSeq);
        }
        if (msg.seq > lastSeqRef.current) {
          lastSeqRef.current = msg.seq;
        }
      } else if (msg.type === 'presence') {
        const collabKey = msg.collaborator.clientId || msg.collaborator.userId;
        const nowMs = Date.now();
        const result = presenceStore.upsert(collabKey, msg.collaborator, nowMs);
        if (!result.accepted) {
          recordPresenceOutOfOrder();
        } else {
          if (result.intervalMs !== null) {
            recordPresenceInterval(result.intervalMs);
          }
          const incomingTransforms = msg.collaborator.liveTransforms ?? [];
          if (incomingTransforms.length > 0) {
            const sig = serializeTransforms(incomingTransforms);
            const prevSig = lastLiveSigByPeer.get(collabKey);
            const prevAt = lastLiveRxAtByPeer.get(collabKey);
            const isDuplicate = prevSig === sig;
            const intervalMs =
              !isDuplicate && prevAt !== undefined ? Math.max(0, nowMs - prevAt) : null;
            lastLiveSigByPeer.set(collabKey, sig);
            if (!isDuplicate || prevAt === undefined) {
              lastLiveRxAtByPeer.set(collabKey, nowMs);
            }
            recordLiveTransformRx(intervalMs, isDuplicate);
          } else {
            lastLiveSigByPeer.delete(collabKey);
            lastLiveRxAtByPeer.delete(collabKey);
          }
        }
      }
    });
    return () => {
      unsubscribe();
      transport.disconnect();
      presenceStore.clear();
      lastLiveSigByPeer.clear();
      lastLiveRxAtByPeer.clear();
    };
  }, [
    applyRemoteBatch,
    boardId,
    isCollabDisabled,
    presenceStore,
    scheduleCatchUp,
    transport,
  ]);

  useSubscription(BoardOpsDocument, {
    variables: { boardId, clientId },
    skip: !boardId || isCollabDisabled,
    onData: ({ data }) => {
      transport.handleRemoteOpsEvent(
        data.data?.boardOps,
        currentUserId,
        clientId,
      );
    },
  });

  useSubscription(BoardPresenceDocument, {
    variables: { boardId, clientId },
    skip: !boardId || isCollabDisabled,
    onData: ({ data }) => {
      transport.handleRemotePresenceEvent(
        data.data?.boardPresence,
        currentUserId,
        clientId,
      );
    },
  });

  useEffect(() => {
    if (isCollabDisabled || typeof window === 'undefined') return undefined;
    const handleReconnect = (): void => {
      if (document.visibilityState === 'visible') {
        void catchUpSinceSeq();
      }
    };
    window.addEventListener('online', handleReconnect);
    window.addEventListener('logyx:ws-connected', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);
    const pruneTimer = setInterval(() => {
      presenceStore.pruneStale(Date.now());
    }, 10_000);
    return () => {
      window.removeEventListener('online', handleReconnect);
      window.removeEventListener('logyx:ws-connected', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      clearInterval(pruneTimer);
    };
  }, [catchUpSinceSeq, isCollabDisabled, presenceStore]);

  const sendPresenceNow = useCallback(
    (
      cursor: Point | null,
      sel: ReadonlySet<string>,
      force = false,
    ): void => {
      if (isCollabDisabled || !currentUserId) return;
      const selectionArr = Array.from(sel);
      const selectionSig = selectionArr.join(',');
      const prevCursor = lastSentCursorRef.current;
      const prevSelectionSig = lastSentSelectionSigRef.current;
      const currentChat = chatMessageRef.current;
      const chatChanged = currentChat !== lastSentChatRef.current;
      const currentTransforms = liveTransformsRef.current;
      const transformsSig = serializeTransforms(currentTransforms);
      const transformsChanged = transformsSig !== lastSentTransformsSigRef.current;

      if (
        !force &&
        !chatChanged &&
        !transformsChanged &&
        cursor === null &&
        prevCursor === null &&
        selectionSig === prevSelectionSig
      ) {
        return;
      }
      if (
        !force &&
        !chatChanged &&
        !transformsChanged &&
        cursor !== null &&
        prevCursor !== null &&
        selectionSig === prevSelectionSig &&
        Math.hypot(cursor.x - prevCursor.x, cursor.y - prevCursor.y) <
          CURSOR_MIN_DELTA_PX
      ) {
        return;
      }

      const now = Date.now();
      const presenceSeq = presenceSeqRef.current++;
      lastPresenceSentAtRef.current = now;
      lastSentCursorRef.current = cursor;
      lastSentSelectionSigRef.current = selectionSig;
      lastSentChatRef.current = currentChat;
      lastSentTransformsSigRef.current = transformsSig;

      if (currentTransforms.length > 0) {
        recordLiveTransformTx(currentTransforms.length, !transformsChanged);
      }

      transport.sendPresence({
        userId: currentUserId,
        clientId,
        presenceSeq,
        name: currentUserName || 'Collaborator',
        color: getCollaboratorColor(currentUserId),
        cursor,
        selectedIds: selectionArr,
        chatMessage: currentChat,
        liveTransforms: currentTransforms,
        updatedAt: now,
      });
    },
    [clientId, currentUserId, currentUserName, isCollabDisabled, transport],
  );

  const emitPresence = useCallback(
    (cursor: Point | null, sel: ReadonlySet<string>, force = false): void => {
      if (isCollabDisabled || !currentUserId) return;
      const elapsed = Date.now() - lastPresenceSentAtRef.current;
      if (force || elapsed >= PRESENCE_THROTTLE_MS) {
        if (presenceTimerRef.current) {
          clearTimeout(presenceTimerRef.current);
          presenceTimerRef.current = null;
        }
        sendPresenceNow(cursor, sel, force);
        return;
      }
      if (!presenceTimerRef.current) {
        presenceTimerRef.current = setTimeout(() => {
          presenceTimerRef.current = null;
          sendPresenceNow(lastCursorRef.current, selectedIdsRef.current);
        }, PRESENCE_THROTTLE_MS - elapsed);
      }
    },
    [currentUserId, isCollabDisabled, sendPresenceNow],
  );

  useEffect(() => {
    return () => {
      if (presenceTimerRef.current) {
        clearTimeout(presenceTimerRef.current);
        presenceTimerRef.current = null;
      }
      if (chatTimerRef.current) {
        clearTimeout(chatTimerRef.current);
        chatTimerRef.current = null;
      }
      if (catchUpTimerRef.current) {
        clearTimeout(catchUpTimerRef.current);
        catchUpTimerRef.current = null;
      }
    };
  }, []);

  const handleCursorMove = useCallback(
    (worldPoint: Point | null): void => {
      lastCursorRef.current = worldPoint;
      emitPresence(worldPoint, selectedIds, worldPoint === null);
    },
    [emitPresence, selectedIds],
  );

  const handleLiveTransformsChange = useCallback(
    (transforms: readonly ElementLiveTransform[], cursor?: Point | null): void => {
      const capped = transforms.slice(0, MAX_LIVE_TRANSFORMS);
      const hadPrev = lastSentTransformsSigRef.current.length > 0;
      const nextSig = serializeTransforms(capped);
      const transformsChanged = nextSig !== lastSentTransformsSigRef.current;
      if (cursor !== undefined) {
        lastCursorRef.current = cursor;
      }
      liveTransformsRef.current = capped;
      if (capped.length === 0) {
        if (hadPrev) {
          emitPresence(lastCursorRef.current, selectedIdsRef.current, true);
        }
        return;
      }
      if (transformsChanged || cursor !== undefined) {
        emitPresence(lastCursorRef.current, selectedIdsRef.current, false);
      }
    },
    [emitPresence],
  );

  const handleCursorChatChange = useCallback(
    (message: string | null): void => {
      const normalized =
        typeof message === 'string' && message.trim().length > 0
          ? message.slice(0, 140)
          : null;
      chatMessageRef.current = normalized;
      if (isCollabDisabled || !currentUserId) return;
      if (normalized === null) {
        if (chatTimerRef.current) {
          clearTimeout(chatTimerRef.current);
          chatTimerRef.current = null;
        }
        sendPresenceNow(lastCursorRef.current, selectedIds, true);
        return;
      }
      if (chatTimerRef.current) {
        clearTimeout(chatTimerRef.current);
      }
      chatTimerRef.current = setTimeout(() => {
        chatTimerRef.current = null;
        sendPresenceNow(lastCursorRef.current, selectedIds, true);
      }, CHAT_THROTTLE_MS);
    },
    [currentUserId, isCollabDisabled, selectedIds, sendPresenceNow],
  );

  useEffect(() => {
    emitPresence(lastCursorRef.current, selectedIds, true);
  }, [emitPresence, selectedIds]);

  const updateConfirmedSeq = useCallback((seq: number): void => {
    if (seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
    }
  }, []);

  return {
    collaborators,
    collaboratorsCount,
    presenceStore,
    handleCursorMove,
    handleCursorChatChange,
    handleLiveTransformsChange,
    updateConfirmedSeq,
  };
}
