import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  BoardType,
  CapabilityDeniedError,
  ForbiddenError,
  LogyxKernel,
  TicketPriority,
  UnauthorizedError,
  applySyncChangeToRepositories,
  createSyncPlugin,
  type ActorContext,
  type SyncPullResult,
  type SyncPushResult,
  type SyncStatusResult,
  type WorkspaceClaimResult,
  type WorkspaceClaimSnapshot,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

describe('core.sync plugin', () => {
  let env: ReturnType<typeof createInMemoryAdapters>;
  let kernel: LogyxKernel;

  const ownerActor: ActorContext = {
    userId: 'u_owner',
    activeOrganizationId: 'ws_1',
    mode: 'cloud',
  };
  const viewerActor: ActorContext = {
    userId: 'u_viewer',
    activeOrganizationId: 'ws_1',
    mode: 'cloud',
  };
  const outsiderActor: ActorContext = {
    userId: 'u_outsider',
    activeOrganizationId: 'ws_2',
    mode: 'cloud',
  };

  beforeEach(async () => {
    env = createInMemoryAdapters(BASE_TIME);
    env.state.organizations.set('ws_1', {
      id: 'ws_1',
      name: 'Cloud WS 1',
      slug: 'ws-1',
      logo: null,
      metadata: null,
      createdAt: BASE_TIME,
    });
    env.state.organizations.set('ws_2', {
      id: 'ws_2',
      name: 'Cloud WS 2',
      slug: 'ws-2',
      logo: null,
      metadata: null,
      createdAt: BASE_TIME,
    });
    env.state.members.set('ws_1:u_owner', {
      id: 'm1',
      organizationId: 'ws_1',
      userId: 'u_owner',
      role: 'owner',
      email: 'owner@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.members.set('ws_1:u_viewer', {
      id: 'm2',
      organizationId: 'ws_1',
      userId: 'u_viewer',
      role: 'viewer',
      email: 'viewer@logyx.dev',
      createdAt: BASE_TIME,
    });
    env.state.members.set('ws_2:u_outsider', {
      id: 'm3',
      organizationId: 'ws_2',
      userId: 'u_outsider',
      role: 'owner',
      email: 'outsider@logyx.dev',
      createdAt: BASE_TIME,
    });

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createSyncPlugin());
    await kernel.boot();
  });

  it('enforces workspace roles and persistence:sync capability guard', async () => {
    await expect(
      kernel.executeCommand(
        'sync.push',
        { workspaceId: 'ws_1', deviceId: 'dev_1', mutations: [] },
        viewerActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      kernel.executeQuery(
        'sync.pull',
        { workspaceId: 'ws_1', deviceId: 'dev_1', sinceSeq: 0 },
        outsiderActor,
      ),
    ).rejects.toThrow(UnauthorizedError);

    const guardKernel = new LogyxKernel(env.adapters);
    guardKernel.registerPlugin({
      id: 'unprivileged.sync',
      name: 'No Sync Cap',
      version: '1.0.0',
      permissions: [],
      setup(ctx) {
        expect(() => ctx.adapters.repos.sync).toThrow(CapabilityDeniedError);
        expect(() => ctx.adapters.repos.pluginRecords).toThrow(
          CapabilityDeniedError,
        );
      },
    });
    await guardKernel.boot();
  });

  it('pushes idempotently, merges block ops, resolves board/LWW conflicts, handles deletes, and publishes syncChangesAvailable', async () => {
    const first = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_a',
        mutations: [
          {
            mutationId: 'm_proj_1',
            entityType: 'project',
            entityId: 'proj_1',
            operation: 'upsert',
            payload: { name: 'Roadmap' },
          },
          {
            mutationId: 'm_doc_1',
            entityType: 'document',
            entityId: 'doc_1',
            operation: 'upsert',
            payload: {
              projectId: 'proj_1',
              name: 'Plan',
              content: [
                { id: 'b1', text: 'One' },
                { id: 'b2', text: 'Two' },
              ],
            },
          },
          {
            mutationId: 'm_board_1',
            entityType: 'thoughtsBoard',
            entityId: 'board_1',
            operation: 'upsert',
            payload: { projectId: 'proj_1', type: BoardType.TEAM },
          },
          {
            mutationId: 'm_el_1',
            entityType: 'boardElement',
            entityId: 'el_1',
            operation: 'upsert',
            payload: {
              thoughtsBoardId: 'board_1',
              type: 'card',
              index: 'a0',
              data: { text: 'Initial' },
              version: 2,
              versionNonce: 100,
              isDeleted: false,
            },
          },
        ],
      },
      ownerActor,
    );

    expect(first.cursorSeq).toBe(4);
    expect(first.results.every((r) => r.status === 'applied')).toBe(true);
    expect(
      env.state.publishedEvents.filter((e) => e.topic === 'syncChangesAvailable'),
    ).toHaveLength(1);

    const retry = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_a',
        mutations: [
          {
            mutationId: 'm_proj_1',
            entityType: 'project',
            entityId: 'proj_1',
            operation: 'upsert',
            payload: { name: 'Should dedupe' },
          },
        ],
      },
      ownerActor,
    );
    expect(retry.results[0]?.status).toBe('deduplicated');
    expect(retry.results[0]?.resolution).toBe('deduplicated');
    expect(retry.cursorSeq).toBe(4);
    expect(
      env.state.publishedEvents.filter((e) => e.topic === 'syncChangesAvailable'),
    ).toHaveLength(1);

    env.advanceTime(1000);
    const conflictPush = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_b',
        mutations: [
          {
            mutationId: 'm_doc_blocks',
            entityType: 'document',
            entityId: 'doc_1',
            operation: 'upsert',
            baseVersion: 0,
            payload: {
              changes: [{ id: 'b2', text: 'Two updated' }, { id: 'b3', text: 'Three' }],
            },
          },
          {
            mutationId: 'm_el_stale',
            entityType: 'boardElement',
            entityId: 'el_1',
            operation: 'upsert',
            payload: {
              thoughtsBoardId: 'board_1',
              type: 'card',
              index: 'a0',
              data: { text: 'Stale' },
              version: 1,
              versionNonce: 50,
              isDeleted: false,
            },
          },
          {
            mutationId: 'm_proj_stale',
            entityType: 'project',
            entityId: 'proj_1',
            operation: 'upsert',
            baseVersion: 0,
            clientUpdatedAt: '2025-12-31T00:00:00.000Z',
            payload: { name: 'Stale Rename' },
          },
        ],
      },
      ownerActor,
    );

    expect(conflictPush.results[0]?.resolution).toBe('merged_blocks');
    expect(conflictPush.results[1]?.resolution).toBe('server_wins_lww');
    expect(conflictPush.results[2]?.resolution).toBe('server_wins_lww');
    expect(env.state.projects.get('proj_1')?.name).toBe('Roadmap');
    expect(env.state.documents.get('doc_1')?.content).toEqual([
      { id: 'b1', text: 'One' },
      { id: 'b2', text: 'Two updated' },
      { id: 'b3', text: 'Three' },
    ]);

    env.advanceTime(1000);
    await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_b',
        mutations: [
          {
            mutationId: 'm_col_1',
            entityType: 'kanbanColumn',
            entityId: 'col_1',
            operation: 'upsert',
            payload: { projectId: 'proj_1', name: 'Todo', position: 0 },
          },
          {
            mutationId: 'm_ticket_1',
            entityType: 'kanbanTicket',
            entityId: 't_1',
            operation: 'upsert',
            payload: {
              projectId: 'proj_1',
              title: 'Ship Phase 3',
              status: 'col_1',
              priority: TicketPriority.HIGH,
            },
          },
          {
            mutationId: 'm_ticket_del',
            entityType: 'kanbanTicket',
            entityId: 't_1',
            operation: 'delete',
            baseVersion: 1,
            payload: { id: 't_1' },
          },
        ],
      },
      ownerActor,
    );
    expect(env.state.kanbanTickets.has('t_1')).toBe(false);

    const pulled = await kernel.executeQuery<SyncPullResult>(
      'sync.pull',
      { workspaceId: 'ws_1', deviceId: 'dev_viewer', sinceSeq: 0, limit: 3 },
      viewerActor,
    );
    expect(pulled.changes.map((c) => c.seq)).toEqual([1, 2, 3]);
    expect(pulled.hasMore).toBe(true);
    expect(pulled.nextSeq).toBe(3);

    const status = await kernel.executeQuery<SyncStatusResult>(
      'sync.status',
      { workspaceId: 'ws_1', deviceId: 'dev_viewer' },
      viewerActor,
    );
    expect(status.latestServerSeq).toBe(8);
    expect(status.deviceLastSeq).toBe(3);
  });

  it('prevents cross-workspace mutations inside applySyncChangeToRepositories', async () => {
    env.state.projects.set('proj_ws2', {
      id: 'proj_ws2',
      name: 'WS2 Secret',
      organizationId: 'ws_2',
      authorId: 'u_outsider',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });

    const applied = await applySyncChangeToRepositories(
      env.adapters.repos,
      'ws_1',
      'u_owner',
      {
        entityType: 'project',
        entityId: 'proj_ws2',
        operation: 'upsert',
        payload: { name: 'Hijacked' },
      },
    );
    expect(applied).toBe(false);
    expect(env.state.projects.get('proj_ws2')?.name).toBe('WS2 Secret');

    const deleted = await applySyncChangeToRepositories(
      env.adapters.repos,
      'ws_1',
      'u_owner',
      {
        entityType: 'project',
        entityId: 'proj_ws2',
        operation: 'delete',
        payload: {},
      },
    );
    expect(deleted).toBe(false);
    expect(env.state.projects.get('proj_ws2')?.deletedAt).toBeNull();
  });

  it('applies upsert, update, delete, and batch mutations across all entity types in applySyncChangeToRepositories', async () => {
    const repos = env.adapters.repos;
    const apply = (
      entityType: string,
      entityId: string,
      operation: 'upsert' | 'delete',
      payload: Record<string, unknown>,
      wsId = 'ws_1',
    ) =>
      applySyncChangeToRepositories(repos, wsId, 'u_owner', {
        entityType,
        entityId,
        operation,
        payload,
      });

    expect(await apply('project', 'p_ap', 'upsert', { name: 'Initial' })).toBe(true);
    expect(await apply('project', 'p_ap', 'upsert', { name: 'Renamed', position: 2 })).toBe(true);
    expect(await apply('project', 'p_ap', 'delete', {})).toBe(true);
    expect(env.state.projects.get('p_ap')?.deletedAt).not.toBeNull();
    expect(await apply('project', 'p_ap', 'upsert', { name: 'Restored', deletedAt: null })).toBe(true);
    expect(env.state.projects.get('p_ap')?.deletedAt).toBeNull();

    expect(await apply('folder', 'f_ap', 'upsert', { name: 'Docs', projectId: 'p_ap' })).toBe(true);
    expect(await apply('folder', 'f_ap', 'upsert', { name: 'Specs' })).toBe(true);
    expect(await apply('folder', 'f_ap', 'delete', {})).toBe(true);
    expect(await apply('folder', 'f_ap', 'upsert', { deletedAt: null })).toBe(true);
    expect(await apply('folder', 'f_ap', 'upsert', { name: 'Hijack' }, 'ws_2')).toBe(false);

    expect(await apply('document', 'd_ap', 'upsert', { name: 'Note', projectId: 'p_ap', content: [] })).toBe(true);
    expect(await apply('document', 'd_ap', 'upsert', { name: 'Note v2', isPublic: true, version: 2 })).toBe(true);
    expect(await apply('document', 'd_ap', 'delete', {})).toBe(true);
    expect(await apply('document', 'd_ap', 'upsert', { deletedAt: null })).toBe(true);
    expect(await apply('document', 'd_ap', 'upsert', { name: 'Hijack' }, 'ws_2')).toBe(false);

    expect(await apply('bookmark', 'bm_ap', 'upsert', { documentId: 'd_ap', userId: 'u_owner' })).toBe(true);
    expect(await apply('bookmark', 'bm_ap', 'upsert', { documentId: 'd_ap', userId: 'u_owner' })).toBe(true);
    expect(await apply('bookmark', 'bm_ap', 'delete', { documentId: 'd_ap', userId: 'u_owner' })).toBe(true);

    expect(await apply('thoughtsBoard', 'tb_ap', 'upsert', { projectId: 'p_ap', type: BoardType.TEAM })).toBe(true);
    expect(await apply('thoughtsBoard', 'tb_ap', 'upsert', { seq: 5, strings: [] })).toBe(true);
    expect(await apply('thoughtsBoard', 'tb_ap', 'delete', {})).toBe(false);
    expect(await apply('thoughtsBoard', 'tb_personal', 'upsert', { type: BoardType.PERSONAL, userId: 'u_owner' })).toBe(true);

    expect(await apply('thoughtBubble', 'bub_ap', 'upsert', { thoughtsBoardId: 'tb_ap', label: 'Cluster', positionX: 1, positionY: 2 })).toBe(true);
    expect(await apply('thoughtBubble', 'bub_ap', 'upsert', { label: 'Cluster 2' })).toBe(true);
    expect(await apply('fokera', 'fk_ap', 'upsert', { thoughtsBoardId: 'tb_ap', name: 'Idea', positionX: 3, positionY: 4, thoughtBubbleId: 'bub_ap' })).toBe(true);
    expect(await apply('fokera', 'fk_ap', 'upsert', { name: 'Idea 2', color: '#fff' })).toBe(true);
    expect(await apply('thoughtBubble', 'bub_ap', 'delete', { deleteFokeras: true })).toBe(true);
    expect(env.state.fokeras.has('fk_ap')).toBe(false);
    expect(await apply('fokera', 'fk_ap2', 'upsert', { thoughtsBoardId: 'tb_ap', name: 'Temp', positionX: 0, positionY: 0 })).toBe(true);
    expect(await apply('fokera', 'fk_ap2', 'delete', {})).toBe(true);

    expect(await apply('boardElement', 'tb_ap', 'upsert', {
      boardId: 'tb_ap',
      elements: [
        { id: 'be_1', type: 'card', index: 'a0', data: { text: 'One' }, version: 1, versionNonce: 1, seq: 1, isDeleted: false },
      ],
    })).toBe(true);
    expect(await apply('boardElement', 'be_1', 'upsert', { thoughtsBoardId: 'tb_ap', data: { text: 'Two' }, version: 2 })).toBe(true);
    expect(await apply('boardElement', 'be_1', 'delete', { thoughtsBoardId: 'tb_ap', version: 3 })).toBe(true);
    expect(env.state.boardElements.get('be_1')?.isDeleted).toBe(true);

    expect(await apply('kanbanColumn', 'col_done', 'upsert', { projectId: 'p_ap', name: 'Done', position: 1 })).toBe(true);
    expect(await apply('kanbanColumn', 'col_done', 'upsert', { color: '#0f0' })).toBe(true);
    expect(await apply('kanbanTicket', 't_done', 'upsert', { projectId: 'p_ap', title: 'Finished', status: 'col_done', priority: TicketPriority.LOW })).toBe(true);
    expect(await apply('kanbanTicket', 't_done', 'upsert', { title: 'Finished 2' })).toBe(true);
    expect(await apply('kanbanTicket', 'p_ap', 'delete', { projectId: 'p_ap', clearCompleted: true })).toBe(true);
    expect(env.state.kanbanTickets.has('t_done')).toBe(false);
    expect(await apply('kanbanColumn', 'col_done', 'delete', {})).toBe(true);

    expect(await apply('pluginRecord', 'p:ns:k', 'upsert', { value: { ok: true } })).toBe(true);
    expect(await apply('pluginRecord', 'p:ns:k', 'delete', {})).toBe(true);
    expect(await apply('unknownType', 'u_1', 'upsert', {})).toBe(false);
  });

  it('claims a local workspace snapshot idempotently and exports cloud snapshot', async () => {
    const snapshot: WorkspaceClaimSnapshot = {
      projects: [{ id: 'lp_1', name: 'Local Project', authorId: 'local_u', position: 0 }],
      folders: [
        { id: 'lf_child', name: 'Child', projectId: 'lp_1', parentId: 'lf_root', authorId: 'local_u' },
        { id: 'lf_root', name: 'Root', projectId: 'lp_1', parentId: null, authorId: 'local_u' },
      ],
      documents: [
        {
          id: 'ld_1',
          name: 'Local Note',
          projectId: 'lp_1',
          folderId: 'lf_child',
          authorId: 'local_u',
          content: [{ id: 'b1', text: 'hello' }],
        },
      ],
      bookmarks: [{ id: 'lb_1', documentId: 'ld_1', userId: 'local_u' }],
      thoughtsBoards: [{ id: 'ltb_1', type: BoardType.TEAM, projectId: 'lp_1', strings: [] }],
      thoughtBubbles: [
        { id: 'ltbb_child', thoughtsBoardId: 'ltb_1', label: 'Sub', positionX: 1, positionY: 1, thoughtBubbleId: 'ltbb_root' },
        { id: 'ltbb_root', thoughtsBoardId: 'ltb_1', label: 'Top', positionX: 0, positionY: 0 },
      ],
      fokeras: [{ id: 'lfk_1', thoughtsBoardId: 'ltb_1', name: 'Idea', positionX: 2, positionY: 3, thoughtBubbleId: 'ltbb_child' }],
      boardElements: [{ id: 'lbe_1', thoughtsBoardId: 'ltb_1', type: 'card', index: 'a0', data: { text: 'card' }, version: 1, versionNonce: 7, seq: 1, isDeleted: false, createdById: 'local_u' }],
      kanbanColumns: [{ id: 'lkc_1', name: 'Todo', projectId: 'lp_1', position: 0 }],
      kanbanTickets: [{ id: 'lkt_1', title: 'Migrate', projectId: 'lp_1', status: 'lkc_1', priority: TicketPriority.URGENT, authorId: 'local_u' }],
      pluginRecords: [{ pluginId: 'core.ext', namespace: 'ns', key: 'k1', value: { ok: true } }],
    };

    const claim1 = await kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      {
        localWorkspaceId: 'local_ws',
        cloudWorkspaceId: 'ws_1',
        localUserId: 'local_u',
        deviceId: 'laptop_1',
        snapshot,
      },
      ownerActor,
    );

    expect(claim1.cloudUserId).toBe('u_owner');
    expect(claim1.cursorSeq).toBe(13);
    expect(claim1.remappedCounts).toEqual({
      projects: 1,
      folders: 2,
      documents: 1,
      bookmarks: 1,
      thoughtsBoards: 1,
      thoughtBubbles: 2,
      fokeras: 1,
      boardElements: 1,
      kanbanColumns: 1,
      kanbanTickets: 1,
      pluginRecords: 1,
    });

    const exported = await kernel.executeQuery<WorkspaceClaimSnapshot>(
      'sync.exportWorkspaceSnapshot',
      { workspaceId: 'ws_1' },
      viewerActor,
    );
    expect(exported.projects).toHaveLength(1);
    expect(exported.folders).toHaveLength(2);
    expect(exported.documents).toHaveLength(1);
    expect(exported.thoughtsBoards).toHaveLength(1);
    expect(exported.thoughtBubbles).toHaveLength(2);
    expect(exported.fokeras).toHaveLength(1);
    expect(exported.boardElements).toHaveLength(1);
    expect(exported.kanbanColumns).toHaveLength(1);
    expect(exported.kanbanTickets).toHaveLength(1);
    expect(exported.pluginRecords).toHaveLength(1);

    const claim2 = await kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      {
        localWorkspaceId: 'local_ws',
        cloudWorkspaceId: 'ws_1',
        localUserId: 'local_u',
        deviceId: 'laptop_1',
        snapshot,
      },
      ownerActor,
    );
    expect(claim2.cursorSeq).toBe(13);
    expect(claim2.remappedCounts).toEqual({});
    expect(env.state.projects.size).toBe(1);
    expect(env.state.documents.size).toBe(1);
  });

  it('enforces authenticated actor.userId on sync.push instead of trusting payload authorId', async () => {
    const pushRes = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'desktop_1',
        mutations: [
          {
            mutationId: 'm_proj_local',
            entityType: 'project',
            entityId: 'proj_from_desktop',
            operation: 'upsert',
            payload: {
              id: 'proj_from_desktop',
              name: 'Desktop Project',
              authorId: 'local_owner',
            },
          },
        ],
      },
      ownerActor,
    );

    expect(pushRes.results[0]?.status).toBe('applied');
    expect(env.state.projects.get('proj_from_desktop')?.authorId).toBe(
      'u_owner',
    );
  });
});
