/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { toast } from 'sonner';
import type { PluginUiView } from '@logyx/plugin-sdk';

const DESKTOP_LOCAL_DATA_CHANGED_EVENT = 'desktop:local-data-changed';
import { FileSearchDialog } from '../file-search-dialog';
import { TooltipProvider } from '../ui/tooltip';
import { useSession } from '../../lib/auth-client';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
  type ActivePluginUiContribution,
  type DesktopRuntime,
} from '../../lib/desktop-runtime';
import { useActiveDocumentStore } from '../../store/useActiveDocumentStore';
import { PluginSlotActions } from './PluginSlotActions';
import { PluginViewDialog } from './PluginViewDialog';
import {
  WorkspacePluginsProvider,
  useWorkspacePlugins,
} from './WorkspacePluginsProvider';

const mockRouterPush = jest.fn();
const mockSearchParamsGet = jest.fn<string | null, [string]>(() => null);
const mockExecutePluginCommand = jest.fn();
const mockRefetchWebPlugins = jest.fn();
const mockRefetchQueries = jest.fn().mockResolvedValue([]);

jest.mock('@apollo/client/react', () => ({
  useApolloClient: jest.fn(),
  useQuery: jest.fn(),
  useMutation: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush }),
  useSearchParams: () => ({ get: mockSearchParamsGet }),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

jest.mock('@logyx/plugin-daily-standup', () => {
  // jsdom in Jest 29 omits Web TextEncoder/TextDecoder, which plugin-daily-standup invokes at import time.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const util = require('util') as typeof import('util');
  if (typeof globalThis.TextEncoder === 'undefined') {
    Object.assign(globalThis, {
      TextEncoder: util.TextEncoder,
      TextDecoder: util.TextDecoder,
    });
  }
  return jest.requireActual('@logyx/plugin-daily-standup');
});

jest.mock('../../lib/auth-client', () => ({
  useSession: jest.fn(),
}));

jest.mock('../workspace-context', () => ({
  useWorkspace: () => ({
    workspaceId: 'ws_1',
    organizations: [{ id: 'ws_1', name: 'Workspace 1', slug: 'ws-1' }],
  }),
}));

jest.mock('../../lib/desktop-runtime', () => ({
  acquireSharedDesktopRuntime: jest.fn(),
  isTauriRuntime: jest.fn(),
}));

const mockedUseApolloClient = useApolloClient as jest.MockedFunction<
  typeof useApolloClient
>;
const mockedUseQuery = useQuery as jest.MockedFunction<typeof useQuery>;
const mockedUseMutation = useMutation as jest.MockedFunction<typeof useMutation>;
const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedIsTauriRuntime = isTauriRuntime as jest.MockedFunction<
  typeof isTauriRuntime
>;
const mockedAcquireRuntime = acquireSharedDesktopRuntime as jest.MockedFunction<
  typeof acquireSharedDesktopRuntime
>;

const STANDUP_CONTRIBUTION: ActivePluginUiContribution = {
  pluginId: 'community.daily-standup',
  pluginName: 'Daily Standup Generator',
  trustStatus: 'verified',
  contribution: {
    id: 'standup-kanban-header',
    slot: 'kanban-header',
    label: 'Daily Standup',
    tooltip: 'Preview a daily standup digest for this project',
    icon: 'clipboard-list',
    actionKind: 'query',
    actionName: 'standup.preview',
    requiresProject: true,
  },
};

const PALETTE_CONTRIBUTION: ActivePluginUiContribution = {
  pluginId: 'community.daily-standup',
  pluginName: 'Daily Standup Generator',
  trustStatus: 'unverified',
  contribution: {
    id: 'standup-command-palette',
    slot: 'command-palette',
    label: 'Daily Standup Digest',
    tooltip: 'Generate a standup preview from Kanban tickets',
    icon: 'clipboard-list',
    actionKind: 'query',
    actionName: 'standup.preview',
    requiresProject: true,
  },
};

const DOC_STATS_CONTRIBUTION: ActivePluginUiContribution = {
  pluginId: 'community.doc-stats',
  pluginName: 'Workspace Doc Stats',
  trustStatus: 'verified',
  contribution: {
    id: 'doc-stats-workspace-header',
    slot: 'workspace-header',
    label: 'Doc Stats',
    tooltip: 'View workspace document stats',
    icon: 'bar-chart-3',
    actionKind: 'query',
    actionName: 'docStats.summary',
  },
};

interface MockRuntimeHarness {
  readonly runtime: DesktopRuntime;
  readonly setContributions: (next: ActivePluginUiContribution[]) => void;
  readonly emit: (topic: string, payload: unknown) => void;
  readonly unsubscribe: jest.Mock;
  readonly getActiveUiContributions: jest.Mock;
  readonly executeQuery: jest.Mock;
  readonly executeCommand: jest.Mock;
}

function createMockRuntimeHarness(
  initialContributions: ActivePluginUiContribution[] = [],
  unsafeNotices: Array<{
    pluginId: string;
    pluginName: string;
    version: string;
    advisoryId: string;
    reason: string;
    removedAt: string;
  }> = [],
): MockRuntimeHarness {
  let contributions = initialContributions;
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  const unsubscribe = jest.fn();
  const getActiveUiContributions = jest.fn(() => contributions);
  const executeQuery = jest.fn();
  const executeCommand = jest.fn();

  const runtime = {
    workspaceId: 'ws_1',
    actor: { userId: 'u_1', activeOrganizationId: 'ws_1' },
    kernel: {
      executeQuery,
      executeCommand,
    },
    events: {
      publish: jest.fn().mockResolvedValue(undefined),
      subscribe: jest.fn((topic: string, handler: (payload: unknown) => void) => {
        const set = listeners.get(topic) ?? new Set();
        set.add(handler);
        listeners.set(topic, set);
        return () => {
          unsubscribe();
          set.delete(handler);
        };
      }),
    },
    vaultBridge: {
      scheduleWorkspaceMirror: jest.fn(),
    },
    pluginManager: {
      getActiveUiContributions,
      listRemovedUnsafeNotices: jest.fn().mockResolvedValue(unsafeNotices),
    },
  } as unknown as DesktopRuntime;

  return {
    runtime,
    setContributions: (next) => {
      contributions = next;
    },
    emit: (topic, payload) => {
      const set = listeners.get(topic);
      if (!set) return;
      for (const listener of set) {
        listener(payload);
      }
    },
    unsubscribe,
    getActiveUiContributions,
    executeQuery,
    executeCommand,
  };
}

function ContextProbe(): React.ReactElement {
  const ctx = useWorkspacePlugins();
  return (
    <div>
      <span data-testid="probe-count">
        {ctx.getSlotContributions('kanban-header').length}
      </span>
      <span data-testid="probe-view">
        {ctx.activeViewState ? 'open' : 'closed'}
      </span>
      <button
        type="button"
        onClick={() => {
          void ctx.runContribution(STANDUP_CONTRIBUTION, { projectId: 'proj_1' });
          void ctx.runFollowUpAction('community.daily-standup', {
            id: 'f1',
            label: 'Run',
            actionKind: 'command',
            actionName: 'standup.generate',
          });
          ctx.closeActiveView();
          void ctx.refresh();
        }}
      >
        exercise-noop
      </button>
    </div>
  );
}

describe('Workspace Plugins UI', () => {
  beforeAll(() => {
    class ResizeObserverMock {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    global.ResizeObserver = ResizeObserverMock;
    Element.prototype.scrollIntoView = jest.fn();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    window.history.replaceState({}, '', '/workspace?projectId=proj_1');
    useActiveDocumentStore.setState({ activeDocumentId: 'doc_active' });
    mockSearchParamsGet.mockReturnValue('proj_1');
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedUseSession.mockReturnValue({
      data: { user: { id: 'u_1', name: 'Dev', email: 'dev@logyx.dev' } },
      isPending: false,
    } as ReturnType<typeof useSession>);
    mockedUseQuery.mockReturnValue({
      data: undefined,
      loading: false,
      refetch: mockRefetchWebPlugins,
    } as unknown as ReturnType<typeof useQuery>);
    mockedUseApolloClient.mockReturnValue({
      refetchQueries: mockRefetchQueries,
    } as unknown as ReturnType<typeof useApolloClient>);
    mockedUseMutation.mockReturnValue([
      mockExecutePluginCommand,
      { loading: false },
    ] as unknown as ReturnType<typeof useMutation>);
  });

  it('returns a safe no-op fallback when useWorkspacePlugins is called outside provider', async () => {
    render(
      <TooltipProvider>
        <ContextProbe />
        <PluginSlotActions slot="kanban-header" projectId="proj_1" />
      </TooltipProvider>,
    );

    expect(screen.getByTestId('probe-count')).toHaveTextContent('0');
    expect(screen.getByTestId('probe-view')).toHaveTextContent('closed');
    fireEvent.click(screen.getByRole('button', { name: 'exercise-noop' }));
    expect(screen.queryByRole('group', { name: 'Plugin actions' })).toBeNull();
  });

  it('returns null for empty slots and renders slot actions when populated', async () => {
    const harness = createMockRuntimeHarness([STANDUP_CONTRIBUTION]);
    mockedAcquireRuntime.mockResolvedValue(harness.runtime);

    render(
      <TooltipProvider>
        <WorkspacePluginsProvider>
          <PluginSlotActions slot="document-toolbar" projectId="proj_1" />
          <PluginSlotActions slot="kanban-header" projectId="proj_1" />
        </WorkspacePluginsProvider>
      </TooltipProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Daily Standup' }),
      ).toBeInTheDocument();
    });

    const groups = screen.getAllByRole('group', { name: 'Plugin actions' });
    expect(groups).toHaveLength(1);
  });

  it('refreshes slots live on desktop:local-data-changed plugin events and warns once per unsafe notice', async () => {
    const harness = createMockRuntimeHarness([], [
      {
        pluginId: 'community.revoked-demo',
        pluginName: 'Revoked Demo',
        version: '1.0.0',
        advisoryId: 'LYX-ADV-2026-001',
        reason: 'Critical vulnerability.',
        removedAt: '2026-12-25T00:00:00Z',
      },
    ]);
    mockedAcquireRuntime.mockResolvedValue(harness.runtime);

    const { unmount } = render(
      <TooltipProvider>
        <WorkspacePluginsProvider>
          <PluginSlotActions slot="workspace-header" compact />
        </WorkspacePluginsProvider>
      </TooltipProvider>,
    );

    await waitFor(() => {
      expect(harness.getActiveUiContributions).toHaveBeenCalledTimes(1);
      expect(toast.warning).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('button', { name: 'Doc Stats' })).toBeNull();

    act(() => {
      harness.setContributions([DOC_STATS_CONTRIBUTION]);
      harness.emit(DESKTOP_LOCAL_DATA_CHANGED_EVENT, {
        source: 'sync',
        workspaceId: 'ws_1',
      });
    });
    expect(screen.queryByRole('button', { name: 'Doc Stats' })).toBeNull();

    act(() => {
      harness.emit(DESKTOP_LOCAL_DATA_CHANGED_EVENT, {
        source: 'plugin',
        workspaceId: 'ws_1',
        operation: 'plugins.install',
      });
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Doc Stats' }),
      ).toBeInTheDocument();
    });

    unmount();
    expect(harness.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('renders PluginViewDialog metrics, copies markdown, runs follow-up action, and opens document', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const previewView: PluginUiView = {
      kind: 'logyx.ui.view.v1',
      title: 'Daily Standup Preview',
      subtitle: 'Compiled from Kanban tickets',
      metrics: [
        { label: 'Completed', value: 4, tone: 'success' },
        { label: 'In Progress', value: 2, tone: 'warning' },
      ],
      items: [
        {
          id: 'item_1',
          title: 'Sprint Spec',
          subtitle: 'Updated today',
          badge: 'Doc',
          documentId: 'doc_spec',
        },
      ],
      markdown: '## Done\n- Shipped plugin UI\n- Added tests',
      actions: [
        {
          id: 'save-doc',
          label: 'Save as Document',
          actionKind: 'command',
          actionName: 'standup.generate',
          input: { createDocument: true },
          variant: 'solid',
        },
      ],
    };

    const generatedView: PluginUiView = {
      kind: 'logyx.ui.view.v1',
      title: 'Standup Saved',
      subtitle: 'Document created in project',
      metrics: [{ label: 'Status', value: 'Saved', tone: 'success' }],
      openDocumentId: 'doc_99',
    };

    const harness = createMockRuntimeHarness([STANDUP_CONTRIBUTION]);
    harness.executeQuery.mockResolvedValue({ uiView: previewView });
    harness.executeCommand.mockResolvedValue({ uiView: generatedView });
    mockedAcquireRuntime.mockResolvedValue(harness.runtime);

    render(
      <TooltipProvider>
        <WorkspacePluginsProvider>
          <PluginSlotActions slot="kanban-header" projectId="proj_1" />
          <PluginViewDialog />
        </WorkspacePluginsProvider>
      </TooltipProvider>,
    );

    const trigger = await screen.findByRole('button', {
      name: 'Daily Standup',
    });
    fireEvent.click(trigger);

    await waitFor(() => {
      expect(screen.getByText('Daily Standup Preview')).toBeInTheDocument();
    });
    expect(mockRefetchQueries).not.toHaveBeenCalled();
    expect(harness.runtime.events.publish).not.toHaveBeenCalled();
    expect(
      harness.runtime.vaultBridge.scheduleWorkspaceMirror,
    ).not.toHaveBeenCalled();
    expect(screen.getByText('Verified Safe')).toBeInTheDocument();
    expect(screen.getByTestId('plugin-preview-scroll-area')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Done' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Shipped plugin UI')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(previewView.markdown);
      expect(toast.success).toHaveBeenCalledWith('Copied markdown to clipboard');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save as Document' }));
    await waitFor(() => {
      expect(harness.executeCommand).toHaveBeenCalledWith(
        'standup.generate',
        {
          workspaceId: 'ws_1',
          projectId: 'proj_1',
          createDocument: true,
        },
        harness.runtime.actor,
      );
      expect(screen.getByText('Standup Saved')).toBeInTheDocument();
    });
    expect(mockRefetchQueries).toHaveBeenCalledWith({ include: 'active' });
    expect(harness.runtime.events.publish).toHaveBeenCalledWith(
      DESKTOP_LOCAL_DATA_CHANGED_EVENT,
      {
        source: 'plugin',
        workspaceId: 'ws_1',
        operation: 'standup.generate',
      },
    );
    expect(
      harness.runtime.vaultBridge.scheduleWorkspaceMirror,
    ).toHaveBeenCalledWith('ws_1');

    fireEvent.click(screen.getByRole('button', { name: 'Open Document' }));
    expect(mockRouterPush).toHaveBeenCalledWith(
      '/workspace?projectId=proj_1&documentId=doc_99',
    );
    expect(screen.queryByText('Standup Saved')).toBeNull();
  });

  it('renders raw JSON fallback when plugin result has no uiView', async () => {
    const harness = createMockRuntimeHarness([DOC_STATS_CONTRIBUTION]);
    harness.executeQuery.mockResolvedValue({ totalDocs: 7 });
    mockedAcquireRuntime.mockResolvedValue(harness.runtime);

    render(
      <TooltipProvider>
        <WorkspacePluginsProvider>
          <PluginSlotActions slot="workspace-header" compact />
          <PluginViewDialog />
        </WorkspacePluginsProvider>
      </TooltipProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Doc Stats' }));

    await waitFor(() => {
      expect(screen.getByText(/"totalDocs": 7/)).toBeInTheDocument();
    });
  });

  it('renders Plugin Actions in FileSearchDialog and runs the selected contribution', async () => {
    const harness = createMockRuntimeHarness([PALETTE_CONTRIBUTION]);
    harness.executeQuery.mockResolvedValue({
      uiView: {
        kind: 'logyx.ui.view.v1',
        title: 'Palette Standup',
      },
    });
    mockedAcquireRuntime.mockResolvedValue(harness.runtime);
    const onOpenChange = jest.fn();

    render(
      <TooltipProvider>
        <WorkspacePluginsProvider>
          <FileSearchDialog
            open
            onOpenChange={onOpenChange}
            treeData={[]}
            onSelectDocument={jest.fn()}
          />
        </WorkspacePluginsProvider>
      </TooltipProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Plugin Actions')).toBeInTheDocument();
      expect(screen.getByText('Daily Standup Digest')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Daily Standup Digest'));

    await waitFor(() => {
      expect(harness.executeQuery).toHaveBeenCalledWith(
        'standup.preview',
        {
          workspaceId: 'ws_1',
          projectId: 'proj_1',
          documentId: 'doc_active',
        },
        harness.runtime.actor,
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('loads curated catalog UI contributions on Web and surfaces query limitation gracefully', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    mockedUseQuery.mockReturnValue({
      data: {
        installedPlugins: [
          {
            id: 'community.daily-standup',
            name: 'Daily Standup Generator',
            enabled: true,
          },
          {
            id: 'community.sprint-changelog',
            name: 'Sprint Changelog Builder',
            enabled: true,
          },
        ],
      },
      loading: false,
      refetch: mockRefetchWebPlugins,
    } as unknown as ReturnType<typeof useQuery>);

    render(
      <TooltipProvider>
        <WorkspacePluginsProvider>
          <PluginSlotActions slot="kanban-header" projectId="proj_1" />
          <PluginViewDialog />
        </WorkspacePluginsProvider>
      </TooltipProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Daily Standup' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Release Notes' }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Release Notes' }));

    await waitFor(() => {
      expect(screen.getByText('Unverified')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'not supported over the Web GraphQL mutation',
      );
      expect(toast.error).toHaveBeenCalled();
    });
  });
});
