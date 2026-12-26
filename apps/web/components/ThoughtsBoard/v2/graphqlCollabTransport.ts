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
  type PersistenceAdapter,
  type Point,
  type SceneStore,
} from '@logyx/canvas-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { boardElementRowToCanvasElement } from './graphqlPersistenceAdapter';

export type UpdateBoardPresenceExecutor = (
  variables: UpdateBoardPresenceMutationVariables,
) => Promise<UpdateBoardPresenceMutation | null | undefined>;

export interface GraphqlCollabTransportOptions {
  readonly sendPresenceMutation: UpdateBoardPresenceExecutor;
  readonly sendOpsMutation?: (
    boardId: string,
    elements: readonly CanvasElement[],
  ) => Promise<void>;
}

export class GraphqlCollabTransport implements CollabTransport {
  private activeBoardId: string | null = null;
  private readonly handlers = new Set<(message: CollabMessage) => void>();
  private readonly sendPresenceMutation: UpdateBoardPresenceExecutor;
  private readonly sendOpsMutation?: (
    boardId: string,
    elements: readonly CanvasElement[],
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
    void this.sendPresenceMutation({
      input: {
        boardId: this.activeBoardId,
        cursorX: presence.cursor ? presence.cursor.x : null,
        cursorY: presence.cursor ? presence.cursor.y : null,
        selectedIds: [...presence.selectedIds],
        color: presence.color,
        chatMessage: presence.chatMessage ?? null,
      },
    }).catch(() => undefined);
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
  ): void {
    if (!event || !this.activeBoardId || event.boardId !== this.activeBoardId) {
      return;
    }
    if (currentUserId && event.actorId === currentUserId) {
      return;
    }
    const elements = event.elements.map(boardElementRowToCanvasElement);
    const msg: CollabMessage = {
      type: 'ops',
      seq: event.seq,
      elements,
    };
    for (const handler of this.handlers) {
      handler(msg);
    }
  }

  public handleRemotePresenceEvent(
    event: BoardPresenceSubscription['boardPresence'] | null | undefined,
    currentUserId?: string,
  ): void {
    if (!event || !this.activeBoardId || event.boardId !== this.activeBoardId) {
      return;
    }
    if (currentUserId && event.userId === currentUserId) {
      return;
    }
    const collaborator: CollaboratorPresence = {
      userId: event.userId,
      name: event.name,
      color: event.color || getCollaboratorColor(event.userId),
      cursor: event.cursor ? { x: event.cursor.x, y: event.cursor.y } : null,
      selectedIds: event.selectedIds,
      chatMessage: event.chatMessage ?? null,
      updatedAt: event.updatedAt || Date.now(),
    };
    const msg: CollabMessage = {
      type: 'presence',
      collaborator,
    };
    for (const handler of this.handlers) {
      handler(msg);
    }
  }
}

export interface UseBoardCollaborationParams {
  readonly boardId: string;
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
  readonly updateConfirmedSeq: (seq: number) => void;
}

const PRESENCE_THROTTLE_MS = 100;
const CHAT_THROTTLE_MS = 75;
const CURSOR_MIN_DELTA_PX = 2;

export function useBoardCollaboration({
  boardId,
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
  const lastCursorRef = useRef<Point | null>(null);
  const lastSentCursorRef = useRef<Point | null>(null);
  const lastSentSelectionSigRef = useRef<string>('');
  const chatMessageRef = useRef<string | null>(null);
  const lastSentChatRef = useRef<string | null>(null);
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
        onMarkSynced(envelope.elements);
        const reconciled = store.applyRemoteElements(envelope.elements);
        onMarkSynced(reconciled.accepted);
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
        onMarkSynced(msg.elements);
        const res = store.applyRemoteElements(msg.elements);
        onMarkSynced(res.accepted);
        if (msg.seq > expectedMaxSeq && lastSeqRef.current > 0) {
          void catchUpSinceSeq();
        }
        if (msg.seq > lastSeqRef.current) {
          lastSeqRef.current = msg.seq;
        }
      } else if (msg.type === 'presence') {
        setCollaboratorsMap((prev) => {
          const next = pruneStaleCollaborators(prev, Date.now());
          next.set(msg.collaborator.userId, msg.collaborator);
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
      transport.handleRemoteOpsEvent(data.data?.boardOps, currentUserId);
    },
  });

  useSubscription(BoardPresenceDocument, {
    variables: { boardId },
    skip: !boardId || isCollabDisabled,
    onData: ({ data }) => {
      transport.handleRemotePresenceEvent(data.data?.boardPresence, currentUserId);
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
    (cursor: Point | null, sel: ReadonlySet<string>, forceChat = false): void => {
      if (isCollabDisabled || !currentUserId) return;
      const selectionArr = Array.from(sel);
      const selectionSig = selectionArr.join(',');
      const prevCursor = lastSentCursorRef.current;
      const prevSelectionSig = lastSentSelectionSigRef.current;
      const currentChat = chatMessageRef.current;
      const chatChanged = currentChat !== lastSentChatRef.current;

      if (
        !forceChat &&
        !chatChanged &&
        cursor === null &&
        prevCursor === null &&
        selectionSig === prevSelectionSig
      ) {
        return;
      }
      if (
        !forceChat &&
        !chatChanged &&
        cursor !== null &&
        prevCursor !== null &&
        selectionSig === prevSelectionSig &&
        Math.hypot(cursor.x - prevCursor.x, cursor.y - prevCursor.y) < CURSOR_MIN_DELTA_PX
      ) {
        return;
      }

      const now = Date.now();
      lastPresenceSentAtRef.current = now;
      lastSentCursorRef.current = cursor;
      lastSentSelectionSigRef.current = selectionSig;
      lastSentChatRef.current = currentChat;

      transport.sendPresence({
        userId: currentUserId,
        name: currentUserName || 'Collaborator',
        color: getCollaboratorColor(currentUserId),
        cursor,
        selectedIds: selectionArr,
        chatMessage: currentChat,
        updatedAt: now,
      });
    },
    [currentUserId, currentUserName, isCollabDisabled, transport],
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
        sendPresenceNow(cursor, sel);
        return;
      }
      if (!presenceTimerRef.current) {
        presenceTimerRef.current = setTimeout(() => {
          presenceTimerRef.current = null;
          sendPresenceNow(lastCursorRef.current, sel);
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
    updateConfirmedSeq,
  };
}
