/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client/react';
import { TooltipProvider } from '../../ui/tooltip';
import { acquireSharedDesktopRuntime } from '../../../lib/desktop-runtime';
import { DOCS_PATHS, openDocumentationLink } from '../../../lib/external-docs';
import { PluginsTab } from './PluginsTab';

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(() => [jest.fn(), { loading: false }]),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../../lib/desktop-runtime', () => ({
  acquireSharedDesktopRuntime: jest.fn(),
}));

jest.mock('../../../lib/external-docs', () => ({
  DOCS_BASE_URL: 'https://logyxcode.dev',
  DOCS_PATHS: {
    home: '/docs',
    desktop: '/docs/desktop',
    mcp: '/docs/mcp',
    plugins: '/docs/plugins',
    pluginsReview: '/docs/plugins#verification-policy',
    pluginsSubmit: '/docs/plugins#submit-marketplace',
  },
  resolveDocUrl: (path: string, isDesktop: boolean) =>
    isDesktop ? `https://logyxcode.dev${path}` : path,
  openDocumentationLink: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../src/gql/graphql', () => ({
  InstalledPluginsDocument: { kind: 'Document', definitions: [] },
  SetPluginEnabledDocument: { kind: 'Document', definitions: [] },
  UninstallPluginDocument: { kind: 'Document', definitions: [] },
}));

const mockedUseQuery = useQuery as unknown as jest.Mock;
const mockedUseMutation = useMutation as unknown as jest.Mock;
const mockedAcquireRuntime = acquireSharedDesktopRuntime as unknown as jest.Mock;
const mockedOpenDocs = openDocumentationLink as unknown as jest.Mock;

function buildCoreView(): Record<string, unknown> {
  return {
    id: 'core.documents',
    name: 'Documents',
    version: '0.1.0',
    description: 'Core docs module',
    author: 'LogyxCode',
    source: 'core',
    enabled: true,
    permissions: ['persistence:documents'],
    approvedPermissions: ['persistence:documents'],
    needsReapproval: false,
    commands: ['documents.create'],
    queries: ['documents.findOne'],
    manifest: null,
    loadError: null,
    trustStatus: 'verified',
    verifiedBy: 'LogyxCode Core',
    verifiedAt: '2026-12-26',
    trustReason: 'Built-in core module.',
    integrityValid: true,
    unverifiedRiskAccepted: false,
    uiContributions: [],
  };
}

