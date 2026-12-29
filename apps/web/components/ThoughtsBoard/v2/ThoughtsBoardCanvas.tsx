'use client';

import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { useQueryErrorType } from '@/hooks/useQueryErrorType';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import { useSession } from '@/lib/auth-client';
import { DESKTOP_BOARD_RECONCILE_EVENT } from '@/lib/desktop-collab-link';
import {
  ApplyBoardOpsDocument,
  BoardElementsDocument,
  PersonalThoughtsBoardDocument,
  ThoughtsBoardDocument,
  type PersonalThoughtsBoardQuery,
  type ThoughtsBoardQuery,
} from '@/src/gql/graphql';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import {
  SceneStore,
  getCollaboratorColor,
  zoomStoreToFit,
  type CanvasElement,
  type CanvasTheme,
  type ReconcileResult,
  type ToolType,
} from '@logyx/canvas-core';
import {
  CanvasView,
  ToolboxIsland,
  useCamera,
  useHistoryControls,
  useSelectedIds,
  useVisibleElements,
} from '@logyx/canvas-react';
import { useTheme } from 'next-themes';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ThoughtsSkeleton } from '../ThoughtsSkeleton';
import { BoardStatusPill, useBoardDomainActions } from './BoardDomainActionsBar';
import {
  CollabDebugHud,
  getCollabDebugSnapshot,
  recordDragFrame,
  recordEchoSuppressed,
  recordOpsResult,
  recordOpsTx,
  recordRemoteTransformTick,
} from './collabDiagnostics';
import {
  createBoardClientId,
  useBoardCollaboration,
} from './graphqlCollabTransport';
import {
  boardElementRowToCanvasElement,
  GraphqlPersistenceAdapter,
  type GqlBoardElementRow,
} from './graphqlPersistenceAdapter';

export type BoardData = NonNullable<
  | ThoughtsBoardQuery['thoughtsBoard']
  | PersonalThoughtsBoardQuery['personalThoughtsBoard']
>;

export interface ThoughtsBoardCanvasProps {
  readonly projectId?: string;
  readonly shareToken?: string;
  readonly initialData?: BoardData;
  readonly focusElementId?: string;
  readonly onFocusElementHandled?: () => void;
}

function versionSignature(el: CanvasElement): string {
  return `${el.version}:${el.versionNonce}:${el.isDeleted ? 1 : 0}:${el.index}:${el.parentId ?? ''}`;
}

export function ThoughtsBoardCanvas({
  projectId,
  shareToken,
  initialData,
  focusElementId,
  onFocusElementHandled,
}: ThoughtsBoardCanvasProps): React.ReactElement {
  const isPersonal = !projectId && !shareToken;
  const { isViewer, canManageProjects } = useWorkspacePermissions();
  const isReadOnly = (Boolean(shareToken) || isViewer) && !isPersonal;
  const canClearBoard = isPersonal || canManageProjects;

  const {
    data: personalData,
    loading: personalLoading,
    error: personalError,
    refetch: refetchPersonal,
  } = useQuery(PersonalThoughtsBoardDocument, {
    skip: !isPersonal || Boolean(initialData),
  });
  const {
    data: teamData,
    loading: teamLoading,
    error: teamError,
    refetch: refetchTeam,
  } = useQuery(ThoughtsBoardDocument, {
    variables: { projectId, shareToken },
    skip: isPersonal || Boolean(initialData),
  });

  const boardData = useMemo((): BoardData | undefined => {
    if (initialData) return initialData;
    return isPersonal
      ? (personalData?.personalThoughtsBoard ?? undefined)
      : (teamData?.thoughtsBoard ?? undefined);
  }, [initialData, isPersonal, personalData, teamData]);

  const {
    data: elementsData,
    loading: elementsLoading,
    error: elementsError,
    refetch: refetchElements,
  } = useQuery(BoardElementsDocument, {
    variables: { boardId: boardData?.id ?? '', shareToken },
    skip: !boardData?.id,
    fetchPolicy: 'cache-and-network',
  });

  const errorType = useQueryErrorType(personalError ?? teamError ?? elementsError);
  const setActiveDocumentId = useActiveDocumentStore((s) => s.setActiveDocumentId);

  useEffect(() => {
    if (boardData?.id) setActiveDocumentId(boardData.id);
    return () => setActiveDocumentId(null);
  }, [boardData?.id, setActiveDocumentId]);

  const initialElements = useMemo(
    () => (elementsData?.boardElements ?? []).map(boardElementRowToCanvasElement),
    [elementsData?.boardElements],
  );

  if ((personalLoading || teamLoading || elementsLoading) && !elementsData) {
    return <ThoughtsSkeleton />;
  }
  if (errorType === 'unauthorized') return <AccessDenied section="Thoughts" />;
  if (errorType || !boardData) {
    return (
      <ErrorFallback
        section="Thoughts"
        errorType={errorType}
        onRetry={() => {
          void refetchPersonal();
          void refetchTeam();
          if (boardData?.id) void refetchElements();
        }}
      />
    );
  }

  const handleRefreshBoard = async (): Promise<void> => {
    if (isPersonal) await refetchPersonal();
    else await refetchTeam();
    await refetchElements();
  };

  return (
    <ThoughtsBoardCanvasSurface
      boardData={boardData}
      projectId={projectId}
      isPersonal={isPersonal}
      initialElements={initialElements}
      isReadOnly={isReadOnly}
      canClearBoard={canClearBoard}
      shareToken={shareToken}
      focusElementId={focusElementId}
      onFocusElementHandled={onFocusElementHandled}
      onRefreshBoard={handleRefreshBoard}
    />
  );
}

