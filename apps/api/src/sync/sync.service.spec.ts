import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { SyncService } from './sync.service.js';

describe('SyncService', () => {
  let service: SyncService;
  let mockKernel: {
    executeCommand: jest.Mock<
      (name: string, input: unknown, actor: ActorContext | null) => Promise<unknown>
    >;
    executeQuery: jest.Mock<
      (name: string, input: unknown, actor: ActorContext | null) => Promise<unknown>
    >;
  };

  const actor: ActorContext = {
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
    mockKernel = {
      executeCommand: jest.fn(),
      executeQuery: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncService,
        {
          provide: LOGYX_KERNEL,
          useValue: mockKernel as unknown as LogyxKernel,
        },
      ],
    }).compile();

    service = module.get<SyncService>(SyncService);
  });

  it('delegates push to sync.push command', async () => {
    const input = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      mutations: [
        {
          mutationId: 'm-1',
          entityType: 'project',
          entityId: 'p-1',
          operation: 'upsert' as const,
          payload: { id: 'p-1', name: 'Alpha' },
        },
      ],
    };
    const expected = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      cursorSeq: 1,
      results: [],
    };
    mockKernel.executeCommand.mockResolvedValue(expected);

    await expect(service.push(input, actor)).resolves.toEqual(expected);
    expect(mockKernel.executeCommand).toHaveBeenCalledWith(
      'sync.push',
      input,
      actor,
    );
  });

  it('delegates pull to sync.pull query', async () => {
    const input = { workspaceId: 'ws-1', deviceId: 'dev-1', sinceSeq: 2, limit: 50 };
    const expected = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      changes: [],
      nextSeq: 2,
      hasMore: false,
    };
    mockKernel.executeQuery.mockResolvedValue(expected);

    await expect(service.pull(input, actor)).resolves.toEqual(expected);
    expect(mockKernel.executeQuery).toHaveBeenCalledWith(
      'sync.pull',
      input,
      actor,
    );
  });

  it('delegates status to sync.status query', async () => {
    const input = { workspaceId: 'ws-1', deviceId: 'dev-1' };
    const expected = {
      workspaceId: 'ws-1',
      deviceId: 'dev-1',
      latestServerSeq: 5,
      deviceLastSeq: 3,
      pendingOutboxCount: 1,
      lastPulledAt: null,
      lastPushedAt: null,
    };
    mockKernel.executeQuery.mockResolvedValue(expected);

    await expect(service.status(input, actor)).resolves.toEqual(expected);
    expect(mockKernel.executeQuery).toHaveBeenCalledWith(
      'sync.status',
      input,
      actor,
    );
  });

  it('delegates claimWorkspace to sync.claimWorkspace command', async () => {
    const input = {
      localWorkspaceId: 'local_ws',
      cloudWorkspaceId: 'ws-1',
      localUserId: 'local_owner',
      deviceId: 'dev-1',
      snapshot: { projects: [{ id: 'lp-1', name: 'Local' }] },
    };
    const expected = {
      localWorkspaceId: 'local_ws',
      cloudWorkspaceId: 'ws-1',
      localUserId: 'local_owner',
      cloudUserId: 'u1',
      deviceId: 'dev-1',
      cursorSeq: 1,
      remappedCounts: { projects: 1 },
    };
    mockKernel.executeCommand.mockResolvedValue(expected);

    await expect(service.claimWorkspace(input, actor)).resolves.toEqual(expected);
    expect(mockKernel.executeCommand).toHaveBeenCalledWith(
      'sync.claimWorkspace',
      input,
      actor,
    );
  });

  it('delegates exportWorkspaceSnapshot to sync.exportWorkspaceSnapshot query', async () => {
    const expected = { projects: [], documents: [] };
    mockKernel.executeQuery.mockResolvedValue(expected);

    await expect(service.exportWorkspaceSnapshot('ws-1', actor)).resolves.toEqual(
      expected,
    );
    expect(mockKernel.executeQuery).toHaveBeenCalledWith(
      'sync.exportWorkspaceSnapshot',
      { workspaceId: 'ws-1' },
      actor,
    );
  });

  it('maps domain errors to Nest exceptions for commands and queries', async () => {
    mockKernel.executeCommand.mockRejectedValueOnce(
      new ForbiddenError('Read-only actor'),
    );
    await expect(
      service.push({ workspaceId: 'ws-1', deviceId: 'd1', mutations: [] }, actor),
    ).rejects.toThrow(ForbiddenException);

    mockKernel.executeCommand.mockRejectedValueOnce(
      new NotFoundError('Workspace missing'),
    );
    await expect(
      service.claimWorkspace(
        {
          localWorkspaceId: 'lw',
          cloudWorkspaceId: 'cw',
          localUserId: 'lu',
          deviceId: 'd1',
          snapshot: {},
        },
        actor,
      ),
    ).rejects.toThrow(NotFoundException);

    mockKernel.executeQuery.mockRejectedValueOnce(
      new ValidationError('Invalid cursor'),
    );
    await expect(
      service.pull({ workspaceId: 'ws-1', deviceId: 'd1' }, actor),
    ).rejects.toThrow(BadRequestException);
  });
});
