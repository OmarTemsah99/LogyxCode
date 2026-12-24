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
  type LogyxKernel,
  type PluginInfo,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core.tokens.js';
import { PluginGatewayResolver } from '../plugin-gateway.resolver.js';

const PLUGINS: PluginInfo[] = [
  {
    id: 'core.bookmarks',
    name: 'Logyx Bookmarks',
    version: '0.1.0',
    enabled: true,
    permissions: ['persistence:bookmarks'],
    commands: ['bookmarks.toggle'],
    queries: ['bookmarks.listMine'],
  },
  {
    id: 'core.disabled',
    name: 'Disabled Plugin',
    version: '0.1.0',
    enabled: false,
    permissions: [],
    commands: ['disabled.run'],
    queries: ['disabled.read'],
  },
];

describe('PluginGatewayResolver', () => {
  let resolver: PluginGatewayResolver;
  let mockKernel: {
    listPlugins: jest.Mock<() => PluginInfo[]>;
    executeQuery: jest.Mock<
      (name: string, input: unknown, actor: unknown) => Promise<unknown>
    >;
    executeCommand: jest.Mock<
      (name: string, input: unknown, actor: unknown) => Promise<unknown>
    >;
  };

  const session = {
    user: { id: 'u1', email: 'u1@test.com', name: 'User 1', emailVerified: true },
    session: { activeOrganizationId: 'org-1' },
  } as unknown as UserSession;

  beforeEach(async () => {
    mockKernel = {
      listPlugins: jest.fn<() => PluginInfo[]>(() => PLUGINS),
      executeQuery: jest.fn(),
      executeCommand: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginGatewayResolver,
        { provide: LOGYX_KERNEL, useValue: mockKernel as unknown as LogyxKernel },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<PluginGatewayResolver>(PluginGatewayResolver);
  });

  it('should list installed plugins', () => {
    const result = resolver.installedPlugins();
    expect(result).toHaveLength(2);
    expect(result[0]?.id).toBe('core.bookmarks');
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
