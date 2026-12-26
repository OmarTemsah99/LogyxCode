import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type {
  OutboxPort,
  SyncOutboxEntry,
  SyncPullResult,
  SyncPushResult,
  SyncRepository,
  UnitOfWork,
  WorkspaceClaimResult,
} from '@logyx/core';
import {
  DesktopSyncController,
  computeBackoffDelayMs,
  type ConnectivityEventTarget,
  type DesktopSyncState,
  type SyncTransportWithClaim,
} from '../desktop-sync.controller.js';

function makeOutbox(entries: SyncOutboxEntry[] = []): OutboxPort {
  return {
    append: jest.fn(async (input) => ({
      id: 'out_1',
      workspaceId: input.workspaceId,
      entityType: input.entityType,
      entityId: input.entityId,
      operation: input.operation,
      payload: input.payload,
      status: 'pending' as const,
      createdAt: new Date(),
      syncedAt: null,
      error: null,
    })),
    listPending: jest.fn(async () => entries),
    markSynced: jest.fn(async () => undefined),
    markFailed: jest.fn(async () => undefined),
    countPending: jest.fn(async () => entries.length),
  };
}

function makeSyncRepo(): SyncRepository {
  return {
    getLatestSeq: jest.fn(async () => 0),
    findChangeByMutationId: jest.fn(async () => null),
    findLatestChangeForEntity: jest.fn(async () => null),
    appendChange: jest.fn(),
    listChangesSince: jest.fn(async () => []),
    getCursor: jest.fn(async () => null),
    upsertCursor: jest.fn(async (input) => ({
      id: 'cur_1',
      workspaceId: input.workspaceId,
      deviceId: input.deviceId,
      userId: input.userId,
      lastSeq: input.lastSeq,
      lastPulledAt: input.lastPulledAt ?? new Date(),
      lastPushedAt: input.lastPushedAt ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    listCursorsByUser: jest.fn(async () => []),
  } as unknown as SyncRepository;
}

function makeUnitOfWork(syncRepo: SyncRepository): UnitOfWork {
  return {
    run: async (fn) => fn({ sync: syncRepo } as never),
  };
}

function makeEventTarget(): ConnectivityEventTarget & {
  emit(event: string): void;
} {
  const listeners = new Map<string, Set<() => void>>();
  return {
    addEventListener(type, listener) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type) {
      for (const listener of listeners.get(type) ?? []) {
        listener();
      }
    },
  };
}

function makeRemote(): jest.Mocked<SyncTransportWithClaim> {
  return {
    push: jest.fn(async () => ({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      cursorSeq: 1,
      results: [],
    })) as jest.MockedFunction<SyncTransportWithClaim['push']>,
    pull: jest.fn(async () => ({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      changes: [],
      nextSeq: 0,
      hasMore: false,
    })) as jest.MockedFunction<SyncTransportWithClaim['pull']>,
    claimLocalWorkspace: jest.fn(
      async (): Promise<WorkspaceClaimResult> => ({
        localWorkspaceId: 'ws_1',
        cloudWorkspaceId: 'cloud_1',
        localUserId: 'u_1',
        cloudUserId: 'cu_1',
        deviceId: 'dev_1',
        cursorSeq: 10,
        remappedCounts: { documents: 1 },
      }),
    ),
  };
}

afterEach(() => {
  jest.useRealTimers();
});

describe('DesktopSyncController', () => {
  it('computes bounded exponential backoff delays', () => {
    expect(computeBackoffDelayMs(0, 1000, 10_000)).toBe(0);
    expect(computeBackoffDelayMs(1, 1000, 10_000)).toBe(1000);
    expect(computeBackoffDelayMs(2, 1000, 10_000)).toBe(2000);
    expect(computeBackoffDelayMs(3, 1000, 10_000)).toBe(4000);
    expect(computeBackoffDelayMs(10, 1000, 10_000)).toBe(10_000);
  });

  it('tracks single-flight syncNow, backoff on push failures, and recovery on success', async () => {
    const outbox = makeOutbox([
      {
        id: 'm_1',
        workspaceId: 'ws_1',
        entityType: 'project',
        entityId: 'p_1',
        operation: 'upsert',
        payload: { id: 'p_1', name: 'A' },
        status: 'pending',
        createdAt: new Date('2026-12-25T12:00:00.000Z'),
        syncedAt: null,
        error: null,
      },
    ]);
    const syncRepo = makeSyncRepo();
    const remote = makeRemote();
    const now = new Date('2026-12-25T12:00:00.000Z');
    const snapshots: DesktopSyncState[] = [];

    remote.push.mockRejectedValueOnce(new Error('Network down'));

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({ documents: [{ id: 'doc_1' }] }),
      clock: { now: () => now },
      baseBackoffMs: 500,
      maxBackoffMs: 5000,
      pollIntervalMs: 60_000,
      eventTarget: null,
      isOnline: () => true,
    });

    const unsub = controller.subscribe((state) => snapshots.push(state));
    controller.start();

    const failed = await controller.syncNow();
    expect(failed.failedCount).toBe(1);
    expect(controller.getState().status).toBe('error');
    expect(controller.getState().consecutiveFailures).toBe(1);
    expect(controller.getState().nextRetryAt?.toISOString()).toBe(
      '2026-12-25T12:00:00.500Z',
    );

    const [first, second] = await Promise.all([
      controller.syncNow(),
      controller.syncNow(),
    ]);
    expect(first).toEqual(second);
    expect(remote.push).toHaveBeenCalledTimes(2);
    expect(controller.getState().status).toBe('idle');
    expect(controller.getState().consecutiveFailures).toBe(0);
    expect(controller.getState().lastSyncedAt).toEqual(now);

    const claim = await controller.claimWorkspace({ cloudWorkspaceId: 'cloud_1' });
    expect(claim.cursorSeq).toBe(10);
    expect(remote.claimLocalWorkspace).toHaveBeenCalledWith({
      localWorkspaceId: 'ws_1',
      cloudWorkspaceId: 'cloud_1',
      localUserId: 'u_1',
      deviceId: 'dev_1',
      snapshot: { documents: [{ id: 'doc_1' }] },
    });

    unsub();
    controller.dispose();
    expect(snapshots.length).toBeGreaterThan(2);
  });

  it('handles offline transitions, online auto-sync, thrown errors, and setRemote', async () => {
    let online = false;
    const target = makeEventTarget();
    const syncRepo = makeSyncRepo();
    const remote = makeRemote();
    const replacementRemote = makeRemote();
    replacementRemote.pull.mockRejectedValueOnce(new Error('pull exploded'));

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox: makeOutbox([]),
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      eventTarget: target,
      isOnline: () => online,
      pollIntervalMs: 60_000,
    });

    controller.start();
    controller.start();
    expect(controller.getState().status).toBe('offline');
    await expect(controller.syncNow()).rejects.toThrow('offline');

    online = true;
    target.emit('online');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(remote.pull).toHaveBeenCalledTimes(1);

    online = false;
    target.emit('offline');
    expect(controller.getState().status).toBe('offline');

    online = true;
    controller.setRemote(replacementRemote);
    await expect(controller.syncNow()).rejects.toThrow('pull exploded');
    expect(controller.getState().status).toBe('error');

    controller.stop();
    expect(controller.getState().running).toBe(false);
  });

  it('polls on schedule when running', async () => {
    jest.useFakeTimers();
    const syncRepo = makeSyncRepo();
    const remote = makeRemote();
    remote.pull.mockResolvedValue({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      changes: [],
      nextSeq: 0,
      hasMore: false,
    } satisfies SyncPullResult);
    remote.push.mockResolvedValue({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      cursorSeq: 0,
      results: [],
    } satisfies SyncPushResult);

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox: makeOutbox([]),
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      eventTarget: null,
      isOnline: () => true,
      pollIntervalMs: 1000,
    });

    controller.start();
    await jest.advanceTimersByTimeAsync(1050);
    expect(remote.pull).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('remaps remote push/pull workspaceId via setWorkspaceTarget while keeping local cursor/outbox scoped locally', async () => {
    const outbox = makeOutbox([
      {
        id: 'm_target_1',
        workspaceId: 'local_ws',
        entityType: 'project',
        entityId: 'p_local',
        operation: 'upsert',
        payload: { id: 'p_local', name: 'Local Project' },
        status: 'pending',
        createdAt: new Date('2026-12-25T12:00:00.000Z'),
        syncedAt: null,
        error: null,
      },
    ]);
    const syncRepo = makeSyncRepo();
    const remote = makeRemote();

    const controller = new DesktopSyncController({
      workspaceId: 'local_ws',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      eventTarget: null,
      isOnline: () => true,
      pollIntervalMs: 60_000,
    });

    expect(() => controller.setWorkspaceTarget('   ')).toThrow('non-empty');
    controller.setWorkspaceTarget('cloud_org_42');

    await controller.syncNow();
    expect(outbox.listPending).toHaveBeenCalledWith('local_ws', 100);
    expect(remote.push).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: 'cloud_org_42', deviceId: 'dev_1' }),
    );
    expect(remote.pull).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: 'cloud_org_42', deviceId: 'dev_1' }),
    );
    expect(syncRepo.upsertCursor).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: 'local_ws', deviceId: 'dev_1' }),
    );

    remote.pull.mockRejectedValueOnce(new Error('temporary error'));
    controller.start();
    await expect(controller.syncNow()).rejects.toThrow('temporary error');
    expect(controller.getState().status).toBe('error');
    expect(controller.getState().consecutiveFailures).toBe(1);

    controller.resetToIdle();
    expect(controller.getState()).toMatchObject({
      status: 'idle',
      running: false,
      consecutiveFailures: 0,
      nextRetryAt: null,
      lastError: null,
    });
    controller.dispose();
  });

  it('surfaces underlying errorMessage on state.lastError and notifies onAfterSyncApplied when changes pull', async () => {
    const outbox = makeOutbox([
      {
        id: 'm_err_1',
        workspaceId: 'ws_1',
        entityType: 'project',
        entityId: 'p_1',
        operation: 'upsert',
        payload: { id: 'p_1', name: 'Slow' },
        status: 'pending',
        createdAt: new Date('2026-12-25T12:00:00.000Z'),
        syncedAt: null,
        error: null,
      },
    ]);
    const syncRepo = makeSyncRepo();
    const remote = makeRemote();
    const onAfterSyncApplied = jest.fn(async () => undefined);
    remote.push.mockRejectedValueOnce(new Error('HTTP transport error: timeout: global'));

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      onAfterSyncApplied,
      eventTarget: null,
      isOnline: () => true,
      pollIntervalMs: 60_000,
    });

    const failed = await controller.syncNow();
    expect(failed.failedCount).toBe(1);
    expect(controller.getState().lastError).toBe(
      'HTTP transport error: timeout: global',
    );
    expect(onAfterSyncApplied).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('debounces schedulePushSoon(2000) when running online and emits live syncProgress updates', async () => {
    jest.useFakeTimers();
    const outbox = makeOutbox([
      {
        id: 'm_soon_1',
        workspaceId: 'ws_1',
        entityType: 'project',
        entityId: 'p_1',
        operation: 'upsert',
        payload: { id: 'p_1', name: 'Live' },
        status: 'pending',
        createdAt: new Date('2026-12-25T12:00:00.000Z'),
        syncedAt: null,
        error: null,
      },
    ]);
    const syncRepo = makeSyncRepo();
    const remote = makeRemote();
    const observedProgress: Array<{ pushedCount: number; remainingInBatch: number } | null | undefined> = [];

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      eventTarget: null,
      isOnline: () => true,
      pollIntervalMs: 30_000,
    });

    const unsub = controller.subscribe((state) => {
      observedProgress.push(state.syncProgress);
    });

    // Does nothing before start()
    controller.schedulePushSoon(2_000);
    await jest.advanceTimersByTimeAsync(2_500);
    expect(remote.push).not.toHaveBeenCalled();

    controller.start();
    controller.schedulePushSoon(2_000);
    await jest.advanceTimersByTimeAsync(1_000);
    controller.schedulePushSoon(2_000);
    await jest.advanceTimersByTimeAsync(1_500);
    expect(remote.push).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(600);
    expect(remote.push).toHaveBeenCalledTimes(1);
    expect(
      observedProgress.some((p) => p !== null && p !== undefined && p.pushedCount === 1),
    ).toBe(true);

    unsub();
    controller.dispose();
  });

  it('skips onAfterSyncApplied for self-echoed pulls and passes appliedEntityTypes when applied', async () => {
    const syncRepo = makeSyncRepo();
    const outbox = makeOutbox();
    const remote = makeRemote();
    const onAfterSyncApplied = jest.fn();

    remote.pull.mockResolvedValueOnce({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      nextSeq: 2,
      hasMore: false,
      changes: [
        {
          id: 'ch_self',
          workspaceId: 'ws_1',
          seq: 2,
          entityType: 'document',
          entityId: 'doc_1',
          operation: 'upsert',
          payload: { id: 'doc_1', name: 'Echo' },
          mutationId: 'm_self',
          deviceId: 'dev_1',
          actorId: 'u_1',
          baseVersion: null,
          serverVersion: 1,
          createdAt: new Date(),
        },
      ],
    });

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      onAfterSyncApplied,
      eventTarget: null,
      isOnline: () => true,
    });

    await controller.syncNow();
    expect(onAfterSyncApplied).not.toHaveBeenCalled();

    const projectStore = new Map<string, Record<string, unknown>>();
    const uowWithProjects: UnitOfWork = {
      run: async (fn) =>
        fn({
          sync: syncRepo,
          users: {
            findById: jest.fn(async () => ({ id: 'u_2' })),
            create: jest.fn(),
          },
          projects: {
            findById: jest.fn(async (id: string) => projectStore.get(id) ?? null),
            create: jest.fn(async (data: Record<string, unknown>) => {
              projectStore.set(String(data.id), data);
              return data;
            }),
            update: jest.fn(),
            softDelete: jest.fn(),
            restore: jest.fn(),
          },
        } as never),
    };

    remote.pull.mockResolvedValueOnce({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      nextSeq: 3,
      hasMore: false,
      changes: [
        {
          id: 'ch_other',
          workspaceId: 'ws_1',
          seq: 3,
          entityType: 'project',
          entityId: 'p_remote',
          operation: 'upsert',
          payload: { id: 'p_remote', name: 'Remote Project', authorId: 'u_2' },
          mutationId: 'm_other',
          deviceId: 'dev_2',
          actorId: 'u_2',
          baseVersion: null,
          serverVersion: 1,
          createdAt: new Date(),
        },
      ],
    });

    const controller2 = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: uowWithProjects,
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      onAfterSyncApplied,
      eventTarget: null,
      isOnline: () => true,
    });

    const res2 = await controller2.syncNow();
    expect(res2.appliedCount).toBe(1);
    expect(res2.appliedEntityTypes).toEqual(['project']);
    expect(onAfterSyncApplied).toHaveBeenCalledWith(['project']);
    controller.dispose();
    controller2.dispose();
  });

  it('triggers a fast pull on schedulePullSoon and advances cursor after snapshot import', async () => {
    jest.useFakeTimers();
    const syncRepo = makeSyncRepo();
    const outbox = makeOutbox();
    const remote = makeRemote();
    remote.exportWorkspaceSnapshot = jest.fn(async () => ({ uploads: [] }));
    remote.syncStatus = jest.fn(async () => ({
      workspaceId: 'ws_cloud',
      deviceId: 'dev_1',
      latestServerSeq: 42,
      deviceLastSeq: 0,
      pendingOutboxCount: 0,
      lastPulledAt: null,
      lastPushedAt: null,
    }));

    const controller = new DesktopSyncController({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox,
      unitOfWork: makeUnitOfWork(syncRepo),
      syncRepo,
      remote,
      exportSnapshot: async () => ({}),
      eventTarget: null,
      isOnline: () => true,
      pollIntervalMs: 30_000,
    });

    await controller.importRemoteWorkspaceSnapshot('ws_cloud');
    expect(syncRepo.upsertCursor).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        lastSeq: 42,
      }),
    );

    controller.start();
    controller.schedulePullSoon(150);
    await jest.advanceTimersByTimeAsync(200);
    expect(remote.pull).toHaveBeenCalledTimes(1);
    controller.dispose();
  });
});
