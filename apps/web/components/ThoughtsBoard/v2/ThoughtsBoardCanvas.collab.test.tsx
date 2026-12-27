import React from 'react';
import { act, render, screen } from '@testing-library/react';
import {
  createCardElement,
  type CanvasElement,
  type ElementLiveTransform,
  type ReconcileResult,
  type SceneStore,
} from '@logyx/canvas-core';
import {
  CollabDebugHud,
  getCollabDebugSnapshot,
  resetCollabDebug,
} from './collabDiagnostics';
import { BoardType } from '@/src/gql/graphql';
import {
  canvasElementToBoardElementOpInput,
  type GqlBoardElementRow,
} from './graphqlPersistenceAdapter';
import { ThoughtsBoardCanvas } from './ThoughtsBoardCanvas';

interface CapturedCanvasProps {
  store: SceneStore;
  onLiveTransformsChange?: (transforms: readonly ElementLiveTransform[]) => void;
  onLocalInteractionChange?: (active: boolean, flushed?: ReconcileResult) => void;
}

const callOrder: string[] = [];
let capturedCanvasProps: CapturedCanvasProps | null = null;
let mockApplyOpsImpl = jest.fn();
let mockMutatePresenceImpl = jest.fn();
let mockInitialRows: GqlBoardElementRow[] = [];

jest.mock('../../../hooks/useQueryErrorType', () => ({
  useQueryErrorType: () => null,
}));

jest.mock('../../../hooks/use-workspace-mode', () => ({
  useWorkspaceMode: () => ({ isDesktop: false, cloudUserId: null }),
}));

jest.mock('../../../hooks/use-workspace-permissions', () => ({
  useWorkspacePermissions: () => ({ isViewer: false, canManageProjects: true }),
}));

jest.mock('../../../lib/auth-client', () => ({
  useSession: () => ({
    data: {
      user: { id: 'user-local', name: 'Local User', email: 'local@example.com' },
    },
  }),
}));

jest.mock('../../../store/useActiveDocumentStore', () => ({
  useActiveDocumentStore: (
    selector: (s: { setActiveDocumentId: (id: string | null) => void }) => unknown,
  ) => selector({ setActiveDocumentId: jest.fn() }),
}));

jest.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'dark' }),
}));

jest.mock('../../../components/errors/AccessDenied', () => ({
  AccessDenied: () => null,
}));

jest.mock('../../../components/errors/ErrorFallback', () => ({
  ErrorFallback: () => null,
}));

jest.mock('../ThoughtsSkeleton', () => ({
  ThoughtsSkeleton: () => null,
}));

jest.mock('../../../lib/desktop-collab-link', () => ({
  DESKTOP_BOARD_RECONCILE_EVENT: 'desktop:board-reconcile',
}));

jest.mock('./BoardDomainActionsBar', () => ({
  BoardStatusPill: () => null,
  useBoardDomainActions: () => ({ menuActions: [], dialogs: null }),
}));

jest.mock('@apollo/client/react', () => ({
  useApolloClient: () => ({
    query: jest.fn(async () => ({ data: { boardElements: mockInitialRows } })),
  }),
  useQuery: (doc: { definitions?: Array<{ name?: { value?: string } }> }) => {
    const opName = doc?.definitions?.[0]?.name?.value;
    if (opName === 'BoardElements') {
      return {
        data: { boardElements: mockInitialRows },
        loading: false,
        error: undefined,
        refetch: jest.fn(),
      };
    }
    return {
      data: undefined,
      loading: false,
      error: undefined,
      refetch: jest.fn(),
    };
  },
  useMutation: (doc: { definitions?: Array<{ name?: { value?: string } }> }) => {
    const opName = doc?.definitions?.[0]?.name?.value;
    if (opName === 'ApplyBoardOps') {
      return [(args: unknown) => mockApplyOpsImpl(args)];
    }
    if (opName === 'UpdateBoardPresence') {
      return [(args: unknown) => mockMutatePresenceImpl(args)];
    }
    return [jest.fn(async () => ({ data: {} }))];
  },
  useSubscription: () => undefined,
}));

