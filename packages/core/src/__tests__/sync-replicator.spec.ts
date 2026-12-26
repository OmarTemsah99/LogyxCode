import { describe, expect, it, jest } from '@jest/globals';
import {
  LogyxKernel,
  SyncReplicator,
  createProjectsPlugin,
  createSyncPlugin,
  type ActorContext,
  type SyncPullResult,
  type SyncPushResult,
  type SyncRemoteTransport,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';
import { compactOutboxEntries } from '../plugins/sync/sync-replicator.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

function seedMembership(
  state: ReturnType<typeof createInMemoryAdapters>['state'],
  wsId: string,
  userId: string,
): void {
  state.organizations.set(wsId, {
    id: wsId,
    name: wsId,
    slug: wsId,
    logo: null,
    metadata: null,
    createdAt: BASE_TIME,
  });
  state.members.set(`${wsId}:${userId}`, {
    id: `m_${wsId}_${userId}`,
    organizationId: wsId,
    userId,
    role: 'owner',
    email: `${userId}@logyx.dev`,
    createdAt: BASE_TIME,
  });
}

describe('SyncReplicator', () => {
  it('replicates changes bidirectionally between two devices and handles failed push', async () => {
    const serverEnv = createInMemoryAdapters(BASE_TIME);
    const devAEnv = createInMemoryAdapters(BASE_TIME);
    const devBEnv = createInMemoryAdapters(BASE_TIME);

    for (const env of [serverEnv, devAEnv, devBEnv]) {
      seedMembership(env.state, 'ws_1', 'u_1');
    }

    const actor: ActorContext = {
      userId: 'u_1',
      activeOrganizationId: 'ws_1',
      mode: 'local',
    };

    const serverKernel = new LogyxKernel(serverEnv.adapters);
    serverKernel.registerPlugin(createSyncPlugin());
    await serverKernel.boot();

    const devAKernel = new LogyxKernel(devAEnv.adapters);
    devAKernel.registerPlugin(createProjectsPlugin());
    await devAKernel.boot();

    const makeTransport = (failPush = false): SyncRemoteTransport => ({
      push: async (input) => {
        if (failPush) {
          throw new Error('offline');
        }
        return serverKernel.executeCommand<SyncPushResult>(
          'sync.push',
          input,
          actor,
        );
      },
      pull: async (input) =>
        serverKernel.executeQuery<SyncPullResult>('sync.pull', input, actor),
    });

    const createdProject = await devAKernel.executeCommand<{ id: string }>(
      'projects.create',
      { workspaceId: 'ws_1', name: 'From Device A' },
      actor,
    );
    expect(await devAEnv.adapters.outbox!.countPending('ws_1')).toBe(1);

    const offlineReplicator = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_a',
      userId: 'u_1',
      outbox: devAEnv.adapters.outbox!,
      unitOfWork: devAEnv.adapters.unitOfWork,
      syncRepo: devAEnv.adapters.repos.sync,
      remote: makeTransport(true),
      clock: devAEnv.adapters.clock,
    });
    const failedRun = await offlineReplicator.syncOnce();
    expect(failedRun.failedCount).toBe(1);
    expect(devAEnv.state.outbox[0]?.status).toBe('failed');
    expect(devAEnv.state.outbox[0]?.error).toBe('offline');

    // Reset failed item to pending and retry online
    devAEnv.state.outbox[0]!.status = 'pending';
    const repA = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_a',
      userId: 'u_1',
      outbox: devAEnv.adapters.outbox!,
      unitOfWork: devAEnv.adapters.unitOfWork,
      syncRepo: devAEnv.adapters.repos.sync,
      remote: makeTransport(false),
      clock: devAEnv.adapters.clock,
    });
    const runA = await repA.syncOnce();
    expect(runA.pushedCount).toBe(1);
    expect(runA.appliedCount).toBe(0); // Skips echoing its own change back
    expect(runA.appliedEntityTypes).toEqual([]);
    expect(runA.cursorSeq).toBe(1);
    expect(await devAEnv.adapters.outbox!.countPending('ws_1')).toBe(0);

    const repB = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_b',
      userId: 'u_1',
      outbox: devBEnv.adapters.outbox!,
      unitOfWork: devBEnv.adapters.unitOfWork,
      syncRepo: devBEnv.adapters.repos.sync,
      remote: makeTransport(false),
      clock: devBEnv.adapters.clock,
    });
    const runB = await repB.syncOnce();
    expect(runB.pulledCount).toBe(1);
    expect(runB.appliedCount).toBe(1);
    expect(runB.appliedEntityTypes).toEqual(['project']);
    expect(runB.cursorSeq).toBe(1);
    expect(devBEnv.state.projects.get(createdProject.id)?.name).toBe(
      'From Device A',
    );
  });

  it('expands batched boardElement outbox entries and reconciles server_wins_lww locally', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');
    devEnv.state.projects.set('p_1', {
      id: 'p_1',
      name: 'Local Name',
      organizationId: 'ws_1',
      authorId: 'u_1',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });

    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'project',
      entityId: 'p_1',
      operation: 'upsert',
      payload: { id: 'p_1', name: 'Local Edit' },
    });

    const pushedMutationIds: string[] = [];
    const remote: SyncRemoteTransport = {
      push: async (input) => {
        pushedMutationIds.push(...input.mutations.map((m) => m.mutationId));
        return {
          workspaceId: input.workspaceId,
          deviceId: input.deviceId,
          cursorSeq: 2,
          results: input.mutations.map((m) => ({
            mutationId: m.mutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            status: 'conflict_resolved',
            resolution: 'server_wins_lww',
            seq: 2,
            serverVersion: 2,
            resolvedPayload: { id: 'p_1', name: 'Server Winner' },
          })),
        };
      },
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [],
        nextSeq: input.sinceSeq,
        hasMore: false,
      }),
    };

    const replicator = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
    });
    const res = await replicator.syncOnce();
    expect(res.pushedCount).toBe(1);
    expect(pushedMutationIds).toHaveLength(1);
    expect(devEnv.state.projects.get('p_1')?.name).toBe('Server Winner');

    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'boardElement',
      entityId: 'board_1',
      operation: 'upsert',
      payload: {
        boardId: 'board_1',
        seq: 2,
        elements: [
          { id: 'el_1', thoughtsBoardId: 'board_1', type: 'card', index: 'a0', data: {}, version: 1, versionNonce: 1, isDeleted: false },
          { id: 'el_2', thoughtsBoardId: 'board_1', type: 'card', index: 'a1', data: {}, version: 1, versionNonce: 2, isDeleted: true },
        ],
      },
    });
    const resBatch = await replicator.syncOnce();
    expect(resBatch.pushedCount).toBe(2);
    expect(pushedMutationIds).toHaveLength(3);
    expect(pushedMutationIds[1]).toContain(':el_1');
    expect(pushedMutationIds[2]).toContain(':el_2');
  });

  it('does not let an earlier unpulled remote change clobber merged_blocks conflict resolution (#138)', async () => {
    const serverEnv = createInMemoryAdapters(BASE_TIME);
    const devAEnv = createInMemoryAdapters(BASE_TIME);
    const devBEnv = createInMemoryAdapters(BASE_TIME);

    for (const env of [serverEnv, devAEnv, devBEnv]) {
      seedMembership(env.state, 'ws_1', 'u_1');
      env.state.projects.set('proj_1', {
        id: 'proj_1',
        name: 'Shared',
        organizationId: 'ws_1',
        authorId: 'u_1',
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
    }

    const actor: ActorContext = {
      userId: 'u_1',
      activeOrganizationId: 'ws_1',
      mode: 'local',
    };

    const serverKernel = new LogyxKernel(serverEnv.adapters);
    serverKernel.registerPlugin(createSyncPlugin());
    await serverKernel.boot();

    const transport: SyncRemoteTransport = {
      push: async (input) =>
        serverKernel.executeCommand<SyncPushResult>('sync.push', input, actor),
      pull: async (input) =>
        serverKernel.executeQuery<SyncPullResult>('sync.pull', input, actor),
    };

    const repA = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_a',
      userId: 'u_1',
      outbox: devAEnv.adapters.outbox!,
      unitOfWork: devAEnv.adapters.unitOfWork,
      syncRepo: devAEnv.adapters.repos.sync,
      remote: transport,
      clock: devAEnv.adapters.clock,
    });
    const repB = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_b',
      userId: 'u_1',
      outbox: devBEnv.adapters.outbox!,
      unitOfWork: devBEnv.adapters.unitOfWork,
      syncRepo: devBEnv.adapters.repos.sync,
      remote: transport,
      clock: devBEnv.adapters.clock,
    });

    // Seed shared base document on hub and pull onto both devices
    await devAEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'document',
      entityId: 'doc_1',
      operation: 'upsert',
      payload: {
        id: 'doc_1',
        projectId: 'proj_1',
        name: 'Shared Doc',
        content: [{ id: 'blk-base', text: 'base' }],
      },
    });
    await repA.syncOnce();
    await repB.syncOnce();

    // Device A pushes blk-a (unpulled by Device B)
    await devAEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'document',
      entityId: 'doc_1',
      operation: 'upsert',
      payload: {
        changes: [{ id: 'blk-a', text: 'from A' }],
      },
    });
    await repA.syncOnce();

    // Device B pushes blk-b before pulling Device A's edit
    await devBEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'document',
      entityId: 'doc_1',
      operation: 'upsert',
      payload: {
        changes: [{ id: 'blk-b', text: 'from B' }],
      },
    });
    const runB = await repB.syncOnce();
    expect(runB.pushedCount).toBe(1);

    // Device A pulls merged result
    await repA.syncOnce();

    const expected = [
      { id: 'blk-base', text: 'base' },
      { id: 'blk-a', text: 'from A' },
      { id: 'blk-b', text: 'from B' },
    ];
    expect(serverEnv.state.documents.get('doc_1')?.content).toEqual(expected);
    expect(devAEnv.state.documents.get('doc_1')?.content).toEqual(expected);
    expect(devBEnv.state.documents.get('doc_1')?.content).toEqual(expected);
  });

  it('does not overwrite a newer pulled remote change with an older conflict resolution', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');
    devEnv.state.projects.set('proj_1', {
      id: 'proj_1',
      name: 'Local',
      organizationId: 'ws_1',
      authorId: 'u_1',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'project',
      entityId: 'proj_1',
      operation: 'upsert',
      payload: { id: 'proj_1', name: 'Stale Local' },
    });

    const remote: SyncRemoteTransport = {
      push: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        cursorSeq: 1,
        results: input.mutations.map((m) => ({
          mutationId: m.mutationId,
          entityType: m.entityType,
          entityId: m.entityId,
          status: 'conflict_resolved',
          resolution: 'server_wins_lww',
          seq: 1,
          serverVersion: 1,
          resolvedPayload: { id: 'proj_1', name: 'Older Server Winner' },
        })),
      }),
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [
          {
            id: 'c_2',
            workspaceId: 'ws_1',
            seq: 2,
            entityType: 'project',
            entityId: 'proj_1',
            operation: 'upsert',
            payload: { id: 'proj_1', name: 'Newer Device C Winner' },
            mutationId: 'm_c_2',
            deviceId: 'dev_c',
            actorId: 'u_1',
            baseVersion: 1,
            serverVersion: 2,
            createdAt: BASE_TIME,
          },
        ],
        nextSeq: 2,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_b',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
    });
    await rep.syncOnce();
    expect(devEnv.state.projects.get('proj_1')?.name).toBe('Newer Device C Winner');
  });

  it('stub-creates missing remote authors during pull so FK constraints are satisfied', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'local_owner');
    devEnv.state.projects.set('proj_1', {
      id: 'proj_1',
      name: 'Shared',
      organizationId: 'ws_1',
      authorId: 'local_owner',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });

    const remote: SyncRemoteTransport = {
      push: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        cursorSeq: 1,
        results: [],
      }),
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [
          {
            id: 'c_remote_1',
            workspaceId: 'ws_1',
            seq: 1,
            entityType: 'document',
            entityId: 'doc_cloud_1',
            operation: 'upsert',
            payload: {
              id: 'doc_cloud_1',
              projectId: 'proj_1',
              name: 'Cloud Authored Doc',
              authorId: 'cloud_author_99',
              rawContent: 'Hello from web',
            },
            mutationId: 'm_cloud_1',
            deviceId: 'web_browser',
            actorId: 'cloud_author_99',
            baseVersion: null,
            serverVersion: 1,
            createdAt: BASE_TIME,
          },
        ],
        nextSeq: 1,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'desktop_1',
      userId: 'local_owner',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
    });

    const res = await rep.syncOnce();
    expect(res.appliedCount).toBe(1);
    expect(devEnv.state.documents.get('doc_cloud_1')?.authorId).toBe(
      'cloud_author_99',
    );
    expect(devEnv.state.users.get('cloud_author_99')).toMatchObject({
      id: 'cloud_author_99',
      name: 'Synced Collaborator',
      email: 'cloud_author_99@synced.logyxcode.local',
      emailVerified: true,
    });
  });

  it('invokes transformOutboundMutations and transformInboundChanges outside the DB transaction', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');
    devEnv.state.projects.set('proj_1', {
      id: 'proj_1',
      name: 'Shared',
      organizationId: 'ws_1',
      authorId: 'u_1',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'project',
      entityId: 'proj_1',
      operation: 'upsert',
      payload: { id: 'proj_1', name: 'Original Out' },
    });

    const pushedBatches: string[][] = [];
    const seenInbound: string[] = [];
    const remote: SyncRemoteTransport = {
      push: async (input) => {
        pushedBatches.push(input.mutations.map((m) => String(m.payload.name)));
        return {
          workspaceId: input.workspaceId,
          deviceId: input.deviceId,
          cursorSeq: 1,
          results: input.mutations.map((m) => ({
            mutationId: m.mutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            status: 'applied',
            resolution: 'applied',
            seq: 1,
            serverVersion: 1,
            resolvedPayload: m.payload,
          })),
        };
      },
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [
          {
            id: 'c_in',
            workspaceId: 'ws_1',
            seq: 2,
            entityType: 'project',
            entityId: 'proj_1',
            operation: 'upsert',
            payload: { id: 'proj_1', name: 'Remote Raw' },
            mutationId: 'm_in',
            deviceId: 'other_device',
            actorId: 'u_1',
            baseVersion: 1,
            serverVersion: 2,
            createdAt: BASE_TIME,
          },
        ],
        nextSeq: 2,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_hooks',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
      transformOutboundMutations: async (mutations, pushSubset) => {
        const first = mutations.map((m) => ({
          ...m,
          payload: { ...m.payload, name: 'PrePushed Out' },
        }));
        await pushSubset(first);
        return {
          mutations: [],
          prePushedCount: first.length,
        };
      },
      transformInboundChanges: async (changes) => {
        seenInbound.push(...changes.map((c) => String(c.payload.name)));
        return changes.map((c) => ({
          ...c,
          payload: { ...c.payload, name: 'Transformed In' },
        }));
      },
    });

    const result = await rep.syncOnce();
    expect(result.pushedCount).toBe(1);
    expect(pushedBatches).toEqual([['PrePushed Out']]);
    expect(seenInbound).toEqual(['Remote Raw']);
    expect(devEnv.state.projects.get('proj_1')?.name).toBe('Transformed In');
  });

  it('chunks large batches and oversized boardElement entries into <= 20 mutations per push and marks earlier chunks synced', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');

    for (let i = 0; i < 45; i += 1) {
      await devEnv.adapters.outbox!.append({
        workspaceId: 'ws_1',
        entityType: 'project',
        entityId: `p_${i}`,
        operation: 'upsert',
        payload: { id: `p_${i}`, name: `Project ${i}` },
      });
    }

    const elements = Array.from({ length: 30 }, (_, idx) => ({
      id: `el_${idx}`,
      thoughtsBoardId: 'board_1',
      type: 'card',
      index: `a${idx}`,
      data: {},
      version: 1,
      versionNonce: idx,
      isDeleted: false,
    }));
    const boardEntry = await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'boardElement',
      entityId: 'board_1',
      operation: 'upsert',
      payload: { boardId: 'board_1', seq: 1, elements },
    });

    const batchSizes: number[] = [];
    const markedSyncedBatches: string[][] = [];
    const originalMarkSynced = devEnv.adapters.outbox!.markSynced.bind(devEnv.adapters.outbox!);
    devEnv.adapters.outbox!.markSynced = async (ids, syncedAt) => {
      markedSyncedBatches.push([...ids]);
      await originalMarkSynced(ids, syncedAt);
    };

    const remote: SyncRemoteTransport = {
      push: async (input) => {
        batchSizes.push(input.mutations.length);
        return {
          workspaceId: input.workspaceId,
          deviceId: input.deviceId,
          cursorSeq: batchSizes.length,
          results: input.mutations.map((m) => ({
            mutationId: m.mutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            status: 'applied',
            resolution: 'applied',
            seq: batchSizes.length,
            serverVersion: 1,
            resolvedPayload: m.payload,
          })),
        };
      },
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [],
        nextSeq: input.sinceSeq,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_chunk',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
      maxMutationsPerPush: 20,
    });

    const res = await rep.syncOnce();
    expect(res.pushedCount).toBe(75);
    expect(res.failedCount).toBe(0);
    expect(batchSizes).toEqual([20, 20, 20, 15]);
    expect(markedSyncedBatches[markedSyncedBatches.length - 1]).toEqual([boardEntry.id]);
    expect(await devEnv.adapters.outbox!.countPending('ws_1')).toBe(0);
  });

  it('keeps entries pending on transient timeout/5xx errors and preserves earlier chunk progress', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');

    for (let i = 0; i < 25; i += 1) {
      await devEnv.adapters.outbox!.append({
        workspaceId: 'ws_1',
        entityType: 'project',
        entityId: `p_${i}`,
        operation: 'upsert',
        payload: { id: `p_${i}`, name: `Project ${i}` },
      });
    }

    const markFailedSpy = jest.spyOn(devEnv.adapters.outbox!, 'markFailed');
    let callCount = 0;
    const remote: SyncRemoteTransport = {
      push: async (input) => {
        callCount += 1;
        if (callCount === 2) {
          throw new Error('HTTP transport error: timeout: global');
        }
        return {
          workspaceId: input.workspaceId,
          deviceId: input.deviceId,
          cursorSeq: callCount,
          results: input.mutations.map((m) => ({
            mutationId: m.mutationId,
            entityType: m.entityType,
            entityId: m.entityId,
            status: 'applied',
            resolution: 'applied',
            seq: callCount,
            serverVersion: 1,
            resolvedPayload: m.payload,
          })),
        };
      },
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [],
        nextSeq: input.sinceSeq,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_retry',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
      maxMutationsPerPush: 20,
    });

    const res = await rep.syncOnce();
    expect(res.pushedCount).toBe(20);
    expect(res.failedCount).toBe(5);
    expect(res.errorMessage).toBe('HTTP transport error: timeout: global');
    expect(markFailedSpy).not.toHaveBeenCalled();
    expect(await devEnv.adapters.outbox!.countPending('ws_1')).toBe(5);
  });

  it('marks chunk failed on permanent validation errors while leaving transient 503 pending', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');

    const e1 = await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'project',
      entityId: 'p_perm',
      operation: 'upsert',
      payload: { id: 'p_perm', name: 'Bad' },
    });

    const markFailedSpy = jest.spyOn(devEnv.adapters.outbox!, 'markFailed');
    const remote: SyncRemoteTransport = {
      push: async () => {
        throw new Error('Sync GraphQL error: Validation failed');
      },
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [],
        nextSeq: input.sinceSeq,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_perm',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
    });

    const res = await rep.syncOnce();
    expect(res.failedCount).toBe(1);
    expect(res.errorMessage).toBe('Sync GraphQL error: Validation failed');
    expect(markFailedSpy).toHaveBeenCalledWith(
      [e1.id],
      'Sync GraphQL error: Validation failed',
    );
    expect(await devEnv.adapters.outbox!.countPending('ws_1')).toBe(0);

    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'project',
      entityId: 'p_503',
      operation: 'upsert',
      payload: { id: 'p_503', name: 'RetryMe' },
    });
    markFailedSpy.mockClear();
    remote.push = async () => {
      throw new Error('Sync GraphQL request failed with HTTP 503');
    };
    const res503 = await rep.syncOnce();
    expect(res503.failedCount).toBe(1);
    expect(res503.errorMessage).toBe('Sync GraphQL request failed with HTTP 503');
    expect(markFailedSpy).not.toHaveBeenCalled();
    expect(await devEnv.adapters.outbox!.countPending('ws_1')).toBe(1);
  });

  it('compacts repeated boardElement outbox entries into winning mutations and reports push progress', async () => {
    const devEnv = createInMemoryAdapters(BASE_TIME);
    seedMembership(devEnv.state, 'ws_1', 'u_1');

    for (let i = 0; i < 30; i += 1) {
      await devEnv.adapters.outbox!.append({
        workspaceId: 'ws_1',
        entityType: 'boardElement',
        entityId: `el_${i % 3}`,
        operation: 'upsert',
        payload: {
          id: `el_${i % 3}`,
          thoughtsBoardId: 'b_1',
          type: 'card',
          version: i + 1,
          versionNonce: i + 1,
        },
      });
    }
    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'document',
      entityId: 'doc_diff',
      operation: 'upsert',
      payload: { changes: [{ id: 'blk-1' }] },
    });
    await devEnv.adapters.outbox!.append({
      workspaceId: 'ws_1',
      entityType: 'document',
      entityId: 'doc_diff',
      operation: 'upsert',
      payload: { changes: [{ id: 'blk-2' }] },
    });

    const pendingBefore = await devEnv.adapters.outbox!.listPending('ws_1', 100);
    const plan = compactOutboxEntries(pendingBefore, 40);
    expect(plan.chunks).toHaveLength(1);
    expect(plan.chunks[0]?.mutations).toHaveLength(5);
    expect(
      plan.chunks[0]?.mutations
        .filter((m) => m.entityType === 'boardElement')
        .map((m) => [m.entityId, m.payload.version]),
    ).toEqual([
      ['el_0', 28],
      ['el_1', 29],
      ['el_2', 30],
    ]);

    const progressUpdates: Array<{ pushedCount: number; remainingInBatch: number }> = [];
    const remote: SyncRemoteTransport = {
      push: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        cursorSeq: 1,
        results: input.mutations.map((m, idx) => ({
          mutationId: m.mutationId,
          entityType: m.entityType,
          entityId: m.entityId,
          status: 'applied',
          resolution: 'applied',
          seq: idx + 1,
          serverVersion: 1,
          resolvedPayload: m.payload,
        })),
      }),
      pull: async (input) => ({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        changes: [],
        nextSeq: input.sinceSeq,
        hasMore: false,
      }),
    };

    const rep = new SyncReplicator({
      workspaceId: 'ws_1',
      deviceId: 'dev_compact',
      userId: 'u_1',
      outbox: devEnv.adapters.outbox!,
      unitOfWork: devEnv.adapters.unitOfWork,
      syncRepo: devEnv.adapters.repos.sync,
      remote,
      clock: devEnv.adapters.clock,
      onPushProgress: (p) => progressUpdates.push(p),
    });

    const res = await rep.syncOnce();
    expect(res.pushedCount).toBe(5);
    expect(progressUpdates).toEqual([{ pushedCount: 5, remainingInBatch: 0 }]);
    expect(await devEnv.adapters.outbox!.countPending('ws_1')).toBe(0);
  });
});
