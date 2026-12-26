import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  AUTH_MODULE_OPTIONS_KEY,
  AuthGuard,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { ActorContext } from '@logyx/core';
import { SyncResolver } from './sync.resolver.js';
import { SyncService } from './sync.service.js';
import { pubSub } from '../pubsub.js';

describe('SyncResolver', () => {
  let resolver: SyncResolver;
  let mockSyncService: {
    push: jest.Mock;
    pull: jest.Mock;
    status: jest.Mock;
    claimWorkspace: jest.Mock;
    exportWorkspaceSnapshot: jest.Mock;
  };

  const mockSession = {
    user: {
      id: 'u1',
      name: 'User One',
      email: 'u1@example.com',
      emailVerified: true,
    },
    session: { id: 's1', activeOrganizationId: 'ws-1' },
  } as unknown as UserSession;

  const expectedActor: ActorContext = {
    userId: 'u1',
    name: 'User One',
    email: 'u1@example.com',
    emailVerified: true,
    activeOrganizationId: 'ws-1',
    mode: 'cloud',
    readOnly: false,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSyncService = {
      push: jest.fn(),
      pull: jest.fn(),
      status: jest.fn(),
      claimWorkspace: jest.fn(),
      exportWorkspaceSnapshot: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncResolver,
        { provide: SyncService, useValue: mockSyncService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<SyncResolver>(SyncResolver);
  });

  it('delegates pushSyncMutations with actor context including readOnly flag', async () => {
    const input = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      mutations: [],
    };
    const expected = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      cursorSeq: 0,
      results: [],
    };
    mockSyncService.push.mockResolvedValue(expected as never);

    await expect(
      resolver.pushSyncMutations(input, mockSession, {
        req: { apiKeyReadOnly: true },
      }),
    ).resolves.toEqual(expected);
    expect(mockSyncService.push).toHaveBeenCalledWith(input, {
      ...expectedActor,
      readOnly: true,
    });
  });

  it('delegates pullSyncChanges omitting undefined optional cursor args', async () => {
    const expected = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      changes: [],
      nextSeq: 0,
      hasMore: false,
    };
    mockSyncService.pull.mockResolvedValue(expected as never);

    await expect(
      resolver.pullSyncChanges('ws-1', 'dev-1', mockSession),
    ).resolves.toEqual(expected);
    expect(mockSyncService.pull).toHaveBeenCalledWith(
      { workspaceId: 'ws-1', deviceId: 'dev-1' },
      expectedActor,
    );

    await resolver.pullSyncChanges('ws-1', 'dev-1', mockSession, 10, 25);
    expect(mockSyncService.pull).toHaveBeenLastCalledWith(
      { workspaceId: 'ws-1', deviceId: 'dev-1', sinceSeq: 10, limit: 25 },
      expectedActor,
    );
  });

  it('delegates syncStatus with actor context', async () => {
    const expected = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      latestServerSeq: 3,
      deviceLastSeq: 2,
      pendingOutboxCount: 0,
      lastPulledAt: null,
      lastPushedAt: null,
    };
    mockSyncService.status.mockResolvedValue(expected as never);

    await expect(
      resolver.syncStatus('ws-1', 'dev-1', mockSession),
    ).resolves.toEqual(expected);
    expect(mockSyncService.status).toHaveBeenCalledWith(
      { workspaceId: 'ws-1', deviceId: 'dev-1' },
      expectedActor,
    );
  });

  it('delegates claimLocalWorkspace with actor context', async () => {
    const input = {
      localWorkspaceId: 'local_ws',
      cloudWorkspaceId: 'ws-1',
      localUserId: 'local_owner',
      deviceId: 'dev-1',
      snapshot: { projects: [] },
    };
    const expected = {
      localWorkspaceId: 'local_ws',
      cloudWorkspaceId: 'ws-1',
      localUserId: 'local_owner',
      cloudUserId: 'u1',
      deviceId: 'dev-1',
      cursorSeq: 0,
      remappedCounts: {},
    };
    mockSyncService.claimWorkspace.mockResolvedValue(expected as never);

    await expect(
      resolver.claimLocalWorkspace(input, mockSession),
    ).resolves.toEqual(expected);
    expect(mockSyncService.claimWorkspace).toHaveBeenCalledWith(
      input,
      expectedActor,
    );
  });

  it('delegates exportWorkspaceSnapshot with actor context', async () => {
    const snapshot = { projects: [{ id: 'p_1', name: 'Cloud Project' }] };
    mockSyncService.exportWorkspaceSnapshot.mockResolvedValue(snapshot as never);

    await expect(
      resolver.exportWorkspaceSnapshot('ws-1', mockSession),
    ).resolves.toEqual(snapshot);
    expect(mockSyncService.exportWorkspaceSnapshot).toHaveBeenCalledWith(
      'ws-1',
      expectedActor,
    );
  });

  it('publishes syncChangesAvailable when push applies non-deduplicated mutations', async () => {
    const publishSpy = jest
      .spyOn(pubSub, 'publish')
      .mockResolvedValue(undefined);
    const input = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      mutations: [
        {
          mutationId: 'm-1',
          entityType: 'document',
          entityId: 'doc-1',
          operation: 'upsert' as const,
          payload: { id: 'doc-1' },
        },
      ],
    };
    mockSyncService.push.mockResolvedValue({
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      cursorSeq: 7,
      results: [
        {
          mutationId: 'm-1',
          entityType: 'document',
          entityId: 'doc-1',
          status: 'applied',
          resolution: 'accepted',
          seq: 7,
          serverVersion: 1,
        },
      ],
    } as never);

    await resolver.pushSyncMutations(input, mockSession);
    expect(publishSpy).toHaveBeenCalledWith('syncChangesAvailable', {
      syncChangesAvailable: {
        workspaceId: 'ws-1',
        latestSeq: 7,
        entityType: 'document',
        deviceId: 'dev-1',
      },
    });
    publishSpy.mockRestore();
  });

  it('authorizes syncChangesAvailable subscription via syncService.status', async () => {
    mockSyncService.status.mockResolvedValue({
      workspaceId: 'ws-1',
      deviceId: 'subscription',
      latestServerSeq: 0,
      deviceLastSeq: 0,
      pendingOutboxCount: 0,
      lastPulledAt: null,
      lastPushedAt: null,
    } as never);

    const iter = await resolver.syncChangesAvailable('ws-1', mockSession);
    expect(mockSyncService.status).toHaveBeenCalledWith(
      { workspaceId: 'ws-1', deviceId: 'subscription' },
      expectedActor,
    );
    expect(typeof iter.next).toBe('function');
  });
});