jest.mock('@logyx/canvas-react', () => ({
  CanvasView: (props: CapturedCanvasProps) => {
    capturedCanvasProps = props;
    return <div data-testid="mock-canvas-view" />;
  },
  ToolboxIsland: () => null,
  useCamera: () => ({ x: 0, y: 0, zoom: 1 }),
  useHistoryControls: () => ({
    canUndo: false,
    canRedo: false,
    undo: jest.fn(),
    redo: jest.fn(),
  }),
  useSelectedIds: () => new Set<string>(),
  useVisibleElements: () => [],
}));

function toRow(
  boardId: string,
  seq: number,
  el: CanvasElement,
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
    createdById: 'user-local',
    createdAt: new Date('2026-10-17T00:00:00.000Z'),
    updatedAt: new Date('2026-10-17T01:00:00.000Z'),
    data: op.data,
  };
}

function makeBoardData(id = 'board-collab-1') {
  return {
    __typename: 'ThoughtsBoard' as const,
    id,
    projectId: 'proj-1',
    userId: 'user-local',
    type: BoardType.Team,
    engineVersion: 2,
    seq: 1,
    isPublic: false,
    shareToken: null,
    strings: {},
    updatedAt: new Date('2026-10-17T00:00:00.000Z'),
    bubbles: [],
    fokeras: [],
  };
}

