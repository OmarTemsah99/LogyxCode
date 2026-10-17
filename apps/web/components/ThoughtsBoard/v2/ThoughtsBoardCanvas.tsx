'use client';

import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { useQueryErrorType } from '@/hooks/useQueryErrorType';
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
  type CanvasElement,
  type CanvasTheme,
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
  boardElementRowToCanvasElement,
  GraphqlPersistenceAdapter,
} from './graphqlPersistenceAdapter';

export type BoardData = NonNullable<
  | ThoughtsBoardQuery['thoughtsBoard']
  | PersonalThoughtsBoardQuery['personalThoughtsBoard']
>;

export interface ThoughtsBoardCanvasProps {
  readonly projectId?: string;
  readonly shareToken?: string;
  readonly initialData?: BoardData;
}

function versionSignature(el: CanvasElement): string {
  return `${el.version}:${el.versionNonce}:${el.isDeleted ? 1 : 0}:${el.index}:${el.parentId ?? ''}`;
}

export function ThoughtsBoardCanvas({
  projectId,
  shareToken,
  initialData,
}: ThoughtsBoardCanvasProps): React.ReactElement {
  const isPersonal = !projectId && !shareToken;
  const isReadOnly = Boolean(shareToken) && !isPersonal;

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
      shareToken={shareToken}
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
  readonly shareToken?: string;
  readonly onRefreshBoard: () => Promise<void>;
}

function ThoughtsBoardCanvasSurface({
  boardData,
  projectId,
  isPersonal,
  initialElements,
  isReadOnly,
  shareToken,
  onRefreshBoard,
}: SurfaceProps): React.ReactElement {
  const apolloClient = useApolloClient();
  const [mutateApplyOps] = useMutation(ApplyBoardOpsDocument);
  const { resolvedTheme } = useTheme();

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const store = useMemo(() => new SceneStore(initialElements), [boardData.id]);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);
  const [theme, setTheme] = useState<CanvasTheme>(resolvedTheme === 'light' ? 'light' : 'dark');
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'error'>('idle');

  const syncedMapRef = useRef<Map<string, string>>(new Map());
  const dirtyQueueRef = useRef<Map<string, CanvasElement>>(new Map());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const adapter = useMemo(
    () =>
      new GraphqlPersistenceAdapter({
        shareToken,
        fetchElements: async (vars) =>
          (await apolloClient.query({ query: BoardElementsDocument, variables: vars, fetchPolicy: 'network-only' })).data,
        mutateOps: async (vars) => (await mutateApplyOps({ variables: vars })).data,
      }),
    [apolloClient, mutateApplyOps, shareToken],
  );

  useEffect(() => {
    for (const el of initialElements) {
      if (!syncedMapRef.current.has(el.id)) {
        syncedMapRef.current.set(el.id, versionSignature(el));
      }
    }
    const res = store.applyRemoteElements(initialElements);
    for (const accepted of res.accepted) {
      syncedMapRef.current.set(accepted.id, versionSignature(accepted));
    }
  }, [initialElements, store]);

  const flushDirtyOps = useCallback(async (): Promise<void> => {
    if (isReadOnly || dirtyQueueRef.current.size === 0) return;
    const batch = Array.from(dirtyQueueRef.current.values());
    dirtyQueueRef.current.clear();
    for (const el of batch) syncedMapRef.current.set(el.id, versionSignature(el));
    setSyncState('syncing');
    try {
      const res = await adapter.applyOps(boardData.id, batch);
      if (res.rejectedElements.length > 0) {
        for (const r of res.rejectedElements) syncedMapRef.current.set(r.id, versionSignature(r));
        store.applyRemoteElements(res.rejectedElements);
      }
      setSyncState('idle');
    } catch {
      setSyncState('error');
    }
  }, [adapter, boardData.id, isReadOnly, store]);

  useEffect(() => {
    if (isReadOnly) return undefined;
    const unsubscribe = store.subscribe(() => {
      let dirty = false;
      for (const [id, el] of store.getState().elements) {
        if (syncedMapRef.current.get(id) !== versionSignature(el)) {
          dirtyQueueRef.current.set(id, el);
          dirty = true;
        }
      }
      if (!dirty) return;
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(() => void flushDirtyOps(), 250);
    });
    return () => {
      unsubscribe();
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    };
  }, [flushDirtyOps, isReadOnly, store]);

  const visibleElements = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  const { menuActions, dialogs } = useBoardDomainActions({
    store,
    boardData,
    projectId,
    isPersonal,
    isReadOnly,
    visibleElements,
    selectedIds,
    onRefreshBoard,
  });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <CanvasView
        store={store}
        readOnly={isReadOnly}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
        theme={theme}
        onThemeChange={setTheme}
        contextMenuActions={menuActions}
        className="h-full w-full"
      />
      {!isReadOnly && (
        <div className="pointer-events-auto absolute top-4 left-1/2 z-20 -translate-x-1/2">
          <ToolboxIsland
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            toolLocked={toolLocked}
            onToggleToolLock={() => setToolLocked((prev) => !prev)}
            onUndo={() => history.undo()}
            onRedo={() => history.redo()}
            onDeleteSelected={() => selectedIds.size > 0 && store.deleteElements(Array.from(selectedIds))}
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
      />
      {dialogs}
    </div>
  );
}
