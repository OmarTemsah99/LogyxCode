import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CollabDebugHud,
  exportCollabTraceJson,
  getCollabDebugSnapshot,
  recordDragFrame,
  recordLiveTransformRx,
  recordLiveTransformTx,
  resetCollabDebug,
  setCollabDebugEnabled,
  startCollabRecording,
  stopCollabRecording,
  type CollabTraceExport,
} from './collabDiagnostics';

jest.mock('@apollo/client', () => ({
  ApolloLink: class {},
  HttpLink: class {},
  split: () => ({}),
}));

jest.mock('@apollo/client-integration-nextjs', () => ({
  ApolloClient: class {},
  ApolloNextAppProvider: ({ children }: { children: React.ReactNode }) => children,
  InMemoryCache: class {},
  SSRMultipartLink: class {},
}));

jest.mock('@apollo/client/react', () => ({
  useApolloClient: () => ({ refetchQueries: jest.fn() }),
  useSubscription: () => undefined,
}));

jest.mock('@apollo/client/link/subscriptions', () => ({
  GraphQLWsLink: class {},
}));

jest.mock('@apollo/client/utilities', () => ({
  getMainDefinition: () => ({}),
}));

jest.mock('graphql-ws', () => ({
  createClient: jest.fn(),
}));

jest.mock('@logyx/desktop-runtime', () => ({
  DESKTOP_LOCAL_DATA_CHANGED_EVENT: 'desktop:local-data-changed',
  createLocalApolloLink: jest.fn(),
}));

jest.mock('../../../hooks/use-workspace-mode', () => ({
  useWorkspaceMode: () => ({
    isDesktop: false,
    isRemoteLinked: false,
    cloudWorkspaceId: null,
  }),
}));

jest.mock('../../../lib/auth-client', () => ({
  authClient: {},
}));

jest.mock('../../../lib/desktop-runtime', () => ({
  acquireSharedDesktopRuntime: jest.fn(),
  isTauriRuntime: () => false,
}));

jest.mock('../../../lib/desktop-collab-link', () => ({
  createDesktopHybridLink: jest.fn(),
  hasActiveBoardWsSubscriptions: () => false,
  reconnectDesktopCollabClient: jest.fn(),
}));

jest.mock('../../../lib/env', () => ({
  getApiUrl: () => 'http://localhost:8000',
}));

import { resolveDesktopLiveRefetchQueries } from '@/lib/apollo-wrapper';

describe('CollabDebugHud & Flight Recorder', () => {
  beforeEach(() => {
    resetCollabDebug();
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
    jest.restoreAllMocks();
  });

  it('toggles CollabDebugHud live via setCollabDebugEnabled and Cmd/Ctrl+Shift+Alt+D without remount', () => {
    render(
      <CollabDebugHud
        traceContext={{ boardId: 'board-1', isDesktop: true, elementCount: 42, arrowCount: 9 }}
      />,
    );
    expect(screen.queryByTestId('collab-debug-hud')).toBeNull();

    act(() => {
      setCollabDebugEnabled(true);
    });
    expect(screen.getByTestId('collab-debug-hud')).toBeTruthy();

    fireEvent.keyDown(window, {
      key: 'd',
      ctrlKey: true,
      shiftKey: true,
      altKey: true,
    });
    expect(screen.queryByTestId('collab-debug-hud')).toBeNull();

    fireEvent.keyDown(window, {
      key: 'D',
      metaKey: true,
      shiftKey: true,
      altKey: true,
    });
    expect(screen.getByTestId('collab-debug-hud')).toBeTruthy();
  });

  it('records trace events capped at 500, computes percentiles, exports schemaVersion 1 JSON, and copies via clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    setCollabDebugEnabled(true);
    startCollabRecording();
    for (let i = 0; i < 1100; i += 1) {
      recordDragFrame(i % 2 === 0 ? 5.2 : 1.8, 3);
    }
    recordLiveTransformTx(1, false);
    recordLiveTransformRx(32, false);
    recordLiveTransformRx(48, false);
    recordLiveTransformRx(null, true);
    stopCollabRecording();

    const snap = getCollabDebugSnapshot();
    expect(snap.isRecording).toBe(false);
    expect(snap.recordedEventCount).toBe(500);
    expect(snap.dragFrameP95Ms).toBe(5.2);
    expect(snap.liveTransformRxIntervalP50Ms).toBe(32);
    expect(snap.liveTransformRxIntervalP95Ms).toBe(48);

    const json = exportCollabTraceJson({
      boardId: 'board-trace',
      isDesktop: true,
      elementCount: 50,
      arrowCount: 15,
    });
    const parsed = JSON.parse(json) as CollabTraceExport;
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.environment).toMatchObject({
      isDesktop: true,
      boardId: 'board-trace',
      elementCount: 50,
      arrowCount: 15,
    });
    expect(parsed.summary.dragFrameCount).toBe(1100);
    expect(parsed.events).toHaveLength(500);

    render(
      <CollabDebugHud
        traceContext={{
          boardId: 'board-trace',
          isDesktop: true,
          elementCount: 50,
          arrowCount: 15,
        }}
      />,
    );
    fireEvent.click(screen.getByTestId('collab-debug-copy'));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copiedPayload = JSON.parse(writeText.mock.calls[0]![0] as string) as CollabTraceExport;
    expect(copiedPayload.schemaVersion).toBe(1);
    expect(copiedPayload.environment.boardId).toBe('board-trace');
  });

  it('skips redundant ThoughtsBoard/BoardElements refetches for sync boardElement events only when board WS is active', () => {
    expect(
      resolveDesktopLiveRefetchQueries(
        [{ source: 'sync', entityTypes: ['boardElement'] }],
        true,
      ),
    ).toEqual({
      refetchAll: false,
      queryNames: [],
      skippedBoardWs: true,
    });

    expect(
      resolveDesktopLiveRefetchQueries(
        [{ source: 'mcp', entityTypes: ['boardElement'] }],
        true,
      ),
    ).toEqual({
      refetchAll: false,
      queryNames: ['ThoughtsBoard', 'BoardElements'],
      skippedBoardWs: false,
    });

    expect(
      resolveDesktopLiveRefetchQueries(
        [{ source: 'sync', entityTypes: ['boardElement'] }],
        false,
      ),
    ).toEqual({
      refetchAll: false,
      queryNames: ['ThoughtsBoard', 'BoardElements'],
      skippedBoardWs: false,
    });
  });
});