interface SurfaceProps {
  readonly boardData: BoardData;
  readonly projectId?: string;
  readonly isPersonal: boolean;
  readonly initialElements: readonly CanvasElement[];
  readonly isReadOnly: boolean;
  readonly canClearBoard: boolean;
  readonly shareToken?: string;
  readonly focusElementId?: string;
  readonly onFocusElementHandled?: () => void;
  readonly onRefreshBoard: () => Promise<void>;
}

const COLLAB_SYNC_THROTTLE_MS = 45;
const SOLO_SYNC_THROTTLE_MS = 300;
const RETRY_BASE_MS = 500;
const RETRY_MAX_MS = 5_000;

function ThoughtsBoardCanvasSurface({
  boardData,
  projectId,
  isPersonal,
  initialElements,
  isReadOnly,
  canClearBoard,
  shareToken,
  focusElementId,
  onFocusElementHandled,
  onRefreshBoard,
}: SurfaceProps): React.ReactElement {
  const apolloClient = useApolloClient();
  const [mutateApplyOps] = useMutation(ApplyBoardOpsDocument);
  const { resolvedTheme } = useTheme();
  const { data: sessionData } = useSession();
  const { isDesktop, cloudUserId } = useWorkspaceMode();
  const effectiveUserId =
    isDesktop && cloudUserId ? cloudUserId : sessionData?.user?.id;
  const clientId = useMemo(() => createBoardClientId(), [boardData.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const store = useMemo(() => new SceneStore(initialElements), [boardData.id]);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);
  const [appTheme, setAppTheme] = useState<CanvasTheme>(
    resolvedTheme === 'light' ? 'light' : 'dark',
  );
  const [theme, setTheme] = useState<CanvasTheme>(
    resolvedTheme === 'light' ? 'light' : 'dark',
  );
  useEffect(() => {
    if (resolvedTheme === 'light' || resolvedTheme === 'dark') {
      setAppTheme(resolvedTheme);
      setTheme(resolvedTheme);
    }
  }, [resolvedTheme]);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'error'>('idle');

  const syncedMapRef = useRef<Map<string, string>>(new Map());
  const seededStoreRef = useRef<SceneStore | null>(null);
  if (seededStoreRef.current !== store) {
    seededStoreRef.current = store;
    const seeded = new Map<string, string>();
    for (const [id, el] of store.getState().elements) {
      seeded.set(id, versionSignature(el));
    }
    syncedMapRef.current = seeded;
  }
  const suppressDirtyRef = useRef<boolean>(false);
  const dirtyQueueRef = useRef<Map<string, CanvasElement>>(new Map());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFlushTimeRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const retryAttemptRef = useRef<number>(0);
  const collaboratorsCountRef = useRef<number>(0);

  const markElementsSynced = useCallback(
    (els: readonly CanvasElement[]): void => {
      const currentElements = store.getState().elements;
      for (const el of els) {
        const sig = versionSignature(el);
        const local = currentElements.get(el.id);
        const exactMatch = !local || versionSignature(local) === sig;
        if (!exactMatch && (!local || local.version < el.version)) {
          continue;
        }
        if (exactMatch) {
          syncedMapRef.current.set(el.id, sig);
        }
        const queued = dirtyQueueRef.current.get(el.id);
        if (!queued) {
          continue;
        }
        const isSuperseded =
          exactMatch || (local !== undefined && local.version > el.version)
            ? versionSignature(queued) === sig || queued.version <= el.version
            : queued.version < el.version;
        if (isSuperseded) {
          dirtyQueueRef.current.delete(el.id);
        }
      }
    },
    [store],
  );

  const adapter = useMemo(
    () =>
      new GraphqlPersistenceAdapter({
        shareToken,
        fetchElements: async (vars) =>
          (
            await apolloClient.query({
              query: BoardElementsDocument,
              variables: vars,
              fetchPolicy: 'network-only',
            })
          ).data,
        mutateOps: async (vars) => (await mutateApplyOps({ variables: vars })).data,
      }),
    [apolloClient, mutateApplyOps, shareToken],
  );

  const visibleElements = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  const [cursorChatOpen, setCursorChatOpen] = useState(false);
  const flushDirtyOpsRef = useRef<() => Promise<void>>(async () => undefined);

  const scheduleFlush = useCallback(
    (immediate = false): void => {
      if (isReadOnly || dirtyQueueRef.current.size === 0 || inFlightRef.current) {
        return;
      }
      if (immediate) {
        if (flushTimerRef.current) {
          clearTimeout(flushTimerRef.current);
          flushTimerRef.current = null;
        }
        void flushDirtyOpsRef.current();
        return;
      }
      const throttleMs =
        collaboratorsCountRef.current > 0
          ? COLLAB_SYNC_THROTTLE_MS
          : SOLO_SYNC_THROTTLE_MS;
      const elapsed = Date.now() - lastFlushTimeRef.current;
      if (elapsed >= throttleMs) {
        if (flushTimerRef.current) {
          clearTimeout(flushTimerRef.current);
          flushTimerRef.current = null;
        }
        void flushDirtyOpsRef.current();
        return;
      }
      if (!flushTimerRef.current) {
        flushTimerRef.current = setTimeout(() => {
          flushTimerRef.current = null;
          void flushDirtyOpsRef.current();
        }, throttleMs - elapsed);
      }
    },
    [isReadOnly],
  );

  const applyRemoteElementsSynced = useCallback(
    (remoteEls: readonly CanvasElement[]): ReconcileResult => {
      suppressDirtyRef.current = true;
      let res: ReconcileResult;
      try {
        res = store.applyRemoteElements(remoteEls);
        if (res.accepted.length > 0) {
          markElementsSynced(res.accepted);
          recordEchoSuppressed(res.accepted.length);
        }
      } finally {
        suppressDirtyRef.current = false;
      }
      if (res.merged && res.merged.length > 0) {
        for (const el of res.merged) {
          dirtyQueueRef.current.set(el.id, el);
        }
        scheduleFlush();
      }
      return res;
    },
    [markElementsSynced, scheduleFlush, store],
  );

  const {
    collaboratorsCount,
    presenceStore,
    handleCursorMove,
    handleCursorChatChange,
    handleLiveTransformsChange,
    updateConfirmedSeq,
  } = useBoardCollaboration({
    boardId: boardData.id,
    clientId,
    initialSeq: Number(boardData.seq ?? 0),
    isReadOnly,
    isPersonal,
    currentUserId: effectiveUserId,
    currentUserName: sessionData?.user?.name || sessionData?.user?.email?.split('@')[0],
    store,
    adapter,
    selectedIds,
    onMarkSynced: markElementsSynced,
    onApplyRemoteElements: applyRemoteElementsSynced,
  });
  const canUseCursorChat = !isReadOnly && !isPersonal;
  const localUserName =
    sessionData?.user?.name || sessionData?.user?.email?.split('@')[0] || undefined;
  const localUserColor = effectiveUserId
    ? getCollaboratorColor(effectiveUserId)
    : undefined;

  collaboratorsCountRef.current = collaboratorsCount;

  useEffect(() => {
    const res = applyRemoteElementsSynced(initialElements);
    if (res.accepted.length === 0 && initialElements.length > 0) {
      markElementsSynced(initialElements);
    }
  }, [applyRemoteElementsSynced, initialElements, markElementsSynced]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleReconcile = (event: Event): void => {
      const detail = (
        event as CustomEvent<{
          readonly boardId?: string;
          readonly elements?: readonly GqlBoardElementRow[];
        }>
      ).detail;
      if (!detail || detail.boardId !== boardData.id || !detail.elements?.length) {
        return;
      }
      const mapped = detail.elements.map(boardElementRowToCanvasElement);
      applyRemoteElementsSynced(mapped);
    };
    window.addEventListener(DESKTOP_BOARD_RECONCILE_EVENT, handleReconcile);
    return () => {
      window.removeEventListener(DESKTOP_BOARD_RECONCILE_EVENT, handleReconcile);
    };
  }, [applyRemoteElementsSynced, boardData.id]);

  const flushDirtyOps = useCallback(async (): Promise<void> => {
    if (isReadOnly || dirtyQueueRef.current.size === 0 || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    const startMs = Date.now();
    lastFlushTimeRef.current = startMs;
    const batch = Array.from(dirtyQueueRef.current.values());
    const batchSignatures = new Map<string, string>();
    const sentVersionById = new Map<string, number>();
    const sentNonceById = new Map<string, number>();
    dirtyQueueRef.current.clear();
    for (const el of batch) {
      const sig = versionSignature(el);
      batchSignatures.set(el.id, sig);
      sentVersionById.set(el.id, el.version);
      sentNonceById.set(el.id, el.versionNonce);
      syncedMapRef.current.set(el.id, sig);
    }
    recordOpsTx(batch.length);
    setSyncState('syncing');
    try {
      const res = await adapter.applyOps(boardData.id, batch, clientId);
      const rttMs = Date.now() - startMs;
      retryAttemptRef.current = 0;
      updateConfirmedSeq(res.seq);
      const serverMerged: CanvasElement[] = [];
      for (const el of res.acceptedElements ?? []) {
        const sentVersion = sentVersionById.get(el.id);
        const sentNonce = sentNonceById.get(el.id);
        if (
          sentVersion !== undefined &&
          (el.version > sentVersion || el.versionNonce !== sentNonce)
        ) {
          serverMerged.push(el);
        }
      }
      const reconcileList = [...serverMerged, ...res.rejectedElements];
      recordOpsResult(rttMs, serverMerged.length, res.rejectedElements.length);
      if (reconcileList.length > 0) {
        applyRemoteElementsSynced(reconcileList);
      }
      setSyncState('idle');
    } catch {
      for (const el of batch) {
        const sentSig = batchSignatures.get(el.id);
        if (sentSig && syncedMapRef.current.get(el.id) === sentSig) {
          syncedMapRef.current.delete(el.id);
        }
        if (!dirtyQueueRef.current.has(el.id)) {
          dirtyQueueRef.current.set(el.id, el);
        }
      }
      const attempt = retryAttemptRef.current;
      retryAttemptRef.current += 1;
      const delay = Math.min(RETRY_BASE_MS * 2 ** attempt, RETRY_MAX_MS);
      setSyncState('error');
      if (!flushTimerRef.current) {
        flushTimerRef.current = setTimeout(() => {
          flushTimerRef.current = null;
          void flushDirtyOpsRef.current();
        }, delay);
      }
    } finally {
      inFlightRef.current = false;
      if (retryAttemptRef.current === 0 && dirtyQueueRef.current.size > 0) {
        scheduleFlush();
      }
    }
  }, [
    adapter,
    applyRemoteElementsSynced,
    boardData.id,
    clientId,
    isReadOnly,
    scheduleFlush,
    updateConfirmedSeq,
  ]);

  flushDirtyOpsRef.current = flushDirtyOps;

  const handleLocalInteractionChange = useCallback(
    (active: boolean, flushed?: ReconcileResult): void => {
      if (flushed) {
        if (flushed.accepted.length > 0) {
          markElementsSynced(flushed.accepted);
        }
        if (flushed.merged && flushed.merged.length > 0) {
          for (const el of flushed.merged) {
            dirtyQueueRef.current.set(el.id, el);
          }
        }
      }
      if (!active && dirtyQueueRef.current.size > 0) {
        scheduleFlush(true);
      }
    },
    [markElementsSynced, scheduleFlush],
  );

  useEffect(() => {
    if (isReadOnly) return undefined;
    const dirtyQueue = dirtyQueueRef.current;
    const unsubscribe = store.subscribe(() => {
      if (suppressDirtyRef.current) return;
      let dirty = false;
      for (const [id, el] of store.getState().elements) {
        if (syncedMapRef.current.get(id) !== versionSignature(el)) {
          dirtyQueue.set(id, el);
          dirty = true;
        }
      }
      if (!dirty) return;
      scheduleFlush();
    });
    return () => {
      unsubscribe();
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      if (dirtyQueue.size > 0) {
        void flushDirtyOpsRef.current();
      }
    };
  }, [isReadOnly, scheduleFlush, store]);

  const { menuActions, dialogs } = useBoardDomainActions({
    store,
    boardData,
    projectId,
    isPersonal,
    isReadOnly,
    canClearBoard,
    visibleElements,
    selectedIds,
    onRefreshBoard,
  });

  const lastFocusedIdRef = useRef<string | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focusElementId) {
      lastFocusedIdRef.current = null;
      return;
    }
    if (lastFocusedIdRef.current === focusElementId) {
      return;
    }
    const elementsMap = store.getState().elements;
    let target = elementsMap.get(focusElementId);
    if (!target) {
      for (const el of elementsMap.values()) {
        if (el.meta?.fokeraId === focusElementId) {
          target = el;
          break;
        }
      }
    }
    if (!target || target.isDeleted) {
      return;
    }
    lastFocusedIdRef.current = focusElementId;
    store.setSelection([target.id]);
    const rect = surfaceRef.current?.getBoundingClientRect();
    const width =
      rect && rect.width > 0
        ? rect.width
        : typeof window !== 'undefined'
          ? window.innerWidth
          : 1200;
    const height =
      rect && rect.height > 0
        ? rect.height
        : typeof window !== 'undefined'
          ? window.innerHeight
          : 800;
    zoomStoreToFit(store, { width, height }, 'smart');
    onFocusElementHandled?.();
  }, [focusElementId, initialElements, onFocusElementHandled, store]);

  const getRttMs = useCallback((): number | null => {
    const snap = getCollabDebugSnapshot();
    return snap.cloudOpsRttLastMs ?? snap.lastOpsRttMs;
  }, []);

  const collabPerfHooks = useMemo(
    () => ({
      onDragFrame: recordDragFrame,
      onRemoteTransformTick: recordRemoteTransformTick,
    }),
    [],
  );

  const arrowCount = useMemo(
    () =>
      visibleElements.filter((el) => el.type === 'arrow' || el.type === 'line')
        .length,
    [visibleElements],
  );

  const traceContext = useMemo(
    () => ({
      boardId: boardData.id,
      isDesktop,
      elementCount: visibleElements.length,
      arrowCount,
    }),
    [arrowCount, boardData.id, isDesktop, visibleElements.length],
  );

  return (
    <div ref={surfaceRef} className="relative h-full w-full overflow-hidden">
      <CanvasView
        key={appTheme}
        store={store}
        readOnly={isReadOnly}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
        theme={theme}
        defaultBackgroundColor={appTheme === 'dark' ? '#141418' : '#f4f4f7'}
        onThemeChange={setTheme}
        contextMenuActions={menuActions}
        presenceStore={presenceStore}
        getRttMs={getRttMs}
        collabPerfHooks={collabPerfHooks}
        onCursorMove={handleCursorMove}
        onCursorChatChange={canUseCursorChat ? handleCursorChatChange : undefined}
        cursorChatOpen={canUseCursorChat ? cursorChatOpen : false}
        onCursorChatOpenChange={canUseCursorChat ? setCursorChatOpen : undefined}
        onLiveTransformsChange={canUseCursorChat ? handleLiveTransformsChange : undefined}
        onLocalInteractionChange={handleLocalInteractionChange}
        localUserColor={localUserColor}
        localUserName={localUserName}
        className="h-full w-full"
      />
      {isReadOnly && !shareToken && (
        <div className="pointer-events-none absolute top-4 right-4 z-20 rounded-md border bg-background/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur-md">
          Viewer (Read-Only)
        </div>
      )}
      {!isReadOnly && (
        <div className="pointer-events-auto absolute top-4 left-1/2 z-20 max-w-[calc(100%-32px)] -translate-x-1/2">
          <ToolboxIsland
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            toolLocked={toolLocked}
            onToggleToolLock={() => setToolLocked((prev) => !prev)}
            onUndo={() => history.undo()}
            onRedo={() => history.redo()}
            onDeleteSelected={() =>
              selectedIds.size > 0 && store.deleteElements(Array.from(selectedIds))
            }
            cursorChatActive={canUseCursorChat ? cursorChatOpen : false}
            onToggleCursorChat={
              canUseCursorChat ? () => setCursorChatOpen((prev) => !prev) : undefined
            }
            extraActions={menuActions}
            theme={theme}
          />
        </div>
      )}
      <BoardStatusPill
        store={store}
        theme={theme}
        camera={camera}
        visibleCount={visibleElements.length}
        isReadOnly={isReadOnly}
        syncState={syncState}
        collaboratorsCount={collaboratorsCount}
      />
      <CollabDebugHud traceContext={traceContext} />
      {dialogs}
    </div>
  );
}