describe('PluginsTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseMutation.mockReturnValue([
      jest.fn().mockResolvedValue({ data: {} }),
      { loading: false },
    ]);
    mockedUseQuery.mockReturnValue({
      data: {
        installedPlugins: [
          {
            id: 'core.documents',
            name: 'Documents',
            version: '0.1.0',
            description: 'Core docs module',
            author: 'LogyxCode',
            source: 'core',
            enabled: true,
            permissions: ['persistence:documents'],
            commands: ['documents.create'],
            queries: ['documents.findOne'],
          },
          {
            id: 'community.web-demo',
            name: 'Web Demo Plugin',
            version: '1.0.0',
            description: 'Loaded from server',
            author: 'Community',
            source: 'local',
            enabled: true,
            permissions: ['storage'],
            commands: ['webDemo.run'],
            queries: [],
          },
        ],
      },
      loading: false,
      refetch: jest.fn().mockResolvedValue({}),
    });
  });

  it('shows auto-removed unsafe notices, verifies badges, requires unverified consent, toggles Switch, and uninstalls on Desktop', async () => {
    let installedState: Array<Record<string, unknown>> = [buildCoreView()];
    let noticesState = [
      {
        pluginId: 'community.revoked-demo',
        pluginName: 'Revoked Demo',
        version: '1.0.0',
        advisoryId: 'LYX-ADV-2026-001',
        reason:
          'Revoked by LogyxCode Security Team due to unauthorized data exfiltration attempt.',
        removedAt: '2026-12-26T00:00:00Z',
      },
    ];

    const mockPluginManager = {
      listInstalled: jest.fn(async () => installedState),
      listRemovedUnsafeNotices: jest.fn(async () => noticesState),
      dismissRemovedUnsafeNotice: jest.fn(async (pluginId: string) => {
        noticesState = noticesState.filter((n) => n.pluginId !== pluginId);
      }),
      installMarketplacePlugin: jest.fn(
        async (
          id: string,
          perms: string[],
          options?: { acceptUnverifiedRisk?: boolean },
        ) => {
          const isChangelog = id === 'community.sprint-changelog';
          installedState = [
            ...installedState,
            {
              id,
              name: isChangelog
                ? 'Sprint Changelog Builder'
                : 'Daily Standup Generator',
              version: '1.0.0',
              description: isChangelog
                ? 'Builds draft release notes'
                : 'Builds daily standup digests',
              author: isChangelog
                ? 'Community Contributor'
                : 'LogyxCode Community',
              source: 'marketplace',
              enabled: true,
              permissions: perms,
              approvedPermissions: perms,
              needsReapproval: false,
              commands: isChangelog ? ['changelog.publish'] : ['standup.generate'],
              queries: isChangelog ? ['changelog.preview'] : ['standup.preview'],
              manifest: {
                id,
                name: isChangelog
                  ? 'Sprint Changelog Builder'
                  : 'Daily Standup Generator',
                version: '1.0.0',
                description: 'Plugin description',
                author: 'Community',
                category: 'productivity',
                permissions: perms,
                entry: './entry.js',
                uiContributions: [
                  {
                    id: 'btn-kanban',
                    slot: 'kanban-header',
                    label: isChangelog ? 'Release Notes' : 'Daily Standup',
                    actionKind: 'query',
                    actionName: isChangelog
                      ? 'changelog.preview'
                      : 'standup.preview',
                  },
                  {
                    id: 'cmd-palette',
                    slot: 'command-palette',
                    label: isChangelog
                      ? 'Build Sprint Changelog'
                      : 'Daily Standup Digest',
                    actionKind: 'query',
                    actionName: isChangelog
                      ? 'changelog.preview'
                      : 'standup.preview',
                  },
                ],
              },
              loadError: null,
              trustStatus: isChangelog ? 'unverified' : 'verified',
              verifiedBy: isChangelog ? null : 'LogyxCode Security Team',
              verifiedAt: isChangelog ? null : '2026-12-26',
              trustReason: isChangelog
                ? 'Community submission awaiting LogyxCode Security Team review.'
                : 'Verified by LogyxCode Security Team.',
              integrityValid: true,
              unverifiedRiskAccepted: options?.acceptUnverifiedRisk === true,
              uiContributions: [
                {
                  id: 'btn-kanban',
                  slot: 'kanban-header',
                  label: isChangelog ? 'Release Notes' : 'Daily Standup',
                  actionKind: 'query',
                  actionName: isChangelog
                    ? 'changelog.preview'
                    : 'standup.preview',
                },
                {
                  id: 'cmd-palette',
                  slot: 'command-palette',
                  label: isChangelog
                    ? 'Build Sprint Changelog'
                    : 'Daily Standup Digest',
                  actionKind: 'query',
                  actionName: isChangelog
                    ? 'changelog.preview'
                    : 'standup.preview',
                },
              ],
            },
          ];
        },
      ),
      setPluginEnabled: jest.fn(async (id: string, enabled: boolean) => {
        installedState = installedState.map((p) =>
          p.id === id ? { ...p, enabled } : p,
        );
      }),
      uninstallPlugin: jest.fn(async (id: string) => {
        installedState = installedState.filter((p) => p.id !== id);
        return true;
      }),
      inspectFolder: jest.fn(),
      installFromFolder: jest.fn(),
    };

    mockedAcquireRuntime.mockResolvedValue({
      actor: {
        userId: 'local_owner',
        activeOrganizationId: 'local_ws',
        mode: 'local',
      },
      pluginManager: mockPluginManager,
      pickDirectory: jest.fn().mockResolvedValue(null),
    });

    const { container } = render(
      <TooltipProvider>
        <PluginsTab isDesktop />
      </TooltipProvider>,
    );

    // Zero native <select> elements on Installed tab
    expect(container.querySelectorAll('select')).toHaveLength(0);

    // Auto-removed unsafe notice banner renders and dismisses cleanly
    const banner = await screen.findByTestId('removed-unsafe-banner');
    expect(within(banner).getByText('Revoked Demo')).toBeInTheDocument();
    expect(within(banner).getByText('LYX-ADV-2026-001')).toBeInTheDocument();
    fireEvent.click(within(banner).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() =>
      expect(mockPluginManager.dismissRemovedUnsafeNotice).toHaveBeenCalledWith(
        'community.revoked-demo',
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId('removed-unsafe-banner'),
      ).not.toBeInTheDocument(),
    );

    // Plugin SDK & Submission Guide opens external docs
    fireEvent.click(
      screen.getByRole('button', { name: /Plugin SDK & Submission Guide/i }),
    );
    expect(mockedOpenDocs).toHaveBeenCalledWith(DOCS_PATHS.plugins, true);

    // Browse Marketplace (switch via button in empty state)
    fireEvent.click(screen.getByRole('button', { name: 'Browse Marketplace' }));

    // Zero native <select> elements on Marketplace tab
    expect(container.querySelectorAll('select')).toHaveLength(0);

    // Verified Safe badges for daily-standup & doc-stats, Unverified badge for sprint-changelog
    expect(screen.getByText('Daily Standup Generator')).toBeInTheDocument();
    expect(screen.getByText('Workspace Doc Stats')).toBeInTheDocument();
    expect(screen.getByText('Sprint Changelog Builder')).toBeInTheDocument();
    expect(screen.getAllByText('Verified Safe')).toHaveLength(2);
    expect(screen.getAllByText('Unverified')).toHaveLength(1);

    // Filter to Sprint Changelog Builder and install unverified plugin
    const searchInput = screen.getByLabelText('Search marketplace plugins');
    fireEvent.change(searchInput, { target: { value: 'changelog' } });
    expect(screen.getByText('Sprint Changelog Builder')).toBeInTheDocument();
    expect(
      screen.queryByText('Daily Standup Generator'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    const approveBtn = await screen.findByRole('button', {
      name: 'Approve & Install',
    });
    expect(approveBtn).toBeDisabled();
    expect(screen.getByText('CapabilityGuard')).toBeInTheDocument();

    // Check mandatory ShadCN Checkbox consent
    const consentCheckbox = screen.getByRole('checkbox', {
      name: /I understand this plugin is unverified/i,
    });
    fireEvent.click(consentCheckbox);
    expect(approveBtn).not.toBeDisabled();

    fireEvent.click(approveBtn);
    await waitFor(() =>
      expect(mockPluginManager.installMarketplacePlugin).toHaveBeenCalledWith(
        'community.sprint-changelog',
        expect.arrayContaining([
          'persistence:kanban',
          'persistence:projects',
          'persistence:documents',
        ]),
        { acceptUnverifiedRisk: true },
      ),
    );

    // Installed row shows Workspace UI Locations instead of inline runner button
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: 'Installed (1)' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('Kanban Header')).toBeInTheDocument();
    expect(screen.getByText('Command Palette')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Run actions for/i }),
    ).not.toBeInTheDocument();

    // ShadCN Switch toggle works
    const toggleBtn = screen.getByRole('switch', {
      name: 'Toggle Sprint Changelog Builder',
    });
    fireEvent.click(toggleBtn);
    await waitFor(() =>
      expect(mockPluginManager.setPluginEnabled).toHaveBeenCalledWith(
        'community.sprint-changelog',
        false,
      ),
    );
    await waitFor(() =>
      expect(toggleBtn).toHaveAttribute('aria-checked', 'false'),
    );

    // Uninstall with AlertDialog confirmation
    const uninstallBtn = screen.getByRole('button', {
      name: 'Uninstall Sprint Changelog Builder',
    });
    await waitFor(() => expect(uninstallBtn).not.toBeDisabled());
    fireEvent.click(uninstallBtn);
    await waitFor(() =>
      expect(
        screen.getByText('Uninstall Sprint Changelog Builder?'),
      ).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Uninstall' }));
    await waitFor(() =>
      expect(mockPluginManager.uninstallPlugin).toHaveBeenCalledWith(
        'community.sprint-changelog',
      ),
    );
  });

  it('renders server-loaded plugins, collapsible core modules, and docs link on Web', async () => {
    const { container } = render(
      <TooltipProvider>
        <PluginsTab isDesktop={false} />
      </TooltipProvider>,
    );

    expect(container.querySelectorAll('select')).toHaveLength(0);
    expect(screen.getByText('Web Demo Plugin')).toBeInTheDocument();
    expect(screen.queryByText('Install from Folder…')).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Plugin SDK & Submission Guide/i }),
    );
    expect(mockedOpenDocs).toHaveBeenCalledWith(DOCS_PATHS.plugins, false);

    fireEvent.click(
      screen.getByRole('button', { name: /Built-in Core Modules/i }),
    );
    expect(screen.getByText('core.documents')).toBeInTheDocument();
    expect(screen.getByText('Built-in')).toBeInTheDocument();

    const marketplaceTab = screen.getByRole('tab', { name: /Marketplace/i });
    fireEvent.mouseDown(marketplaceTab, { button: 0 });
    fireEvent.click(marketplaceTab, { button: 0 });
    await waitFor(() =>
      expect(screen.getByText('.logyx/plugins/')).toBeInTheDocument(),
    );
  });

  it('offers 1-click update for an outdated verified plugin and upgrades cleanly via installMarketplacePlugin', async () => {
    let installedState: Array<Record<string, unknown>> = [
      buildCoreView(),
      {
        id: 'community.daily-standup',
        name: 'Daily Standup Generator',
        version: '1.0.0',
        description: 'Builds daily standup digests',
        author: 'LogyxCode Community',
        source: 'marketplace',
        enabled: false,
        permissions: [
          'persistence:documents',
          'persistence:kanban',
          'persistence:projects',
          'storage',
          'hooks',
        ],
        approvedPermissions: [
          'persistence:documents',
          'persistence:kanban',
          'persistence:projects',
          'storage',
          'hooks',
        ],
        needsReapproval: false,
        commands: ['standup.generate'],
        queries: ['standup.preview'],
        manifest: null,
        loadError: null,
        trustStatus: 'unverified',
        verifiedBy: 'LogyxCode Security Team',
        verifiedAt: '2026-12-26',
        trustReason:
          'Installed version v1.0.0 is older than the latest verified release v1.1.0. Update to verify.',
        integrityValid: true,
        unverifiedRiskAccepted: false,
        uiContributions: [],
      },
    ];

    const mockPluginManager = {
      listInstalled: jest.fn(async () => installedState),
      listRemovedUnsafeNotices: jest.fn(async () => []),
      dismissRemovedUnsafeNotice: jest.fn(async () => undefined),
      installMarketplacePlugin: jest.fn(async (id: string) => {
        installedState = installedState.map((p) =>
          p.id === id
            ? {
                ...p,
                version: '1.1.0',
                enabled: true,
                trustStatus: 'verified',
                integrityValid: true,
                trustReason: 'Verified by LogyxCode Security Team.',
              }
            : p,
        );
      }),
      setPluginEnabled: jest.fn(),
      uninstallPlugin: jest.fn(),
      inspectFolder: jest.fn(),
      installFromFolder: jest.fn(),
    };

    mockedAcquireRuntime.mockResolvedValue({
      actor: {
        userId: 'local_owner',
        activeOrganizationId: 'local_ws',
        mode: 'local',
      },
      pluginManager: mockPluginManager,
      pickDirectory: jest.fn().mockResolvedValue(null),
    });

    render(
      <TooltipProvider>
        <PluginsTab isDesktop />
      </TooltipProvider>,
    );

    expect(
      await screen.findByText('Update available: v1.1.0'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Update to v1.1.0' }));
    const approveBtn = await screen.findByRole('button', {
      name: 'Approve & Install',
    });
    expect(approveBtn).not.toBeDisabled();
    fireEvent.click(approveBtn);

    await waitFor(() =>
      expect(mockPluginManager.installMarketplacePlugin).toHaveBeenCalledWith(
        'community.daily-standup',
        expect.arrayContaining([
          'persistence:documents',
          'persistence:kanban',
          'persistence:projects',
          'storage',
          'hooks',
        ]),
        { acceptUnverifiedRisk: false },
      ),
    );
    await waitFor(() =>
      expect(screen.getByText('v1.1.0')).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('button', { name: 'Update to v1.1.0' }),
    ).not.toBeInTheDocument();
  });
});
