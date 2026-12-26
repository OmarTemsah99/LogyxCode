/**
 * @jest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useQuery } from '@apollo/client/react';
import { toast } from 'sonner';
import { authClient, refreshLocalSession } from '../../lib/auth-client';
import { SettingsModal } from './SettingsModal';
import { TooltipProvider } from '../ui/tooltip';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
  type DesktopRuntime,
  type DesktopSyncState,
} from '../../lib/desktop-runtime';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useUIStore } from '../../store/useUIStore';

const mockResetStore = jest.fn().mockResolvedValue(undefined);
const mockRouterReplace = jest.fn();
const mockRefreshOrganizations = jest.fn().mockResolvedValue(undefined);

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(() => [jest.fn(), { loading: false }]),
  useApolloClient: () => ({ resetStore: mockResetStore }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockRouterReplace }),
}));

jest.mock('next-themes', () => ({
  useTheme: () => ({ theme: 'dark', setTheme: jest.fn() }),
}));

jest.mock('../../lib/auth-client', () => ({
  authClient: {
    updateUser: jest.fn().mockResolvedValue({ data: { status: true }, error: null }),
    changeEmail: jest.fn().mockResolvedValue({ data: { status: true }, error: null }),
    organization: {
      update: jest.fn().mockResolvedValue({ data: null, error: null }),
    },
  },
  signOut: jest.fn().mockResolvedValue(undefined),
  refreshLocalSession: jest.fn().mockResolvedValue(undefined),
  useSession: () => ({
    data: {
      user: {
        id: 'u_1',
        name: 'Test Developer',
        email: 'dev@logyxcode.desktop',
        emailVerified: true,
        image: null,
      },
    },
    isPending: false,
  }),
}));

jest.mock('../workspace-context', () => ({
  useWorkspace: () => ({
    workspaceId: 'local_ws',
    organizations: [{ id: 'local_ws', name: 'Local Workspace', slug: 'local' }],
    refreshOrganizations: mockRefreshOrganizations,
  }),
}));

jest.mock('../mascot/AvatarPickerDialog', () => ({
  AvatarPickerDialog: () => null,
}));

jest.mock('../../lib/desktop-runtime', () => ({
  CLOUD_GRAPHQL_ENDPOINT: 'https://api.logyxcode.dev/graphql',
  DEFAULT_LOCAL_MCP_PORT: 47321,
  DEFAULT_LOCAL_MCP_TOKEN_ACCOUNT: 'local-mcp-bearer-token',
  DEFAULT_SYNC_TOKEN_ACCOUNT: 'cloud-sync-bearer-token',
  LOCAL_GRAPHQL_ENDPOINT: 'http://localhost:8000/graphql',
  acquireSharedDesktopRuntime: jest.fn(),
  checkDesktopAppUpdate: jest.fn(async () => null),
  getDesktopAppVersion: jest.fn(async () => '0.1.0'),
  installDesktopAppUpdate: jest.fn(async () => false),
  isTauriRuntime: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const mockedUseQuery = useQuery as jest.MockedFunction<typeof useQuery>;
const mockedIsTauriRuntime = isTauriRuntime as jest.MockedFunction<
  typeof isTauriRuntime
>;
const mockedAcquireRuntime = acquireSharedDesktopRuntime as jest.MockedFunction<
  typeof acquireSharedDesktopRuntime
>;

function createDesktopRuntimeMock(overrides: Partial<DesktopRuntime> = {}): DesktopRuntime {
  let currentDataDir = '/Users/dev/Library/Application Support/LogyxCode';
  let currentMirrorEnabled = false;
  let currentMcpEnabled = false;
  let currentMcpPort = 47321;
  let currentLocalMcpToken = 'lyx_local_initial_test_token_123456';
  let currentSyncConfig = {
    serverUrl: 'http://localhost:8000/graphql',
    cloudWorkspaceId: null as string | null,
    cloudWorkspaceName: null as string | null,
    cloudWorkspaceLogo: null as string | null,
    autoSyncEnabled: false,
    accountUserId: null as string | null,
    accountEmail: null as string | null,
    accountName: null as string | null,
    accountImage: null as string | null,
  };
  let savedToken: string | null = null;

  const syncState: DesktopSyncState = {
    status: 'idle',
    online: true,
    running: false,
    consecutiveFailures: 0,
    nextRetryAt: null,
    lastSyncedAt: null,
    lastError: null,
    lastResult: null,
  };

  return {
    workspaceId: 'local_ws',
    storageConfig: jest.fn(async () => ({
      dataDir: currentDataDir,
      defaultDataDir: '/Users/dev/Library/Application Support/LogyxCode',
      isCustomDataDir:
        currentDataDir !== '/Users/dev/Library/Application Support/LogyxCode',
      dbPath: `${currentDataDir}/.logyx/logyxcode.sqlite`,
      blobsDir: `${currentDataDir}/.logyx/blobs`,
      vaultDir: currentMirrorEnabled ? currentDataDir : null,
      workspaceMirrorEnabled: currentMirrorEnabled,
      mcpEnabled: currentMcpEnabled,
      mcpPort: currentMcpPort,
    })),
    sqliteInfo: jest.fn(async () => ({
      dbPath: `${currentDataDir}/.logyx/logyxcode.sqlite`,
      journalMode: 'wal',
      foreignKeys: true,
    })),
    pickDirectory: jest.fn(async () => '/Volumes/External/LogyxData'),
    setDataDir: jest.fn(async (nextDir: string | null) => {
      currentDataDir =
        nextDir ?? '/Users/dev/Library/Application Support/LogyxCode';
      return {
        dataDir: currentDataDir,
        defaultDataDir: '/Users/dev/Library/Application Support/LogyxCode',
        isCustomDataDir: nextDir !== null,
        dbPath: `${currentDataDir}/.logyx/logyxcode.sqlite`,
        blobsDir: `${currentDataDir}/.logyx/blobs`,
        migratedFiles: 6,
        openedExisting: false,
      };
    }),
    setWorkspaceMirrorEnabled: jest.fn(async (enabled: boolean) => {
      currentMirrorEnabled = enabled;
      return {
        status: {
          vaultDir: enabled ? currentDataDir : null,
          watching: enabled,
        },
        summary: enabled
          ? {
              notesMirrored: 4,
              assetsMirrored: 2,
              removedNotes: 0,
              removedAssets: 0,
            }
          : null,
      };
    }),
    syncWorkspaceMirrorNow: jest.fn(async () => ({
      notesMirrored: 4,
      assetsMirrored: 2,
      removedNotes: 0,
      removedAssets: 0,
    })),
    getMcpStatus: jest.fn(async () => ({
      enabled: currentMcpEnabled,
      running: currentMcpEnabled,
      port: currentMcpPort,
      endpoint: `http://127.0.0.1:${currentMcpPort}/mcp`,
      bridgeReady: true,
      lastError: null,
    })),
    configureMcp: jest.fn(async (input) => {
      currentMcpEnabled = input.enabled;
      if (input.port !== undefined) {
        currentMcpPort = input.port;
      }
      return {
        enabled: currentMcpEnabled,
        running: currentMcpEnabled,
        port: currentMcpPort,
        endpoint: `http://127.0.0.1:${currentMcpPort}/mcp`,
        bridgeReady: true,
        lastError: null,
      };
    }),
    getLocalMcpToken: jest.fn(async () => currentLocalMcpToken),
    regenerateLocalMcpToken: jest.fn(async () => {
      currentLocalMcpToken = 'lyx_local_regenerated_test_token_654321';
      return currentLocalMcpToken;
    }),
    getSyncConfig: jest.fn(async () => currentSyncConfig),
    saveSyncConfig: jest.fn(async (patch) => {
      currentSyncConfig = { ...currentSyncConfig, ...patch };
      return currentSyncConfig;
    }),
    getRemoteCloudPlanStatus: jest.fn(async () => null),
    signInAndLoadCloudWorkspaces: jest.fn(async (input) => {
      savedToken = 'keychain_tok_123';
      currentSyncConfig = {
        ...currentSyncConfig,
        serverUrl: `${input.serverUrl}/graphql`,
        accountEmail: input.email,
        accountName: 'Cloud User',
      };
      return {
        user: {
          id: 'cloud_u_1',
          name: 'Cloud User',
          email: input.email,
          image: null,
        },
        serverOrigin: input.serverUrl,
        graphqlEndpoint: `${input.serverUrl}/graphql`,
        workspaces: [
          { id: 'org_alpha', name: 'Alpha Team', slug: 'alpha', logo: null },
          { id: 'org_beta', name: 'Beta Labs', slug: 'beta', logo: null },
        ],
      };
    }),
    connectWithApiKeyAndLoadWorkspaces: jest.fn(async (input) => {
      savedToken = input.apiKey;
      currentSyncConfig = {
        ...currentSyncConfig,
        serverUrl: `${input.serverUrl}/graphql`,
        accountEmail: 'gh@logyxcode.dev',
        accountName: 'GitHub User',
      };
      return {
        user: {
          id: 'cloud_gh_1',
          name: 'GitHub User',
          email: 'gh@logyxcode.dev',
          image: null,
        },
        serverOrigin: input.serverUrl,
        graphqlEndpoint: `${input.serverUrl}/graphql`,
        workspaces: [
          { id: 'org_alpha', name: 'Alpha Team', slug: 'alpha', logo: null },
          { id: 'org_beta', name: 'Beta Labs', slug: 'beta', logo: null },
        ],
      };
    }),
    loadCloudWorkspaces: jest.fn(async () => [
      { id: 'org_alpha', name: 'Alpha Team', slug: 'alpha', logo: null },
      { id: 'org_beta', name: 'Beta Labs', slug: 'beta', logo: null },
    ]),
    linkCloudWorkspace: jest.fn(async (cloudWorkspaceId: string) => {
      currentSyncConfig = {
        ...currentSyncConfig,
        cloudWorkspaceId,
        autoSyncEnabled: true,
      };
      return {
        claim: { cloudWorkspaceId, cursorSeq: 12 },
        importedCount: 4,
        sync: { pushedCount: 3, pulledCount: 1, failedCount: 0, appliedCount: 1 },
      };
    }),
    disconnectCloudSync: jest.fn(async () => {
      savedToken = null;
      currentSyncConfig = {
        ...currentSyncConfig,
        cloudWorkspaceId: null,
        autoSyncEnabled: false,
        accountEmail: null,
        accountName: null,
      };
    }),
    persistence: {
      outbox: {
        countPending: jest.fn(async () => 0),
        countFailed: jest.fn(async () => 0),
        requeueFailed: jest.fn(async () => 0),
      },
    },
    keychain: {
      get: jest.fn(async () => savedToken),
      set: jest.fn(async (_k: string, v: string) => {
        savedToken = v;
      }),
      delete: jest.fn(async () => {
        savedToken = null;
      }),
    },
    syncController: {
      subscribe: (listener: (state: DesktopSyncState) => void) => {
        listener(syncState);
        return () => undefined;
      },
      syncNow: jest
        .fn()
        .mockResolvedValue({ pushedCount: 1, pulledCount: 0, failedCount: 0 }),
      backfillRemoteUploads: jest.fn(async () => ({
        supported: true,
        importedCount: 0,
        rewrittenDocs: 0,
        failedDownloads: 0,
      })),
    },
    vaultBridge: {
      status: jest.fn(async () => ({ vaultDir: null, watching: false })),
      configure: jest.fn(async (dir: string | null) => ({
        vaultDir: dir,
        watching: Boolean(dir),
      })),
      scanNotes: jest.fn(async () => []),
      exportAllDocuments: jest.fn(async () => 0),
    },
    transport: {
      listen: jest.fn(async () => () => undefined),
    },
    ...overrides,
  } as unknown as DesktopRuntime;
}

describe('SettingsModal', () => {
  jest.setTimeout(15000);

  const originalResizeObserver = globalThis.ResizeObserver;
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  const originalHasPointerCapture = Element.prototype.hasPointerCapture;

  beforeAll(() => {
    class ResizeObserverMock {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver =
      ResizeObserverMock as unknown as typeof ResizeObserver;
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.hasPointerCapture = jest.fn(() => false);
  });

  afterAll(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    Element.prototype.scrollIntoView = originalScrollIntoView;
    Element.prototype.hasPointerCapture = originalHasPointerCapture;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useUIStore.setState({
      isSearchOpen: false,
      isShortcutsOpen: false,
      isSettingsOpen: false,
      settingsSection: 'account',
    });
    mockedUseQuery.mockReturnValue({
      data: {
        workspacePlanStatus: {
          workspaceId: 'local_ws',
          tier: 'LOCAL_UNLIMITED',
          isTrialActive: false,
          trialDaysRemaining: 0,
          trialEndsAt: null,
          isFounderUnlimited: false,
          maxProjects: 1_000_000,
          maxDocuments: 1_000_000,
          maxCanvasElements: 1_000_000,
          mcpWriteEnabled: true,
        },
      },
      loading: false,
      error: undefined,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useQuery>);
  });

  it('hides Desktop-only Cloud Sync on Web and filters navigation via search', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(await screen.findByTestId('settings-nav-storage')).toBeTruthy();
    expect(screen.queryByTestId('settings-nav-sync')).toBeNull();

    const searchInput = screen.getByLabelText('Search settings');
    fireEvent.change(searchInput, { target: { value: 'lyx_live' } });

    expect(screen.getByTestId('settings-nav-api-keys')).toBeTruthy();
    expect(screen.queryByTestId('settings-nav-appearance')).toBeNull();

    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByText(/No settings match/i)).toBeTruthy();
  });

  it('toggles open and closed with Cmd+, keyboard shortcut', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(useUIStore.getState().isSettingsOpen).toBe(false);
    fireEvent.keyDown(window, { key: ',', metaKey: true });
    expect(useUIStore.getState().isSettingsOpen).toBe(true);

    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    expect(useUIStore.getState().isSettingsOpen).toBe(false);
  });

  it('renders LOCAL_UNLIMITED plan tab without trial countdown or upgrade pressure', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    useUIStore.getState().openSettings('plan');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(
      await screen.findByText('Local Unlimited — Free Forever'),
    ).toBeTruthy();
    expect(screen.getByText('LOCAL_UNLIMITED')).toBeTruthy();
    expect(screen.queryByText(/Trial/i)).toBeNull();
    expect(screen.queryByText(/Upgrade/i)).toBeNull();
  });

  it('displays linked Cloud Founder Unlimited plan beneath Local Unlimited on Desktop without trial text', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(
      createDesktopRuntimeMock({
        getRemoteCloudPlanStatus: jest.fn(async () => ({
          workspaceId: 'org_cloud_founder',
          tier: 'PRO',
          isFounderUnlimited: true,
          isTrialActive: false,
          trialDaysRemaining: 0,
          trialEndsAt: null,
          maxProjects: 1_000_000,
          maxDocuments: 1_000_000,
          maxCanvasElements: 1_000_000,
          mcpWriteEnabled: true,
        })),
      }),
    );
    useUIStore.getState().openSettings('plan');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(
      await screen.findByText('Local Unlimited — Free Forever'),
    ).toBeTruthy();
    expect(await screen.findByText('Founder Unlimited')).toBeTruthy();
    expect(screen.getByText('PRO')).toBeTruthy();
    expect(screen.queryByText(/Trial/i)).toBeNull();
    expect(screen.queryByText('View Pro & Team Plans')).toBeNull();
  });

  it('runs native folder picker and migrates files in Desktop Storage tab', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    const mockRuntime = createDesktopRuntimeMock();
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('storage');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(
      await screen.findByText('Local Unlimited · Free Forever'),
    ).toBeTruthy();
    const chooseBtn = screen.getByRole('button', { name: 'Choose Folder…' });
    await waitFor(() => expect(chooseBtn.hasAttribute('disabled')).toBe(false));

    fireEvent.click(chooseBtn);

    await waitFor(() => {
      expect(mockRuntime.pickDirectory).toHaveBeenCalledWith(
        'Choose LogyxCode Data Folder',
        '/Users/dev/Library/Application Support/LogyxCode',
      );
      expect(mockRuntime.setDataDir).toHaveBeenCalledWith(
        '/Volumes/External/LogyxData',
        true,
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('storage-data-dir').textContent).toBe(
        '/Volumes/External/LogyxData',
      );
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Migrated 6 file(s) to /Volumes/External/LogyxData',
    );
  });

  it('toggles readable workspace folder mirror and displays mirrored note/asset counts', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    const mockRuntime = createDesktopRuntimeMock();
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('storage');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const toggle = await screen.findByRole('switch', {
      name: 'Toggle readable workspace folder mirror',
    });
    await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false));
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(mockRuntime.setWorkspaceMirrorEnabled).toHaveBeenCalledWith(true);
    });
    await waitFor(() => {
      expect(toggle.getAttribute('aria-checked')).toBe('true');
      expect(
        screen.getByTestId('workspace-mirror-summary').textContent,
      ).toContain('4 notes · 2 assets');
    });
  });

  it('connects with API key (GitHub / Google OAuth flow) and links workspace on Desktop', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    const mockRuntime = createDesktopRuntimeMock();
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('sync');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(await screen.findByTestId('settings-nav-sync')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'LogyxCode Cloud' }));

    fireEvent.change(screen.getByLabelText('API Key'), {
      target: { value: 'lyx_live_test_key' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Connect & Load Workspaces' }),
    );

    await waitFor(() => {
      expect(
        mockRuntime.connectWithApiKeyAndLoadWorkspaces,
      ).toHaveBeenCalledWith({
        serverUrl: 'https://api.logyxcode.dev',
        apiKey: 'lyx_live_test_key',
      });
    });

    const select = await screen.findByLabelText('Remote Workspace');
    expect(select.textContent).toContain('Alpha Team (alpha)');
    fireEvent.click(select);
    fireEvent.click(
      await screen.findByRole('option', { name: 'Beta Labs (beta)' }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Link & Sync Workspace' }),
    );

    await waitFor(() => {
      expect(mockRuntime.linkCloudWorkspace).toHaveBeenCalledWith('org_beta', {
        autoSync: true,
        workspace: { id: 'org_beta', name: 'Beta Labs', slug: 'beta', logo: null },
      });
      expect(refreshLocalSession).toHaveBeenCalled();
      expect(mockRefreshOrganizations).toHaveBeenCalled();
      expect(mockResetStore).toHaveBeenCalled();
      expect(mockRouterReplace).toHaveBeenCalledWith('/workspace');
    });
  });

  it('completes 1-click sign-in, workspace selection, and Link & Sync on Desktop', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    const mockRuntime = createDesktopRuntimeMock();
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('sync');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(await screen.findByTestId('settings-nav-sync')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'LogyxCode Cloud' }));
    fireEvent.click(screen.getByRole('button', { name: 'Email & Password' }));

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'omar@logyxcode.dev' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'super-secret' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Sign In & Load Workspaces' }),
    );

    await waitFor(() => {
      expect(mockRuntime.signInAndLoadCloudWorkspaces).toHaveBeenCalledWith({
        serverUrl: 'https://api.logyxcode.dev',
        email: 'omar@logyxcode.dev',
        password: 'super-secret',
      });
    });

    const select = await screen.findByLabelText('Remote Workspace');
    expect(select.textContent).toContain('Alpha Team (alpha)');
    fireEvent.click(select);
    fireEvent.click(
      await screen.findByRole('option', { name: 'Beta Labs (beta)' }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Link & Sync Workspace' }),
    );

    await waitFor(() => {
      expect(mockRuntime.linkCloudWorkspace).toHaveBeenCalledWith('org_beta', {
        autoSync: true,
        workspace: { id: 'org_beta', name: 'Beta Labs', slug: 'beta', logo: null },
      });
    });
  });

  it('orders Cancel before Save on Display Name edit and saves via updateUser', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Edit display name' }));
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    const saveBtn = screen.getByRole('button', { name: 'Save' });
    expect(
      Boolean(
        cancelBtn.compareDocumentPosition(saveBtn) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const input = screen.getByLabelText('Display name');
    fireEvent.change(input, { target: { value: 'Updated Dev' } });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(authClient.updateUser).toHaveBeenCalledWith({
        name: 'Updated Dev',
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Display name updated');
  });

  it('updates email immediately on Desktop via changeEmail', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Edit email' }));
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    const saveBtn = screen.getByRole('button', { name: 'Save' });
    expect(
      Boolean(
        cancelBtn.compareDocumentPosition(saveBtn) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const input = screen.getByLabelText('Email address');
    fireEvent.change(input, { target: { value: ' New@Example.COM ' } });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(authClient.changeEmail).toHaveBeenCalledWith({
        newEmail: 'new@example.com',
        callbackURL: '/workspace',
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Email updated');
  });

  it('sends verification notice when changing email for verified Web user', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Edit email' }));
    expect(
      screen.getByText(/verification link will be sent to your new email/i),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'omar@logyxcode.dev' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(authClient.changeEmail).toHaveBeenCalledWith({
        newEmail: 'omar@logyxcode.dev',
        callbackURL: '/workspace',
      });
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Verification email sent to omar@logyxcode.dev. Check your inbox to confirm.',
    );
  });

  it('renders icon-only Edit profile button next to name without boxed container text', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    useUIStore.getState().openSettings('storage');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const editProfileBtn = await screen.findByRole('button', {
      name: 'Edit profile',
    });
    expect(editProfileBtn).toBeTruthy();
    expect(screen.queryByText('Edit Profile')).toBeNull();

    fireEvent.click(editProfileBtn);
    expect(useUIStore.getState().settingsSection).toBe('account');
  });

  it('updates accent color and fonts in Appearance tab via useSettingsStore', async () => {
    const updateSpy = jest
      .spyOn(useSettingsStore.getState(), 'updateSetting')
      .mockResolvedValue(undefined);
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('appearance');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const oceanBtn = await screen.findByRole('radio', { name: 'Ocean' });
    fireEvent.click(oceanBtn);
    expect(updateSpy).toHaveBeenCalledWith('accentColor', '#2563eb');

    const hexInput = screen.getByLabelText('Custom accent hex color');
    fireEvent.change(hexInput, { target: { value: '#10b981' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(updateSpy).toHaveBeenCalledWith('accentColor', '#10b981');

    fireEvent.click(screen.getByRole('radio', { name: /Inter/i }));
    expect(updateSpy).toHaveBeenCalledWith('uiFont', 'inter');

    fireEvent.click(screen.getByRole('radio', { name: /JetBrains Mono/i }));
    expect(updateSpy).toHaveBeenCalledWith('monoFont', 'jetbrains-mono');

    updateSpy.mockRestore();
  });

  it('uses inclusive Server & Sync and Self-Hosted / LAN labels on Desktop', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    useUIStore.getState().openSettings('sync');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const navSync = await screen.findByTestId('settings-nav-sync');
    expect(navSync.textContent).toContain('Server & Sync');

    const selfHostedBtn = screen.getByRole('button', {
      name: 'Self-Hosted / LAN',
    });
    fireEvent.click(selfHostedBtn);
    expect(
      screen.getByPlaceholderText(
        'http://192.168.1.42:8000 or https://notes.example.com',
      ),
    ).toBeTruthy();
  });

  it('ignores spurious AbortError from Apollo resetStore() during Sync Now', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    const abortErr = Object.assign(new Error('The operation was aborted.'), {
      name: 'AbortError',
    });
    mockResetStore.mockRejectedValueOnce(abortErr);

    const mockRuntime = createDesktopRuntimeMock();
    await mockRuntime.keychain.set('cloud-sync-bearer-token', 'tok_linked');
    await mockRuntime.saveSyncConfig({
      serverUrl: 'https://api.logyxcode.dev',
      cloudWorkspaceId: 'org_alpha',
      autoSyncEnabled: true,
    });
    mockRuntime.syncController.backfillRemoteUploads = jest.fn(async () => ({
      supported: true,
      importedCount: 2,
      rewrittenDocs: 0,
      failedDownloads: 0,
    }));
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('sync');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const syncBtn = await screen.findByRole('button', { name: 'Sync Now' });
    fireEvent.click(syncBtn);

    await waitFor(() => {
      expect(mockResetStore).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith(
        'Sync complete (pushed 1, pulled 0, synced 2 file(s))',
      );
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('hides Local MCP Server card on Web and shows it under MCP & API Keys on Desktop', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('api-keys');
    const { unmount } = render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(screen.queryByTestId('local-mcp-card')).toBeNull();
    expect(screen.getByTestId('settings-nav-api-keys').textContent).toContain(
      'API Keys',
    );
    unmount();

    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    useUIStore.getState().openSettings('api-keys');
    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(await screen.findByTestId('local-mcp-card')).toBeTruthy();
    expect(screen.getByTestId('settings-nav-api-keys').textContent).toContain(
      'MCP & API Keys',
    );
  });

  it('toggles Local MCP server, updates port, reveals/regenerates token with confirmation, and copies client snippets', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    mockedIsTauriRuntime.mockReturnValue(true);
    const mockRuntime = createDesktopRuntimeMock();
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('api-keys');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const card = await screen.findByTestId('local-mcp-card');
    expect(card).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByTestId('local-mcp-status-badge').textContent).toBe('Off');
    });

    // Enable server via accessible switch.
    const toggle = screen.getByRole('switch', {
      name: 'Enable local MCP server',
    });
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(mockRuntime.configureMcp).toHaveBeenCalledWith({
        enabled: true,
        port: 47321,
      });
      expect(screen.getByTestId('local-mcp-status-badge').textContent).toContain(
        'Running · 127.0.0.1:47321',
      );
    });

    // Change and apply valid port.
    const portInput = screen.getByLabelText('Port');
    fireEvent.change(portInput, { target: { value: '48200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply Port' }));
    await waitFor(() => {
      expect(mockRuntime.configureMcp).toHaveBeenCalledWith({
        enabled: true,
        port: 48200,
      });
      expect(screen.getByTestId('local-mcp-endpoint').textContent).toBe(
        'http://127.0.0.1:48200/mcp',
      );
    });

    // Token starts masked, reveals on click.
    expect(screen.getByTestId('local-mcp-token').textContent).toContain('••');
    fireEvent.click(
      screen.getByRole('button', { name: 'Reveal Local MCP token' }),
    );
    expect(screen.getByTestId('local-mcp-token').textContent).toBe(
      'lyx_local_initial_test_token_123456',
    );

    // Switch snippet to Antigravity and copy working config.
    fireEvent.click(screen.getByRole('button', { name: 'Antigravity' }));
    expect(screen.getByTestId('local-mcp-snippet').textContent).toContain(
      '"serverUrl": "http://127.0.0.1:48200/mcp"',
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy Antigravity MCP config' }),
    );
    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
      const copied = String(writeText.mock.calls[0]?.[0] ?? '');
      expect(copied).toContain('lyx_local_initial_test_token_123456');
      expect(copied).toContain('"serverUrl": "http://127.0.0.1:48200/mcp"');
      expect(screen.getByTestId('local-mcp-copy-status').textContent).toContain(
        'Copied',
      );
    });

    // Regenerate requires AlertDialog confirmation.
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));
    expect(mockRuntime.regenerateLocalMcpToken).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Token' }));
    await waitFor(() => {
      expect(mockRuntime.regenerateLocalMcpToken).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('local-mcp-token').textContent).toBe(
        'lyx_local_regenerated_test_token_654321',
      );
    });
  });

  it('skips redundant upload backfill on Sync Now when already backfilled and supports Retry Failed', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    const backfillRemoteUploads = jest.fn(async () => ({
      supported: true,
      importedCount: 0,
      rewrittenDocs: 0,
      failedDownloads: 0,
    }));
    const syncNow = jest
      .fn()
      .mockResolvedValue({ pushedCount: 2, pulledCount: 0, failedCount: 0 });
    let currentFailed = 3;
    const countFailed = jest.fn(async () => currentFailed);
    const requeueFailed = jest.fn(async () => {
      const prev = currentFailed;
      currentFailed = 0;
      return prev;
    });

    const mockRuntime = createDesktopRuntimeMock({
      getSyncConfig: jest.fn(async () => ({
        serverUrl: 'https://api.logyxcode.dev/graphql',
        cloudWorkspaceId: 'org_alpha',
        cloudWorkspaceName: 'Alpha Team',
        cloudWorkspaceLogo: null,
        autoSyncEnabled: true,
        accountUserId: 'u_remote_1',
        accountEmail: 'user@example.com',
        accountName: 'Cloud User',
        accountImage: null,
        cachedCloudPlan: null,
        uploadsBackfilledForWorkspaceId: 'org_alpha:v2',
      })),
      keychain: {
        get: jest.fn(async () => 'tok_saved'),
        set: jest.fn(async () => undefined),
        delete: jest.fn(async () => true),
      } as unknown as DesktopRuntime['keychain'],
      persistence: {
        outbox: {
          countPending: jest.fn(async () => 0),
          countFailed,
          requeueFailed,
        },
      } as unknown as DesktopRuntime['persistence'],
      syncController: {
        subscribe: (listener: (state: DesktopSyncState) => void) => {
          listener({
            status: 'idle',
            online: true,
            running: true,
            consecutiveFailures: 0,
            nextRetryAt: null,
            lastSyncedAt: null,
            lastError: null,
            lastResult: null,
          });
          return () => undefined;
        },
        syncNow,
        backfillRemoteUploads,
      } as unknown as DesktopRuntime['syncController'],
    });
    mockedAcquireRuntime.mockResolvedValue(mockRuntime);
    useUIStore.getState().openSettings('sync');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(await screen.findByText('3 failed')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sync Now' }));
    await waitFor(() => {
      expect(syncNow).toHaveBeenCalledTimes(1);
    });
    expect(backfillRemoteUploads).not.toHaveBeenCalled();

    const retryButton = screen.getByRole('button', {
      name: 'Retry Failed',
    }) as HTMLButtonElement;
    await waitFor(() => {
      expect(retryButton.disabled).toBe(false);
    });
    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(requeueFailed).toHaveBeenCalledWith('local_ws');
      expect(syncNow).toHaveBeenCalledTimes(2);
      expect(toast.success).toHaveBeenCalledWith(
        'Requeued 3 mutation(s) (pushed 2, pulled 0)',
      );
    });
  });

  it('shows the floating unsaved-changes bar when editing Display Name in AccountTab', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    expect(
      screen.queryByText('Careful — you have unsaved changes!'),
    ).toBeNull();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit display name' }),
    );
    const input = screen.getByLabelText('Display name');
    fireEvent.change(input, { target: { value: 'Unsaved Dev Name' } });

    const bar = await screen.findByRole('status');
    expect(bar.getAttribute('aria-live')).toBe('polite');
    expect(bar.textContent).toContain('Careful — you have unsaved changes!');
  });

  it('blocks tab switching and modal close while dirty and shakes the unsaved-changes bar', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit display name' }),
    );
    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Blocking Edit' },
    });

    const bar = await screen.findByRole('status');
    fireEvent.click(screen.getByTestId('settings-nav-appearance'));
    expect(useUIStore.getState().settingsSection).toBe('account');
    expect(bar.getAttribute('data-shaking')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));
    expect(useUIStore.getState().isSettingsOpen).toBe(true);
    expect(
      screen.getByText('Careful — you have unsaved changes!'),
    ).toBeTruthy();
  });

  it('discards edits and hides the unsaved-changes bar when clicking Reset', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit display name' }),
    );
    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Will Discard' },
    });

    const bar = await screen.findByRole('status');
    fireEvent.click(within(bar).getByRole('button', { name: 'Reset' }));

    await waitFor(() => {
      expect(
        screen.queryByText('Careful — you have unsaved changes!'),
      ).toBeNull();
    });
    expect(authClient.updateUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('settings-nav-appearance'));
    expect(useUIStore.getState().settingsSection).toBe('appearance');
  });

  it('persists edits via AccountTab handler and hides the unsaved-changes bar on Save Changes', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('account');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit display name' }),
    );
    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Saved Via Bar' },
    });

    const bar = await screen.findByRole('status');
    fireEvent.click(within(bar).getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(authClient.updateUser).toHaveBeenCalledWith({
        name: 'Saved Via Bar',
      });
      expect(
        screen.queryByText('Careful — you have unsaved changes!'),
      ).toBeNull();
    });
    expect(toast.success).toHaveBeenCalledWith('Display name updated');
  });

  it('registers custom accent hex edits in AppearanceTab with the unsaved-changes bar', async () => {
    const initialAccent = useSettingsStore.getState().settings.accentColor;
    const updateSpy = jest
      .spyOn(useSettingsStore.getState(), 'updateSetting')
      .mockResolvedValue(undefined);
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('appearance');

    render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );

    const hexInput = (await screen.findByLabelText(
      'Custom accent hex color',
    )) as HTMLInputElement;
    fireEvent.change(hexInput, { target: { value: '#10b981' } });

    const bar = await screen.findByRole('status');
    expect(bar.textContent).toContain('Careful — you have unsaved changes!');

    fireEvent.click(screen.getByTestId('settings-nav-shortcuts'));
    expect(useUIStore.getState().settingsSection).toBe('appearance');

    fireEvent.click(within(bar).getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      expect(hexInput.value).toBe(initialAccent);
      expect(
        screen.queryByText('Careful — you have unsaved changes!'),
      ).toBeNull();
    });

    fireEvent.change(hexInput, { target: { value: '#10b981' } });
    const barAfterEdit = await screen.findByRole('status');
    fireEvent.click(
      within(barAfterEdit).getByRole('button', { name: 'Save Changes' }),
    );
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('accentColor', '#10b981');
    });

    updateSpy.mockRestore();
  });

  it('shows Updates & About only on Desktop and keeps it out of Storage & Location', async () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    useUIStore.getState().openSettings('storage');
    const { rerender } = render(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );
    expect(screen.queryByTestId('settings-nav-updates')).toBeNull();

    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(createDesktopRuntimeMock());
    rerender(
      <TooltipProvider>
        <SettingsModal />
      </TooltipProvider>,
    );
    expect(await screen.findByTestId('settings-nav-updates')).toBeTruthy();
    expect(screen.queryByText('App Updates')).toBeNull();

    fireEvent.click(screen.getByTestId('settings-nav-updates'));
    expect(await screen.findByText('App Updates')).toBeTruthy();
    expect(await screen.findByText('GitHub Releases')).toBeTruthy();
  });
});
