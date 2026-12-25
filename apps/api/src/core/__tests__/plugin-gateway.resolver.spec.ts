import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  AUTH_MODULE_OPTIONS_KEY,
  AuthGuard,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import {
  NotFoundError,
  type CoreRepositories,
  type LogyxKernel,
  type PluginInfo,
} from '@logyx/core';
import { CORE_REPOSITORIES, LOGYX_KERNEL } from '../core.tokens.js';
import { PluginGatewayResolver } from '../plugin-gateway.resolver.js';

const PLUGINS: PluginInfo[] = [
  {
    id: 'core.bookmarks',
    name: 'Logyx Bookmarks',
    version: '0.1.0',
    source: 'core',
    enabled: true,
    permissions: ['persistence:bookmarks'],
    commands: ['bookmarks.toggle'],
    queries: ['bookmarks.listMine'],
  },
  {
    id: 'core.disabled',
    name: 'Disabled Plugin',
    version: '0.1.0',
    source: 'core',
    enabled: false,
    permissions: [],
    commands: ['disabled.run'],
    queries: ['disabled.read'],
  },
  {
    id: 'community.demo',
    name: 'Community Demo',
    version: '1.0.0',
    description: 'External plugin',
    author: 'Community',
    source: 'local',
    enabled: true,
    permissions: ['storage'],
    commands: ['demo.run'],
    queries: ['demo.read'],
  },
];

describe('PluginGatewayResolver', () => {
  let resolver: PluginGatewayResolver;
  let pluginState: PluginInfo[];
  let mockKernel: {
    listPlugins: jest.Mock<() => PluginInfo[]>;
    executeQuery: jest.Mock<
      (name: string, input: unknown, actor: unknown) => Promise<unknown>
    >;
    executeCommand: jest.Mock<
      (name: string, input: unknown, actor: unknown) => Promise<unknown>
    >;
    enablePlugin: jest.Mock<(pluginId: string) => Promise<void>>;
    disablePlugin: jest.Mock<(pluginId: string) => Promise<void>>;
    unregisterPlugin: jest.Mock<(pluginId: string) => Promise<void>>;
  };
  let mockRepos: {
    memberships: {
      findMember: jest.Mock<
        (orgId: string, userId: string) => Promise<{ role: string } | null>
      >;
    };
  };

  const session = {
    user: { id: 'u1', email: 'u1@test.com', name: 'User 1', emailVerified: true },
    session: { activeOrganizationId: 'org-1' },
  } as unknown as UserSession;

  beforeEach(async () => {
    pluginState = PLUGINS.map((p) => ({ ...p }));
    mockKernel = {
      listPlugins: jest.fn<() => PluginInfo[]>(() => pluginState),
      executeQuery: jest.fn(),
      executeCommand: jest.fn(),
      enablePlugin: jest.fn(async (pluginId: string) => {
        pluginState = pluginState.map((p) =>
          p.id === pluginId ? { ...p, enabled: true } : p,
        );
      }),
      disablePlugin: jest.fn(async (pluginId: string) => {
        pluginState = pluginState.map((p) =>
          p.id === pluginId ? { ...p, enabled: false } : p,
        );
      }),
      unregisterPlugin: jest.fn(async (pluginId: string) => {
        pluginState = pluginState.filter((p) => p.id !== pluginId);
      }),
    };
    mockRepos = {
      memberships: {
        findMember: jest.fn(async () => ({ role: 'admin' })),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginGatewayResolver,
        { provide: LOGYX_KERNEL, useValue: mockKernel as unknown as LogyxKernel },
        {
          provide: CORE_REPOSITORIES,
          useValue: mockRepos as unknown as CoreRepositories,
        },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<PluginGatewayResolver>(PluginGatewayResolver);
  });

  it('should list installed plugins with metadata', () => {
    const result = resolver.installedPlugins();
    expect(result).toHaveLength(3);
    expect(result[0]?.id).toBe('core.bookmarks');
    expect(result[0]?.source).toBe('core');
    expect(result[2]?.author).toBe('Community');
    expect(result[2]?.description).toBe('External plugin');
  });

  it('should allow workspace admins to toggle and uninstall external plugins while blocking core.* and non-admins', async () => {
    const disabled = await resolver.setPluginEnabled(
      'community.demo',
      false,
      session,
      { req: {} },
    );
    expect(disabled.enabled).toBe(false);

    const enabled = await resolver.setPluginEnabled(
      'community.demo',
      true,
      session,
      { req: {} },
    );
    expect(enabled.enabled).toBe(true);

    await expect(
      resolver.setPluginEnabled('core.bookmarks', false, session, { req: {} }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      resolver.uninstallPlugin('core.bookmarks', session, { req: {} }),
    ).rejects.toThrow(ForbiddenException);

    mockRepos.memberships.findMember.mockResolvedValueOnce({ role: 'member' });
    await expect(
      resolver.setPluginEnabled('community.demo', false, session, { req: {} }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      resolver.setPluginEnabled('community.demo', false, session, {
        req: { apiKeyReadOnly: true },
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      resolver.uninstallPlugin('community.demo', session, { req: {} }),
    ).resolves.toBe(true);
    expect(mockKernel.unregisterPlugin).toHaveBeenCalledWith('community.demo');
  });

  it('should execute a query belonging to an enabled plugin', async () => {
    mockKernel.executeQuery.mockResolvedValue([{ id: 'b1' }]);

    const result = await resolver.queryPlugin(
      'core.bookmarks',
      'bookmarks.listMine',
      { projectId: 'p1' },
      session,
      { req: {} },
    );

    expect(result).toEqual([{ id: 'b1' }]);
    expect(mockKernel.executeQuery).toHaveBeenCalledWith(
      'bookmarks.listMine',
      { projectId: 'p1' },
      expect.objectContaining({ userId: 'u1', mode: 'cloud', readOnly: false }),
    );
  });

  it('should reject queries that do not belong to the requested plugin', async () => {
    await expect(
      resolver.queryPlugin(
        'core.bookmarks',
        'documents.findOne',
        { id: 'd1' },
        session,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(mockKernel.executeQuery).not.toHaveBeenCalled();
  });

  it('should reject unknown or disabled plugins', async () => {
    await expect(
      resolver.queryPlugin('unknown.plugin', 'foo.bar', {}, session),
    ).rejects.toThrow(NotFoundException);

    await expect(
      resolver.queryPlugin('core.disabled', 'disabled.read', {}, session),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should execute a command belonging to an enabled plugin and map domain errors', async () => {
    mockKernel.executeCommand.mockResolvedValueOnce({ bookmarked: true });
    await expect(
      resolver.executePluginCommand(
        'core.bookmarks',
        'bookmarks.toggle',
        { documentId: 'd1' },
        session,
        { req: {} },
      ),
    ).resolves.toEqual({ bookmarked: true });

    mockKernel.executeCommand.mockRejectedValueOnce(
      new NotFoundError('Document not found'),
    );
    await expect(
      resolver.executePluginCommand(
        'core.bookmarks',
        'bookmarks.toggle',
        { documentId: 'missing' },
        session,
        { req: {} },
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('should block cross-plugin commands and read-only API keys on mutations', async () => {
    await expect(
      resolver.executePluginCommand(
        'core.bookmarks',
        'documents.create',
        {},
        session,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      resolver.executePluginCommand(
        'core.bookmarks',
        'bookmarks.toggle',
        { documentId: 'd1' },
        session,
        { req: { apiKeyReadOnly: true } },
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(mockKernel.executeCommand).not.toHaveBeenCalled();
  });
});
