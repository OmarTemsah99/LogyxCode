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
  pruneStaleCollaborators,
  type CanvasElement,
  type CollaboratorPresence,
  type CollabMessage,
  type CollabTransport,
  type ElementLiveTransform,
  type PersistenceAdapter,
  type Point,
  type SceneStore,
} from '@logyx/canvas-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  recordOpsRx,
  recordPresenceError,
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
    recordPresenceTx();
    void this.sendPresenceMutation({
      input: {
        boardId: this.activeBoardId,
        ...(presence.clientId ? { clientId: presence.clientId } : {}),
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
    const collaborator: CollaboratorPresence = {
      userId: event.userId,
      clientId: event.clientId ?? null,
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
      updatedAt: event.updatedAt || Date.now(),
    };
    const msg: CollabMessage = {
      type: 'presence',
      collaborator,
    };
    recordPresenceRx();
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
}

export interface UseBoardCollaborationResult {
  readonly collaborators: readonly CollaboratorPresence[];
  readonly handleCursorMove: (worldPoint: Point | null) => void;
  readonly handleCursorChatChange: (message: string | null) => void;
  readonly handleLiveTransformsChange: (
    transforms: readonly ElementLiveTransform[],
  ) => void;
  readonly updateConfirmedSeq: (seq: number) => void;
}

const PRESENCE_THROTTLE_MS = 33;
const CHAT_THROTTLE_MS = 40;
const CURSOR_MIN_DELTA_PX = 2;
const MAX_LIVE_TRANSFORMS = 50;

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
}: UseBoardCollaborationParams): UseBoardCollaborationResult {
  const isCollabDisabled = isReadOnly || isPersonal;
  const [mutatePresence] = useMutation(UpdateBoardPresenceDocument);
  const [collaboratorsMap, setCollaboratorsMap] = useState<
    Map<string, CollaboratorPresence>
  >(() => new Map());

  const lastSeqRef = useRef<number>(initialSeq);
  const selectedIdsRef = useRef<ReadonlySet<string>>(selectedIds);
  selectedIdsRef.current = selectedIds;
  const lastCursorRef = useRef<Point | null>(null);
  const lastSentCursorRef = useRef<Point | null>(null);
  const lastSentSelectionSigRef = useRef<string>('');
  const chatMessageRef = useRef<string | null>(null);
  const lastSentChatRef = useRef<string | null>(null);
  const liveTransformsRef = useRef<readonly ElementLiveTransform[]>([]);
  const lastSentTransformsSigRef = useRef<string>('');
  const lastPresenceSentAtRef = useRef<number>(0);
  const presenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const transport = useMemo(
    () =>
      new GraphqlCollabTransport({
        sendPresenceMutation: async (vars) =>
          (await mutatePresence({ variables: vars })).data,
      }),
    [mutatePresence],
  );

  const catchUpSinceSeq = useCallback(async (): Promise<void> => {
    if (isCollabDisabled) return;
    try {
      const envelope = await adapter.loadBoard(boardId, lastSeqRef.current);
      if (envelope.elements.length > 0) {
        const reconciled = store.applyRemoteElements(envelope.elements);
        if (reconciled.accepted.length > 0) {
          onMarkSynced(reconciled.accepted);
        }
      }
      if (envelope.seq > lastSeqRef.current) {
        lastSeqRef.current = envelope.seq;
      }
    } catch {
      // Ignore transient network errors during background catch-up
    }
  }, [adapter, boardId, isCollabDisabled, onMarkSynced, store]);

  useEffect(() => {
    if (isCollabDisabled) return undefined;
    void transport.connect(boardId);
    const unsubscribe = transport.onMessage((msg) => {
      if (msg.type === 'ops') {
        const expectedMaxSeq = lastSeqRef.current + msg.elements.length;
        const res = store.applyRemoteElements(msg.elements);
        if (res.accepted.length > 0) {
          onMarkSynced(res.accepted);
        }
        if (msg.seq > expectedMaxSeq && lastSeqRef.current > 0) {
          void catchUpSinceSeq();
        }
        if (msg.seq > lastSeqRef.current) {
          lastSeqRef.current = msg.seq;
        }
      } else if (msg.type === 'presence') {
        setCollaboratorsMap((prev) => {
          const next = pruneStaleCollaborators(prev, Date.now());
          const collabKey = msg.collaborator.clientId || msg.collaborator.userId;
          next.set(collabKey, msg.collaborator);
          return next;
        });
      }
    });
    return () => {
      unsubscribe();
      transport.disconnect();
    };
  }, [boardId, catchUpSinceSeq, isCollabDisabled, onMarkSynced, store, transport]);

  useSubscription(BoardOpsDocument, {
    variables: { boardId },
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
    variables: { boardId },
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
    document.addEventListener('visibilitychange', handleReconnect);
    const pruneTimer = setInterval(() => {
      setCollaboratorsMap((prev) => {
        if (prev.size === 0) return prev;
        return pruneStaleCollaborators(prev, Date.now());
      });
    }, 10_000);
    return () => {
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      clearInterval(pruneTimer);
    };
  }, [catchUpSinceSeq, isCollabDisabled]);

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
      lastPresenceSentAtRef.current = now;
      lastSentCursorRef.current = cursor;
      lastSentSelectionSigRef.current = selectionSig;
      lastSentChatRef.current = currentChat;
      lastSentTransformsSigRef.current = transformsSig;

      transport.sendPresence({
        userId: currentUserId,
        clientId,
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
    (transforms: readonly ElementLiveTransform[]): void => {
      const capped = transforms.slice(0, MAX_LIVE_TRANSFORMS);
      const hadPrev = lastSentTransformsSigRef.current.length > 0;
      const nextSig = serializeTransforms(capped);
      const transformsChanged = nextSig !== lastSentTransformsSigRef.current;
      liveTransformsRef.current = capped;
      if (capped.length === 0) {
        if (hadPrev) {
          emitPresence(lastCursorRef.current, selectedIdsRef.current, true);
        }
        return;
      }
      if (transformsChanged) {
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

  const collaborators = useMemo(
    () => Array.from(collaboratorsMap.values()),
    [collaboratorsMap],
  );

  return {
    collaborators,
    handleCursorMove,
    handleCursorChatChange,
    handleLiveTransformsChange,
    updateConfirmedSeq,
  };
}
