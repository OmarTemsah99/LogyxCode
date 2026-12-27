import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BoardType,
  CapabilityDeniedError,
  ForbiddenError,
  LogyxKernel,
  TicketPriority,
  UnauthorizedError,
  UploadContext,
  UploadType,
  applySyncChangeToRepositories,
  createSyncPlugin,
  importWorkspaceSnapshotToRepositories,
  type ActorContext,
  type CryptoPort,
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

  it('decrypts docs and boardElements on exportWorkspaceSnapshot, excludes desktop.runtime records, and re-encrypts on importWorkspaceSnapshotToRepositories', async () => {
    const tagCrypto = (prefix: string): CryptoPort => ({
      encryptJson: async (_scope, _scopeId, _field, value) => ({
        __enc: prefix,
        value,
      }),
      decryptJson: async <T>(_scope: string, _scopeId: string, _field: string, value: unknown) => {
        if (value && typeof value === 'object' && '__enc' in value) {
          return (value as { value: T }).value;
        }
        return value as T;
      },
      encryptText: async (_scope, _scopeId, _field, value) => `${prefix}:${value}`,
      decryptText: async (_scope, _scopeId, _field, value) =>
        value.startsWith(`${prefix}:`) ? value.slice(prefix.length + 1) : value,
    });

    const cloudCrypto = tagCrypto('cloud');
    const localCrypto = tagCrypto('local');

    const cloudEnv = createInMemoryAdapters(BASE_TIME);
    cloudEnv.adapters = { ...cloudEnv.adapters, crypto: cloudCrypto };
    cloudEnv.state.organizations.set('ws_cloud', {
      id: 'ws_cloud',
      name: 'Cloud WS',
      slug: 'cloud-ws',
      logo: null,
      metadata: null,
      createdAt: BASE_TIME,
    });
    cloudEnv.state.members.set('ws_cloud:u_owner', {
      id: 'm_cloud',
      organizationId: 'ws_cloud',
      userId: 'u_owner',
      role: 'owner',
      email: 'owner@cloud.dev',
      createdAt: BASE_TIME,
    });
    cloudEnv.state.projects.set('p_cloud', {
      id: 'p_cloud',
      name: 'Cloud Project',
      organizationId: 'ws_cloud',
      authorId: 'u_cloud_author',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    cloudEnv.state.folders.set('f_child', {
      id: 'f_child',
      name: 'Child Folder',
      projectId: 'p_cloud',
      parentId: 'f_root',
      authorId: 'u_cloud_author',
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    cloudEnv.state.folders.set('f_root', {
      id: 'f_root',
      name: 'Root Folder',
      projectId: 'p_cloud',
      parentId: null,
      authorId: 'u_cloud_author',
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    cloudEnv.state.documents.set('d_cloud', {
      id: 'd_cloud',
      sid: 1,
      name: 'Encrypted Doc',
      content: { __enc: 'cloud', value: [{ id: 'b1', text: 'secret' }] },
      rawContent: 'cloud:secret markdown',
      authorId: 'u_cloud_author',
      projectId: 'p_cloud',
      folderId: 'f_child',
      isPublic: false,
      shareToken: null,
      version: 1,
      updatedBy: 'u_cloud_author',
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    cloudEnv.state.thoughtsBoards.set('tb_cloud', {
      id: 'tb_cloud',
      type: BoardType.TEAM,
      projectId: 'p_cloud',
      userId: null,
      isPublic: false,
      shareToken: null,
      strings: null,
      seq: 1,
      engineVersion: 2,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    cloudEnv.state.boardElements.set('be_cloud', {
      id: 'be_cloud',
      thoughtsBoardId: 'tb_cloud',
      type: 'card',
      parentId: null,
      index: 'a0',
      data: { __enc: 'cloud', value: { title: 'Board Secret' } },
      version: 1,
      versionNonce: 1,
      seq: 1,
      isDeleted: false,
      createdById: 'u_cloud_author',
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    await cloudEnv.adapters.repos.pluginRecords.upsert({
      workspaceId: 'ws_cloud',
      pluginId: 'desktop.runtime',
      namespace: 'desktop:sync-config',
      key: 'state',
      value: { serverUrl: 'http://ignored' },
    });
    await cloudEnv.adapters.repos.pluginRecords.upsert({
      workspaceId: 'ws_cloud',
      pluginId: 'my.plugin',
      namespace: 'prefs',
      key: 'theme',
      value: { dark: true },
    });

    const cloudKernel = new LogyxKernel(cloudEnv.adapters);
    cloudKernel.registerPlugin(createSyncPlugin());
    await cloudKernel.boot();

    const exported = await cloudKernel.executeQuery<WorkspaceClaimSnapshot>(
      'sync.exportWorkspaceSnapshot',
      { workspaceId: 'ws_cloud' },
      { userId: 'u_owner', activeOrganizationId: 'ws_cloud', mode: 'cloud' },
    );

    expect(exported.documents?.[0]?.rawContent).toBe('secret markdown');
    expect(exported.documents?.[0]?.content).toEqual([{ id: 'b1', text: 'secret' }]);
    expect(exported.boardElements?.[0]?.data).toEqual({ title: 'Board Secret' });
    expect(exported.pluginRecords).toHaveLength(1);
    expect(exported.pluginRecords?.[0]?.pluginId).toBe('my.plugin');

    const localEnv = createInMemoryAdapters(BASE_TIME);
    localEnv.state.organizations.set('local_ws', {
      id: 'local_ws',
      name: 'Local WS',
      slug: 'local-ws',
      logo: null,
      metadata: null,
      createdAt: BASE_TIME,
    });

    const importedCount = await importWorkspaceSnapshotToRepositories(
      localEnv.adapters.repos,
      'local_ws',
      'local_owner',
      exported,
      { ensureMissingUsers: true, crypto: localCrypto },
    );
    expect(importedCount).toBe(7);
    expect(localEnv.state.documents.get('d_cloud')?.rawContent).toBe(
      'local:secret markdown',
    );
    expect(localEnv.state.documents.get('d_cloud')?.content).toEqual({
      __enc: 'local',
      value: [{ id: 'b1', text: 'secret' }],
    });
    expect(localEnv.state.boardElements.get('be_cloud')?.data).toEqual({
      __enc: 'local',
      value: { title: 'Board Secret' },
    });
    expect(localEnv.state.users.get('u_cloud_author')?.name).toBe(
      'Synced Collaborator',
    );
  });

  it('syncs, resolves URLs, exports, deduplicates, and claims uploads and ticketAttachments', async () => {
    await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_a',
        mutations: [
          {
            mutationId: 'm_up_proj',
            entityType: 'project',
            entityId: 'p_media',
            operation: 'upsert',
            payload: { name: 'Media Project' },
          },
          {
            mutationId: 'm_up_doc',
            entityType: 'document',
            entityId: 'd_media',
            operation: 'upsert',
            payload: { projectId: 'p_media', name: 'Gallery', content: [] },
          },
          {
            mutationId: 'm_up_col',
            entityType: 'kanbanColumn',
            entityId: 'c_media',
            operation: 'upsert',
            payload: { projectId: 'p_media', name: 'Todo', position: 0 },
          },
          {
            mutationId: 'm_up_ticket',
            entityType: 'kanbanTicket',
            entityId: 't_media',
            operation: 'upsert',
            payload: { projectId: 'p_media', title: 'Attach Asset', status: 'c_media' },
          },
        ],
      },
      ownerActor,
    );

    const pushUploads = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_a',
        mutations: [
          {
            mutationId: 'm_upload_1',
            entityType: 'upload',
            entityId: 'up_1',
            operation: 'upsert',
            payload: {
              key: 'u_owner/photo.jpg',
              url: 'logyx-blob://attachments/u_owner/photo.jpg',
              filename: 'photo.jpg',
              mimeType: 'image/jpeg',
              size: 512,
              type: UploadType.IMAGE,
              context: UploadContext.DOCUMENT_ATTACHMENT,
              projectId: 'p_media',
            },
          },
          {
            mutationId: 'm_upload_2',
            entityType: 'upload',
            entityId: 'up_2',
            operation: 'upsert',
            payload: {
              key: 'u_owner/inline.png',
              url: '',
              filename: 'inline.png',
              mimeType: 'image/png',
              size: 256,
              type: UploadType.IMAGE,
              context: UploadContext.EDITOR_INLINE,
              documentId: 'd_media',
            },
          },
          {
            mutationId: 'm_upload_ticket',
            entityType: 'upload',
            entityId: 'up_3',
            operation: 'upsert',
            payload: {
              key: 'u_owner/spec.png',
              url: 'https://cdn.test/spec.png',
              filename: 'spec.png',
              mimeType: 'image/png',
              size: 128,
              type: UploadType.IMAGE,
              context: UploadContext.TICKET_ATTACHMENT,
              projectId: 'p_media',
            },
          },
          {
            mutationId: 'm_att_link',
            entityType: 'ticketAttachment',
            entityId: 't_media:up_3',
            operation: 'upsert',
            payload: { ticketId: 't_media', uploadId: 'up_3' },
          },
          {
            mutationId: 'm_att_link_dup',
            entityType: 'ticketAttachment',
            entityId: 't_media:up_3',
            operation: 'upsert',
            payload: { ticketId: 't_media', uploadId: 'up_3' },
          },
        ],
      },
      ownerActor,
    );

    const resolvedPhotoUrl = String(pushUploads.results[0]?.resolvedPayload?.url);
    expect(resolvedPhotoUrl).not.toContain('logyx-blob://');
    expect(resolvedPhotoUrl).toContain('attachments/u_owner/photo.jpg');
    const resolvedInlineUrl = String(pushUploads.results[1]?.resolvedPayload?.url);
    expect(resolvedInlineUrl).toContain('editor-uploads/u_owner/inline.png');
    expect(env.state.uploads.get('up_2')?.projectId).toBe('p_media');

    const exported = await kernel.executeQuery<WorkspaceClaimSnapshot>(
      'sync.exportWorkspaceSnapshot',
      { workspaceId: 'ws_1' },
      viewerActor,
    );
    expect(exported.uploads?.map((u) => u.id).sort()).toEqual(['up_1', 'up_2', 'up_3']);
    expect(exported.ticketAttachments).toHaveLength(1);
    expect(exported.ticketAttachments?.[0]).toMatchObject({
      ticketId: 't_media',
      uploadId: 'up_3',
    });

    // Delete & restore upload
    expect(
      await applySyncChangeToRepositories(env.adapters.repos, 'ws_1', 'u_owner', {
        entityType: 'upload',
        entityId: 'up_1',
        operation: 'delete',
        payload: { id: 'up_1' },
      }),
    ).toBe(true);
    expect(env.state.uploads.get('up_1')?.deletedAt).not.toBeNull();
    expect(
      await applySyncChangeToRepositories(env.adapters.repos, 'ws_1', 'u_owner', {
        entityType: 'upload',
        entityId: 'up_1',
        operation: 'upsert',
        payload: { id: 'up_1', filename: 'photo-renamed.jpg', deletedAt: null },
      }),
    ).toBe(true);
    expect(env.state.uploads.get('up_1')?.deletedAt).toBeNull();
    expect(env.state.uploads.get('up_1')?.filename).toBe('photo-renamed.jpg');

    // Cross-workspace upload rejection
    expect(
      await applySyncChangeToRepositories(env.adapters.repos, 'ws_2', 'u_outsider', {
        entityType: 'upload',
        entityId: 'up_1',
        operation: 'upsert',
        payload: { id: 'up_1', filename: 'hijacked.jpg' },
      }),
    ).toBe(false);

    // Claim uploads & ticketAttachments into ws_2
    const claimRes = await kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      {
        localWorkspaceId: 'local_ws',
        cloudWorkspaceId: 'ws_2',
        localUserId: 'local_u',
        deviceId: 'laptop_2',
        snapshot: {
          projects: [{ id: 'lp_m', name: 'Claim Media', authorId: 'local_u', position: 0 }],
          uploads: [
            {
              id: 'lup_1',
              key: 'local_u/shot.png',
              url: 'logyx-blob://attachments/local_u/shot.png',
              filename: 'shot.png',
              mimeType: 'image/png',
              size: 42,
              type: UploadType.IMAGE,
              context: UploadContext.TICKET_ATTACHMENT,
              projectId: 'lp_m',
              uploadedBy: 'local_u',
            },
          ],
          kanbanColumns: [{ id: 'lkc_m', name: 'Todo', projectId: 'lp_m', position: 0 }],
          kanbanTickets: [{ id: 'lkt_m', title: 'Ticket', projectId: 'lp_m', status: 'lkc_m', authorId: 'local_u' }],
          ticketAttachments: [{ ticketId: 'lkt_m', uploadId: 'lup_1' }],
        },
      },
      outsiderActor,
    );
    expect(claimRes.remappedCounts.uploads).toBe(1);
    expect(claimRes.remappedCounts.ticketAttachments).toBe(1);
  });

  it('applies documentLink, ticketComment, ticketDocumentLink, ticketFokeraLink, and ticketWatcher changes', async () => {
    env.state.users.set('u_owner', {
      id: 'u_owner',
      name: 'Owner',
      email: 'owner@logyx.dev',
      emailVerified: true,
      image: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    env.state.projects.set('proj_links', {
      id: 'proj_links',
      name: 'Links Project',
      organizationId: 'ws_1',
      authorId: 'u_owner',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    env.state.documents.set('doc_src', {
      id: 'doc_src',
      sid: 1,
      name: 'Source Doc',
      content: [],
      rawContent: '',
      authorId: 'u_owner',
      projectId: 'proj_links',
      folderId: null,
      isPublic: false,
      shareToken: null,
      version: 1,
      updatedBy: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    env.state.documents.set('doc_dst', {
      id: 'doc_dst',
      sid: 2,
      name: 'Target Doc',
      content: [],
      rawContent: '',
      authorId: 'u_owner',
      projectId: 'proj_links',
      folderId: null,
      isPublic: false,
      shareToken: null,
      version: 1,
      updatedBy: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    env.state.thoughtsBoards.set('tb_links', {
      id: 'tb_links',
      type: BoardType.TEAM,
      projectId: 'proj_links',
      userId: null,
      isPublic: false,
      shareToken: null,
      engineVersion: 2,
      seq: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    env.state.fokeras.set('fok_1', {
      id: 'fok_1',
      thoughtsBoardId: 'tb_links',
      elementId: 'el_fok_1',
      name: 'Fokera One',
      content: {},
      positionX: 0,
      positionY: 0,
      width: 200,
      height: 150,
      color: null,
      thoughtBubbleId: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    env.state.kanbanTickets.set('tkt_1', {
      id: 'tkt_1',
      title: 'Linked Ticket',
      description: null,
      status: 'todo',
      priority: TicketPriority.MEDIUM,
      position: 0,
      projectId: 'proj_links',
      authorId: 'u_owner',
      dueDate: null,
      completedAt: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });

    const boardOpsEvents: unknown[] = [];
    env.adapters.events.subscribe('boardOps', (payload) => {
      boardOpsEvents.push(payload);
    });

    const listByBoardSpy = jest.spyOn(env.adapters.repos.boardElements, 'listByBoard');

    await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_links',
        mutations: [
          {
            mutationId: 'm_dl_1',
            entityType: 'documentLink',
            entityId: 'doc_src',
            operation: 'upsert',
            payload: { sourceId: 'doc_src', projectId: 'proj_links', targetIds: ['doc_dst'] },
          },
          {
            mutationId: 'm_tc_1',
            entityType: 'ticketComment',
            entityId: 'cmt_1',
            operation: 'upsert',
            payload: { ticketId: 'tkt_1', authorId: 'u_owner', content: 'Hello from desktop' },
          },
          {
            mutationId: 'm_tdl_1',
            entityType: 'ticketDocumentLink',
            entityId: 'tkt_1:doc_src',
            operation: 'upsert',
            payload: { ticketId: 'tkt_1', documentId: 'doc_src' },
          },
          {
            mutationId: 'm_tfl_1',
            entityType: 'ticketFokeraLink',
            entityId: 'tkt_1:fok_1',
            operation: 'upsert',
            payload: { ticketId: 'tkt_1', fokeraId: 'fok_1' },
          },
          {
            mutationId: 'm_tw_1',
            entityType: 'ticketWatcher',
            entityId: 'tkt_1:u_owner',
            operation: 'upsert',
            payload: { ticketId: 'tkt_1', userId: 'u_owner', watching: true },
          },
          ...Array.from({ length: 5 }, (_, idx) => ({
            mutationId: `m_be_${idx}`,
            entityType: 'boardElement',
            entityId: `el_${idx}`,
            operation: 'upsert' as const,
            payload: {
              id: `el_${idx}`,
              thoughtsBoardId: 'tb_links',
              type: 'card',
              index: `a${idx}`,
              data: { title: `Card ${idx}` },
              version: 1,
              versionNonce: idx,
              seq: idx + 1,
              isDeleted: false,
            },
          })),
        ],
      },
      ownerActor,
    );

    expect(await env.adapters.repos.documents.listLinksBySource('doc_src')).toHaveLength(1);
    expect(await env.adapters.repos.ticketCollaboration.findCommentById('cmt_1')).toMatchObject({
      ticketId: 'tkt_1',
      content: 'Hello from desktop',
    });
    expect(await env.adapters.repos.ticketCollaboration.findWatcherUserIds('tkt_1')).toEqual([
      'u_owner',
    ]);
    // Board elements loaded ONCE across 5 mutations in the same transaction
    expect(listByBoardSpy).toHaveBeenCalledTimes(1);
    // Live Web boardOps event published once with all 5 elements
    expect(boardOpsEvents).toHaveLength(1);
    const firstBoardOps = boardOpsEvents[0] as {
      boardOps: { boardId: string; elements: Array<{ id: string }> };
    };
    expect(firstBoardOps.boardOps.boardId).toBe('tb_links');
    expect(firstBoardOps.boardOps.elements).toHaveLength(5);

    const deleteTimestamp = new Date(BASE_TIME.getTime() + 10_000).toISOString();
    // Delete paths clean up links, comment, and watcher
    await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_links',
        mutations: [
          {
            mutationId: 'm_dl_del',
            entityType: 'documentLink',
            entityId: 'doc_src',
            operation: 'delete',
            clientUpdatedAt: deleteTimestamp,
            payload: { sourceId: 'doc_src', projectId: 'proj_links' },
          },
          {
            mutationId: 'm_tc_del',
            entityType: 'ticketComment',
            entityId: 'cmt_1',
            operation: 'delete',
            clientUpdatedAt: deleteTimestamp,
            payload: { id: 'cmt_1' },
          },
          {
            mutationId: 'm_tdl_del',
            entityType: 'ticketDocumentLink',
            entityId: 'tkt_1:doc_src',
            operation: 'delete',
            clientUpdatedAt: deleteTimestamp,
            payload: { ticketId: 'tkt_1', documentId: 'doc_src' },
          },
          {
            mutationId: 'm_tfl_del',
            entityType: 'ticketFokeraLink',
            entityId: 'tkt_1:fok_1',
            operation: 'delete',
            clientUpdatedAt: deleteTimestamp,
            payload: { ticketId: 'tkt_1', fokeraId: 'fok_1' },
          },
          {
            mutationId: 'm_tw_del',
            entityType: 'ticketWatcher',
            entityId: 'tkt_1:u_owner',
            operation: 'delete',
            clientUpdatedAt: deleteTimestamp,
            payload: { ticketId: 'tkt_1', userId: 'u_owner', watching: false },
          },
        ],
      },
      ownerActor,
    );

    expect(await env.adapters.repos.documents.listLinksBySource('doc_src')).toHaveLength(0);
    expect(await env.adapters.repos.ticketCollaboration.findCommentById('cmt_1')).toBeNull();
    expect(await env.adapters.repos.ticketCollaboration.findWatcherUserIds('tkt_1')).toEqual([]);
  });

  it('applies offline create and follow-up update from the same device even when server clock is ahead', async () => {
    env.state.users.set('u_owner', {
      id: 'u_owner',
      name: 'Owner',
      email: 'owner@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });

    await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_desktop',
        mutations: [
          {
            mutationId: 'm_offline_proj',
            entityType: 'project',
            entityId: 'proj_offline',
            operation: 'upsert',
            payload: { name: 'Offline Project' },
          },
        ],
      },
      ownerActor,
    );

    const t0 = new Date('2026-01-01T10:00:00.000Z').toISOString();
    const t0Plus400ms = new Date('2026-01-01T10:00:00.400Z').toISOString();
    // Server receives both mutations 20 minutes after the client authored them offline.
    env.advanceTime(20 * 60 * 1000);

    const pushResult = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_desktop',
        mutations: [
          {
            mutationId: 'm_doc_create',
            entityType: 'document',
            entityId: 'doc_offline_lww',
            operation: 'upsert',
            clientUpdatedAt: t0,
            payload: {
              projectId: 'proj_offline',
              name: 'Release Notes',
              rawContent: 'Drafting...',
              content: [{ id: 'b1', type: 'paragraph', content: [{ type: 'text', text: 'Drafting...' }] }],
              updatedAt: t0,
            },
          },
          {
            mutationId: 'm_doc_update',
            entityType: 'document',
            entityId: 'doc_offline_lww',
            operation: 'upsert',
            clientUpdatedAt: t0Plus400ms,
            payload: {
              projectId: 'proj_offline',
              name: 'Release Notes',
              rawContent: 'Full content',
              content: [{ id: 'b1', type: 'paragraph', content: [{ type: 'text', text: 'Full content' }] }],
              updatedAt: t0Plus400ms,
            },
          },
        ],
      },
      ownerActor,
    );

    expect(pushResult.results[0]?.status).toBe('applied');
    expect(pushResult.results[1]?.resolution).toBe('client_wins_lww');
    const saved = await env.adapters.repos.documents.findById('doc_offline_lww');
    expect(saved?.rawContent).toBe('Full content');
  });

  it('claims boardElements before fokeras, remaps Fokera.elementId, and re-links idempotently without duplicate elementId errors', async () => {
    const claimRes = await kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      {
        localWorkspaceId: 'local_ws',
        cloudWorkspaceId: 'ws_1',
        localUserId: 'local_u',
        deviceId: 'laptop_fokera_1',
        snapshot: {
          projects: [
            { id: 'lp_fok', name: 'Board Claim', authorId: 'unknown_local_user', position: 0 },
          ],
          thoughtsBoards: [
            { id: 'ltb_fok', type: BoardType.TEAM, projectId: 'lp_fok', seq: 1, engineVersion: 2 },
          ],
          boardElements: [
            {
              id: 'lbe_card_1',
              thoughtsBoardId: 'ltb_fok',
              type: 'card',
              index: 'a0',
              data: { title: 'Canvas Card' },
              version: 1,
              versionNonce: 1,
              seq: 1,
              isDeleted: false,
              createdById: 'unknown_local_user',
            },
          ],
          fokeras: [
            {
              id: 'lfok_card_1',
              thoughtsBoardId: 'ltb_fok',
              elementId: 'lbe_card_1',
              name: 'Canvas Card',
              content: 'hello',
              positionX: 10,
              positionY: 20,
              width: 300,
              height: 200,
            },
          ],
        },
      },
      ownerActor,
    );

    expect(claimRes.remappedCounts.boardElements).toBe(1);
    expect(claimRes.remappedCounts.fokeras).toBe(1);

    const cloudProjects = Array.from(env.state.projects.values()).filter(
      (p) => p.organizationId === 'ws_1' && p.name === 'Board Claim',
    );
    expect(cloudProjects).toHaveLength(1);
    expect(cloudProjects[0]?.authorId).toBe('u_owner');
    const cloudProjectId = cloudProjects[0]!.id;

    const cloudBoard = await env.adapters.repos.thoughtsBoards.findByProjectId(cloudProjectId);
    expect(cloudBoard).not.toBeNull();
    const cloudElements = await env.adapters.repos.boardElements.listByBoard(cloudBoard!.id);
    expect(cloudElements).toHaveLength(1);
    const cloudElementId = cloudElements[0]!.id;
    expect(cloudElementId).not.toBe('lbe_card_1');

    const cloudFokeras = await env.adapters.repos.fokeras.listByBoard(cloudBoard!.id);
    expect(cloudFokeras).toHaveLength(1);
    expect(cloudFokeras[0]?.elementId).toBe(cloudElementId);
    const existingCloudFokeraId = cloudFokeras[0]!.id;

    // Re-link from a second device carrying the already-synced cloud IDs
    const relinkRes = await kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      {
        localWorkspaceId: 'local_ws_2',
        cloudWorkspaceId: 'ws_1',
        localUserId: 'local_u_2',
        deviceId: 'laptop_fokera_2',
        snapshot: {
          projects: [
            { id: cloudProjectId, name: 'Board Claim', authorId: 'u_owner', position: 0 },
          ],
          thoughtsBoards: [
            { id: cloudBoard!.id, type: BoardType.TEAM, projectId: cloudProjectId, seq: 1, engineVersion: 2 },
          ],
          boardElements: [
            {
              id: cloudElementId,
              thoughtsBoardId: cloudBoard!.id,
              type: 'card',
              index: 'a0',
              data: { title: 'Canvas Card' },
              version: 1,
              versionNonce: 1,
              seq: 1,
              isDeleted: false,
              createdById: 'u_owner',
            },
          ],
          fokeras: [
            {
              id: existingCloudFokeraId,
              thoughtsBoardId: cloudBoard!.id,
              elementId: cloudElementId,
              name: 'Canvas Card',
              content: 'hello',
              positionX: 10,
              positionY: 20,
              width: 300,
              height: 200,
            },
            {
              // Different Fokera ID pointing at the SAME elementId on the same board
              id: 'mismatched_fok_id',
              thoughtsBoardId: cloudBoard!.id,
              elementId: cloudElementId,
              name: 'Canvas Card Duplicate',
              content: 'hello 2',
              positionX: 10,
              positionY: 20,
              width: 300,
              height: 200,
            },
          ],
        },
      },
      ownerActor,
    );

    expect(relinkRes.remappedCounts.projects ?? 0).toBe(0);
    expect(relinkRes.remappedCounts.boardElements ?? 0).toBe(0);
    expect(relinkRes.remappedCounts.fokeras ?? 0).toBe(0);
    expect(await env.adapters.repos.fokeras.listByBoard(cloudBoard!.id)).toHaveLength(1);
    expect(
      Array.from(env.state.projects.values()).filter(
        (p) => p.organizationId === 'ws_1' && p.name === 'Board Claim',
      ),
    ).toHaveLength(1);
  });

  it('updates existing fokera by elementId in sync.push instead of failing on duplicate elementId', async () => {
    env.state.projects.set('proj_fok_sync', {
      id: 'proj_fok_sync',
      name: 'Fokera Sync',
      organizationId: 'ws_1',
      authorId: 'u_owner',
      position: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      deletedAt: null,
    });
    env.state.thoughtsBoards.set('tb_fok_sync', {
      id: 'tb_fok_sync',
      type: BoardType.TEAM,
      projectId: 'proj_fok_sync',
      userId: null,
      isPublic: false,
      shareToken: null,
      strings: null,
      seq: 1,
      engineVersion: 2,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    env.state.fokeras.set('fok_existing', {
      id: 'fok_existing',
      thoughtsBoardId: 'tb_fok_sync',
      elementId: 'shared_el_1',
      name: 'Original Title',
      content: 'old',
      positionX: 0,
      positionY: 0,
      width: 200,
      height: 150,
      color: null,
      thoughtBubbleId: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });

    const pushRes = await kernel.executeCommand<SyncPushResult>(
      'sync.push',
      {
        workspaceId: 'ws_1',
        deviceId: 'dev_fok',
        mutations: [
          {
            mutationId: 'm_fok_dup_el',
            entityType: 'fokera',
            entityId: 'fok_other_id',
            operation: 'upsert',
            payload: {
              id: 'fok_other_id',
              thoughtsBoardId: 'tb_fok_sync',
              elementId: 'shared_el_1',
              name: 'Updated Title',
              content: 'new',
              positionX: 50,
              positionY: 60,
            },
          },
        ],
      },
      ownerActor,
    );

    expect(pushRes.results[0]?.status).toBe('applied');
    const boardFokeras = await env.adapters.repos.fokeras.listByBoard('tb_fok_sync');
    expect(boardFokeras).toHaveLength(1);
    expect(boardFokeras[0]?.id).toBe('fok_existing');
    expect(boardFokeras[0]?.name).toBe('Updated Title');
    expect(boardFokeras[0]?.content).toBe('new');
    expect(boardFokeras[0]?.elementId).toBe('shared_el_1');
  });

  it('rejects stale boardElement upsert and delete mutations in applySyncChangeToRepositories', async () => {
    const repos = env.adapters.repos;
    await repos.thoughtsBoards.create({
      id: 'tb_lww_sync',
      projectId: 'p_1',
      type: BoardType.TEAM,
      engineVersion: 2,
    });
    await repos.boardElements.create({
      id: 'el_lww_1',
      thoughtsBoardId: 'tb_lww_sync',
      type: 'card',
      parentId: null,
      index: 'a0',
      data: { x: 250, y: 300, title: 'Fresh' },
      version: 5,
      versionNonce: 100,
      seq: 5,
      isDeleted: false,
      createdById: 'u_owner',
    });

    const staleUpsert = await applySyncChangeToRepositories(repos, 'ws_1', 'u_owner', {
      entityType: 'boardElement',
      entityId: 'el_lww_1',
      operation: 'upsert',
      payload: {
        thoughtsBoardId: 'tb_lww_sync',
        type: 'card',
        index: 'a0',
        data: { x: 10, y: 10, title: 'Stale' },
        version: 4,
        versionNonce: 1,
        isDeleted: false,
      },
    });
    expect(staleUpsert).toBe(false);

    const staleDelete = await applySyncChangeToRepositories(repos, 'ws_1', 'u_owner', {
      entityType: 'boardElement',
      entityId: 'el_lww_1',
      operation: 'delete',
      payload: {
        thoughtsBoardId: 'tb_lww_sync',
        version: 5,
        versionNonce: 500,
      },
    });
    expect(staleDelete).toBe(false);

    const stored = await repos.boardElements.listByBoard('tb_lww_sync');
    expect(stored[0]?.version).toBe(5);
    expect(stored[0]?.isDeleted).toBe(false);
    expect(stored[0]?.data).toMatchObject({ x: 250, y: 300, title: 'Fresh' });
  });

  it('decrypts and field-clock merges concurrent boardElement updates in applySyncChangeToRepositories', async () => {
    const repos = env.adapters.repos;
    const crypto: CryptoPort = {
      encryptJson: async (_scope, _scopeId, _field, value) => ({
        __enc: true,
        payload: value,
      }),
      decryptJson: async <T>(
        _scope: 'org' | 'user',
        _scopeId: string,
        _field: string,
        value: unknown,
      ) =>
        value && typeof value === 'object' && '__enc' in value
          ? (value as { payload: T }).payload
          : (value as T),
      encryptText: async (_s, _id, _f, v) => v,
      decryptText: async (_s, _id, _f, v) => v,
    };

    await repos.projects.create({
      id: 'p_clock',
      name: 'Clock Project',
      authorId: 'u_owner',
      organizationId: 'ws_1',
      position: 0,
    });
    await repos.thoughtsBoards.create({
      id: 'tb_clock_sync',
      projectId: 'p_clock',
      type: BoardType.TEAM,
      engineVersion: 2,
    });
    await repos.boardElements.create({
      id: 'el_clock_1',
      thoughtsBoardId: 'tb_clock_sync',
      type: 'card',
      parentId: null,
      index: 'a0',
      data: {
        __enc: true,
        payload: {
          x: 200,
          y: 150,
          title: 'Original',
          style: { fill: '#111111' },
          _fieldClocks: { geom: 2000, text: 1000, style: 1000 },
        },
      },
      version: 2,
      versionNonce: 50,
      seq: 2,
      isDeleted: false,
      createdById: 'u_owner',
    });

    const applied = await applySyncChangeToRepositories(
      repos,
      'ws_1',
      'u_owner',
      {
        entityType: 'boardElement',
        entityId: 'el_clock_1',
        operation: 'upsert',
        payload: {
          thoughtsBoardId: 'tb_clock_sync',
          type: 'card',
          index: 'a0',
          data: {
            x: 10,
            y: 10,
            title: 'Desktop Text',
            style: { fill: '#10b981' },
            _fieldClocks: { geom: 1000, text: 3000, style: 3000 },
          },
          version: 2,
          versionNonce: 99,
          isDeleted: false,
        },
      },
      { crypto },
    );

    expect(applied).toBe(true);
    const stored = await repos.boardElements.listByBoard('tb_clock_sync');
    expect(stored[0]?.version).toBe(3);
    expect(stored[0]?.data).toMatchObject({
      __enc: true,
      payload: {
        x: 200,
        y: 150,
        title: 'Desktop Text',
        style: { fill: '#10b981' },
      },
    });
  });
});