describe('ThoughtsBoardCanvas collaboration reconciliation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetCollabDebug();
    callOrder.length = 0;
    capturedCanvasProps = null;
    window.localStorage.clear();
    const initialCard = {
      ...createCardElement({ id: 'card-1', x: 100, y: 100, title: 'Initial' }),
      version: 1,
      versionNonce: 100,
    };
    mockInitialRows = [toRow('board-collab-1', 1, initialCard)];
    mockApplyOpsImpl = jest.fn(async () => ({
      data: { applyBoardOps: { seq: 2, accepted: [], rejected: [] } },
    }));
    mockMutatePresenceImpl = jest.fn(async () => ({
      data: { updateBoardPresence: null },
    }));
  });

  afterEach(() => {
    jest.useRealTimers();
    window.localStorage.clear();
  });

  it('reconciles server-merged acceptedElements (version > sentVersion) into SceneStore', async () => {
    const baseCard = {
      ...createCardElement({ id: 'card-1', x: 100, y: 100, title: 'Initial' }),
      version: 1,
      versionNonce: 100,
    };
    const mergedServerCard = {
      ...baseCard,
      x: 240,
      title: 'Server Merged',
      version: 5,
      versionNonce: 42,
    };

    mockApplyOpsImpl = jest.fn(async () => ({
      data: {
        applyBoardOps: {
          seq: 8,
          accepted: [toRow('board-collab-1', 8, mergedServerCard)],
          rejected: [],
        },
      },
    }));

    const { unmount } = render(
      <ThoughtsBoardCanvas
        projectId="proj-1"
        initialData={makeBoardData()}
      />,
    );
    expect(capturedCanvasProps).not.toBeNull();
    const store = capturedCanvasProps!.store;

    act(() => {
      store.upsertElements([
        { ...baseCard, x: 180, version: 2, versionNonce: 200 },
      ]);
      jest.advanceTimersByTime(350);
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockApplyOpsImpl).toHaveBeenCalledTimes(1);
    expect(store.getState().elements.get('card-1')).toMatchObject({
      x: 240,
      title: 'Server Merged',
      version: 5,
      versionNonce: 42,
    });

    const snap = getCollabDebugSnapshot();
    expect(snap.opsTxCount).toBe(1);
    expect(snap.opsResultCount).toBe(1);
    expect(snap.opsMergedCount).toBe(1);
    expect(snap.opsRejectedCount).toBe(0);

    unmount();
  });

  it('evicts superseded older versions from dirtyQueueRef when markElementsSynced sees a newer version', async () => {
    const baseCard = {
      ...createCardElement({ id: 'card-1', x: 100, y: 100, title: 'Initial' }),
      version: 1,
      versionNonce: 100,
    };
    let resolveFirstApply!: (value: unknown) => void;
    mockApplyOpsImpl = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveFirstApply = resolve;
        }),
    );

    const { unmount } = render(
      <ThoughtsBoardCanvas
        projectId="proj-1"
        initialData={makeBoardData()}
      />,
    );
    const store = capturedCanvasProps!.store;

    // Trigger in-flight applyOps with v2
    const v2 = { ...baseCard, x: 150, version: 2, versionNonce: 200 };
    act(() => {
      store.upsertElements([v2]);
      jest.advanceTimersByTime(350);
    });
    expect(mockApplyOpsImpl).toHaveBeenCalledTimes(1);

    // Queue v3 while v2 applyOps is still in flight
    const v3 = { ...baseCard, x: 200, version: 3, versionNonce: 300 };
    act(() => {
      store.upsertElements([v3]);
    });

    // Reconcile v4 via desktop:board-reconcile -> marks v4 synced and evicts queued v3
    const v4 = { ...baseCard, x: 400, version: 4, versionNonce: 400 };
    act(() => {
      window.dispatchEvent(
        new CustomEvent('desktop:board-reconcile', {
          detail: {
            boardId: 'board-collab-1',
            elements: [toRow('board-collab-1', 10, v4)],
          },
        }),
      );
    });

    // Resolve first in-flight applyOps (v2) and advance timers
    await act(async () => {
      resolveFirstApply({
        data: {
          applyBoardOps: {
            seq: 2,
            accepted: [toRow('board-collab-1', 2, v2)],
            rejected: [],
          },
        },
      });
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(1000);
    });

    // Superseded v3 must NOT trigger a second applyOps flush
    expect(mockApplyOpsImpl).toHaveBeenCalledTimes(1);
    expect(store.getState().elements.get('card-1')).toMatchObject({
      x: 400,
      version: 4,
    });

    unmount();
  });

  it('flushes applyOps before clearing liveTransforms([]) on pointerUp', async () => {
    const baseCard = {
      ...createCardElement({ id: 'card-1', x: 100, y: 100, title: 'Drag Me' }),
      version: 1,
      versionNonce: 100,
    };

    mockApplyOpsImpl = jest.fn(async () => {
      callOrder.push('applyOps');
      return {
        data: {
          applyBoardOps: {
            seq: 2,
            accepted: [],
            rejected: [],
          },
        },
      };
    });

    mockMutatePresenceImpl = jest.fn(
      async (args: { variables: { input: { liveTransforms?: unknown[] } } }) => {
        const transforms = args.variables.input.liveTransforms ?? [];
        callOrder.push(
          transforms.length === 0 ? 'presence:clear' : 'presence:live',
        );
        return { data: { updateBoardPresence: null } };
      },
    );

    const { unmount } = render(
      <ThoughtsBoardCanvas
        projectId="proj-1"
        initialData={makeBoardData()}
      />,
    );
    const store = capturedCanvasProps!.store;

    // Start drag and send a live transform so hadPrev is true
    act(() => {
      jest.advanceTimersByTime(50);
      capturedCanvasProps!.onLocalInteractionChange?.(true);
      capturedCanvasProps!.onLiveTransformsChange?.([
        { id: 'card-1', x: 260, y: 180 },
      ]);
      jest.advanceTimersByTime(50);
    });
    callOrder.length = 0;

    // Commit final dragged element and execute pointerUp order
    act(() => {
      store.upsertElements([
        { ...baseCard, x: 260, y: 180, version: 2, versionNonce: 201 },
      ]);
      capturedCanvasProps!.onLocalInteractionChange?.(false);
      capturedCanvasProps!.onLiveTransformsChange?.([]);
    });

    expect(callOrder.indexOf('applyOps')).toBeGreaterThanOrEqual(0);
    expect(callOrder.indexOf('presence:clear')).toBeGreaterThanOrEqual(0);
    expect(callOrder.indexOf('applyOps')).toBeLessThan(
      callOrder.indexOf('presence:clear'),
    );

    unmount();
  });

  it('renders CollabDebugHud only when enabled via localStorage flag', () => {
    const first = render(<CollabDebugHud />);
    expect(screen.queryByTestId('collab-debug-hud')).toBeNull();
    first.unmount();

    window.localStorage.setItem('logyx_collab_debug', '1');
    const second = render(<CollabDebugHud />);
    expect(screen.getByTestId('collab-debug-hud')).toBeTruthy();
    expect(window.__LOGYX_COLLAB_DEBUG__).toBeDefined();
    second.unmount();
  });
});
