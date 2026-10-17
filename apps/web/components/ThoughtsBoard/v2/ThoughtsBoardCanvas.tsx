'use client';

import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { useQueryErrorType } from '@/hooks/useQueryErrorType';
import {
  ApplyBoardOpsDocument,
  BoardElementsDocument,
  PersonalThoughtsBoardDocument,
  ThoughtsBoardDocument,
  ToggleBoardPublicDocument,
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
import { toast } from 'sonner';
import { ThoughtsSkeleton } from '../ThoughtsSkeleton';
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

  return (
    <ThoughtsBoardCanvasSurface
      boardData={boardData}
      initialElements={initialElements}
      isReadOnly={isReadOnly}
      shareToken={shareToken}
    />
  );
}

interface SurfaceProps {
  readonly boardData: BoardData;
  readonly initialElements: readonly CanvasElement[];
  readonly isReadOnly: boolean;
  readonly shareToken?: string;
}

function ThoughtsBoardCanvasSurface({
  boardData,
  initialElements,
  isReadOnly,
  shareToken,
}: SurfaceProps): React.ReactElement {
  const apolloClient = useApolloClient();
  const [mutateApplyOps] = useMutation(ApplyBoardOpsDocument);
  const [toggleBoardPublic] = useMutation(ToggleBoardPublicDocument);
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

  const handleShareToggle = async (): Promise<void> => {
    try {
      const nextPublic = !boardData.isPublic;
      const res = await toggleBoardPublic({
        variables: { boardId: boardData.id, isPublic: nextPublic },
      });
      const token = res.data?.toggleBoardPublic?.shareToken;
      if (nextPublic && token && typeof window !== 'undefined') {
        await navigator.clipboard.writeText(`${window.location.origin}/share/${token}`);
        toast.success('Public share link copied to clipboard');
      } else {
        toast.success(nextPublic ? 'Board sharing enabled' : 'Board sharing disabled');
      }
    } catch {
      toast.error('Failed to update board sharing settings');
    }
  };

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
            theme={theme}
          />
        </div>
      )}
      <div
        style={{
          background: theme === 'dark' ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)',
          color: theme === 'dark' ? '#cbd5e1' : '#334155',
          borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.14)',
        }}
        className="pointer-events-auto absolute bottom-4 left-4 z-20 flex items-stretch divide-x divide-slate-500/25 rounded-md border font-mono text-xs shadow-sm backdrop-blur-md"
      >
        <button type="button" onClick={() => store.setCamera({ ...camera, zoom: Math.max(0.1, Number((camera.zoom - 0.1).toFixed(2))) })} className="px-2.5 py-1.5 opacity-80 transition-opacity hover:opacity-100 cursor-pointer" aria-label="Zoom out">-</button>
        <button type="button" onClick={() => store.setCamera({ scrollX: 0, scrollY: 0, zoom: 1 })} className="px-2.5 py-1.5 opacity-80 transition-opacity hover:opacity-100 cursor-pointer" aria-label="Reset zoom">{Math.round(camera.zoom * 100)}%</button>
        <button type="button" onClick={() => store.setCamera({ ...camera, zoom: Math.min(5, Number((camera.zoom + 0.1).toFixed(2))) })} className="px-2.5 py-1.5 opacity-80 transition-opacity hover:opacity-100 cursor-pointer" aria-label="Zoom in">+</button>
        <span className="flex items-center px-2.5 py-1.5">Items: {visibleElements.length}</span>
        {!isReadOnly && (
          <>
            <span className="flex items-center px-2.5 py-1.5">{syncState === 'syncing' ? 'Saving...' : syncState === 'error' ? 'Sync error' : 'Saved'}</span>
            <button type="button" onClick={() => void handleShareToggle()} className="px-2.5 py-1.5 font-semibold opacity-85 transition-opacity hover:opacity-100 cursor-pointer" aria-label="Toggle public share link">{boardData.isPublic ? 'Shared' : 'Share'}</button>
          </>
        )}
      </div>
    </div>
  );
}
