import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  LogyxKernel,
  SyncReplicator,
  TicketPriority,
  createBookmarksPlugin,
  createDocumentsPlugin,
  createFokeraPlugin,
  createFoldersPlugin,
  createKanbanPlugin,
  createProjectsPlugin,
  createRepositoryNotificationDispatch,
  createRepositoryPluginStorage,
  createSyncPlugin,
  createThoughtBubblePlugin,
  createThoughtsBoardPlugin,
  type ActorContext,
  type ClockPort,
  type EventBusPort,
  type IdGeneratorPort,
  type LoggerPort,
  type SyncPullResult,
  type SyncPushResult,
  type SyncRemoteTransport,
  type WorkspaceClaimResult,
  type WorkspaceClaimSnapshot,
} from '@logyx/core';
import {
  createSqlitePersistence,
  type SqlitePersistence,
} from '@logyx/adapter-sqlite';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import { MemoryBlobAdapter } from '@logyx/adapters-infra/blobs/memory';
import { NoopCryptoAdapter } from '@logyx/adapters-infra/crypto/noop';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';

interface SyncNode {
  readonly executor: NodeSqliteExecutor;
  readonly persistence: SqlitePersistence;
  readonly kernel: LogyxKernel;
  readonly publishedEvents: Array<{ channel: string; payload: unknown }>;
  setNow(next: Date): void;
}

const silentLogger: LoggerPort = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

function createTestIds(prefix: string): IdGeneratorPort {
  let seq = 0;
  return {
    cuid: () =>
      `${prefix}${String(++seq).padStart(4, '0')}${randomBytes(8).toString('hex')}`,
    uuid: () => randomUUID(),
  };
}

function createRecordingEventBus(
  publishedEvents: Array<{ channel: string; payload: unknown }>,
): EventBusPort {
  return {
    publish: async (channel, payload) => {
      publishedEvents.push({ channel, payload });
    },
    subscribe: () => () => undefined,
    asyncIterator: <T>() => {
      const iterator: AsyncIterableIterator<T> = {
        next: async () => ({ value: undefined, done: true }),
        [Symbol.asyncIterator]: () => iterator,
      };
      return iterator;
    },
  };
}

async function createSyncNode(
  dbPath: string,
  prefix: string,
  initialTime: Date,
): Promise<SyncNode> {
  let currentTime = initialTime;
  const clock: ClockPort = { now: () => currentTime };
  const ids = createTestIds(prefix);
  const executor = new NodeSqliteExecutor(dbPath);
  const persistence = createSqlitePersistence(executor, { clock, ids });
  await persistence.runMigrations();

  const publishedEvents: Array<{ channel: string; payload: unknown }> = [];
  const events = createRecordingEventBus(publishedEvents);
  const storage = createRepositoryPluginStorage(
    persistence.repositories.pluginRecords,
    clock,
  );
  const notifications = createRepositoryNotificationDispatch({
    repos: persistence.repositories,
    events,
    ids,
    clock,
  });

  const kernel = new LogyxKernel({
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    ids,
    clock,
    logger: silentLogger,
    blobs: new MemoryBlobAdapter(),
    mail: new NoopConsoleMailAdapter({ logger: silentLogger }),
    events,
    docFormat: new PlainMarkdownFormatAdapter(),
    crypto: new NoopCryptoAdapter(),
    storage,
    notifications,
    outbox: persistence.outbox,
  });

  kernel.registerPlugin(createProjectsPlugin());
  kernel.registerPlugin(createFoldersPlugin());
  kernel.registerPlugin(createDocumentsPlugin());
  kernel.registerPlugin(createBookmarksPlugin());
  kernel.registerPlugin(createThoughtsBoardPlugin());
  kernel.registerPlugin(createThoughtBubblePlugin());
  kernel.registerPlugin(createFokeraPlugin());
  kernel.registerPlugin(createKanbanPlugin());
  kernel.registerPlugin(createSyncPlugin());
  await kernel.boot();

  return {
    executor,
    persistence,
    kernel,
    publishedEvents,
    setNow: (next: Date) => {
      currentTime = next;
    },
  };
}

async function seedIdentity(
  node: SyncNode,
  orgId: string,
  userId: string,
): Promise<void> {
  const nowIso = '2026-01-01T00:00:00.000Z';
  await node.executor.execute(
    `INSERT OR IGNORE INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES (?, ?, ?, 1, ?, ?)`,
    [userId, `User ${userId}`, `${userId}@logyx.test`, nowIso, nowIso],
  );
  await node.executor.execute(
    `INSERT OR IGNORE INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES (?, ?, ?, ?)`,
    [orgId, `Workspace ${orgId}`, orgId, nowIso],
  );
  await node.executor.execute(
    `INSERT OR IGNORE INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
     VALUES (?, ?, ?, ?, 'owner', ?)`,
    [`mem_${orgId}_${userId}`, orgId, userId, `${userId}@logyx.test`, nowIso],
  );
}

function makeActor(
  userId: string,
  workspaceId: string,
  mode: 'local' | 'cloud',
): ActorContext {
  return {
    userId,
    name: `User ${userId}`,
    email: `${userId}@logyx.test`,
    emailVerified: true,
    activeOrganizationId: workspaceId,
    mode,
    readOnly: false,
  };
}

function makeTransport(
  hub: SyncNode,
  actor: ActorContext,
  onPushResult?: (result: SyncPushResult) => void,
): SyncRemoteTransport {
  return {
    push: async (input) => {
      const result = await hub.kernel.executeCommand<SyncPushResult>(
        'sync.push',
        input,
        actor,
      );
      onPushResult?.(result);
      return result;
    },
    pull: (input) =>
      hub.kernel.executeQuery<SyncPullResult>('sync.pull', input, actor),
  };
}

function makeReplicator(
  node: SyncNode,
  hub: SyncNode,
  workspaceId: string,
  deviceId: string,
  actor: ActorContext,
  onPushResult?: (result: SyncPushResult) => void,
): SyncReplicator {
  return new SyncReplicator({
    workspaceId,
    deviceId,
    userId: actor.userId,
    outbox: node.persistence.outbox,
    unitOfWork: node.persistence.unitOfWork,
    syncRepo: node.persistence.repositories.sync,
    remote: makeTransport(hub, actor, onPushResult),
  });
}

describe('Phase 3 SQLite bidirectional sync e2e', () => {
  const WS_ID = 'ws_shared_sync';
  const USER_ID = 'user_sync_owner';
  const sharedActor = makeActor(USER_ID, WS_ID, 'local');

  const pushResultsA: SyncPushResult[] = [];
  const pushResultsB: SyncPushResult[] = [];

  let tmpDir: string;
  let hub: SyncNode;
  let deviceA: SyncNode;
  let deviceB: SyncNode;
  let repA: SyncReplicator;
  let repB: SyncReplicator;

  let projectId: string;
  let documentId: string;
  let columnId: string;
  let ticketId: string;

  beforeAll(async () => {
    tmpDir = mkdtempSync(path.join(tmpdir(), 'logyx-sync-e2e-'));
    const baseTime = new Date('2026-01-01T00:00:00.000Z');
    hub = await createSyncNode(path.join(tmpDir, 'hub.db'), 'hub', baseTime);
    deviceA = await createSyncNode(path.join(tmpDir, 'dev-a.db'), 'deva', baseTime);
    deviceB = await createSyncNode(path.join(tmpDir, 'dev-b.db'), 'devb', baseTime);

    await seedIdentity(hub, WS_ID, USER_ID);
    await seedIdentity(deviceA, WS_ID, USER_ID);
    await seedIdentity(deviceB, WS_ID, USER_ID);

    repA = makeReplicator(deviceA, hub, WS_ID, 'dev-a', sharedActor, (res) =>
      pushResultsA.push(res),
    );
    repB = makeReplicator(deviceB, hub, WS_ID, 'dev-b', sharedActor, (res) =>
      pushResultsB.push(res),
    );
  });

  afterAll(async () => {
    try {
      for (const node of [deviceA, deviceB, hub]) {
        if (node) {
          await node.kernel.shutdown();
          await node.executor.close();
        }
      }
    } finally {
      if (tmpDir) {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    }
  });

  it('1. converges Project, Document, KanbanColumn, KanbanTicket, Bookmark, and PluginRecord from Device A to Device B', async () => {
    const project = await deviceA.kernel.executeCommand<{ id: string; name: string }>(
      'projects.create',
      { workspaceId: WS_ID, name: 'Offline Alpha' },
      sharedActor,
    );
    projectId = project.id;

    const doc = await deviceA.kernel.executeCommand<{ id: string; name: string }>(
      'documents.create',
      {
        projectId,
        name: 'Sync Spec',
        rawContent: 'Initial base line',
        content: [
          {
            id: 'blk-base',
            type: 'paragraph',
            content: [{ type: 'text', text: 'Initial base line' }],
          },
        ],
      },
      sharedActor,
    );
    documentId = doc.id;

    const column = await deviceA.kernel.executeCommand<{ id: string; name: string }>(
      'kanban.createColumn',
      { projectId, name: 'Backlog' },
      sharedActor,
    );
    columnId = column.id;

    const ticket = await deviceA.kernel.executeCommand<{ id: string; title: string }>(
      'kanban.createTicket',
      {
        projectId,
        title: 'Ship Phase 3 Sync',
        status: columnId,
        priority: TicketPriority.HIGH,
      },
      sharedActor,
    );
    ticketId = ticket.id;

    const bookmark = await deviceA.kernel.executeCommand<{ bookmarked: boolean }>(
      'bookmarks.toggle',
      { documentId },
      sharedActor,
    );
    expect(bookmark.bookmarked).toBe(true);

    await deviceA.persistence.repositories.pluginRecords.upsert({
      workspaceId: WS_ID,
      pluginId: 'ext.theme',
      namespace: 'prefs',
      key: 'mode',
      value: { theme: 'dark', fontSize: 14 },
    });
    await deviceA.persistence.outbox.append({
      workspaceId: WS_ID,
      entityType: 'pluginRecord',
      entityId: 'ext.theme:prefs:mode',
      operation: 'upsert',
      payload: {
        pluginId: 'ext.theme',
        namespace: 'prefs',
        key: 'mode',
        value: { theme: 'dark', fontSize: 14 },
      },
    });

    const pushRun = await repA.syncOnce();
    expect(pushRun.failedCount).toBe(0);
    expect(pushRun.pushedCount).toBe(6);
    expect(
      hub.publishedEvents.some((evt) => evt.channel === 'syncChangesAvailable'),
    ).toBe(true);

    const pullRun = await repB.syncOnce();
    expect(pullRun.pulledCount).toBe(6);
    expect(pullRun.appliedCount).toBe(6);

    const bProject = await deviceB.persistence.repositories.projects.findById(projectId);
    const bDoc = await deviceB.persistence.repositories.documents.findById(documentId);
    const bCol = await deviceB.persistence.repositories.kanbanColumns.findById(columnId);
    const bTicket = await deviceB.persistence.repositories.kanbanTickets.findById(ticketId);
    const bBookmark =
      await deviceB.persistence.repositories.bookmarks.findByUserAndDocument(
        USER_ID,
        documentId,
      );
    const bPlugin = await deviceB.persistence.repositories.pluginRecords.get({
      workspaceId: WS_ID,
      pluginId: 'ext.theme',
      namespace: 'prefs',
      key: 'mode',
    });

    expect(bProject?.name).toBe('Offline Alpha');
    expect(bDoc?.name).toBe('Sync Spec');
    expect(bDoc?.content).toEqual([
      {
        id: 'blk-base',
        type: 'paragraph',
        content: [{ type: 'text', text: 'Initial base line' }],
      },
    ]);
    expect(bCol?.name).toBe('Backlog');
    expect(bTicket?.title).toBe('Ship Phase 3 Sync');
    expect(bTicket?.status).toBe(columnId);
    expect(bBookmark?.documentId).toBe(documentId);
    expect(bPlugin?.value).toEqual({ theme: 'dark', fontSize: 14 });
  });

  it('2. merges concurrent Document block edits across Device A and Device B without data loss', async () => {
    deviceA.setNow(new Date('2026-01-01T00:01:00.000Z'));
    await deviceA.persistence.outbox.append({
      workspaceId: WS_ID,
      entityType: 'document',
      entityId: documentId,
      operation: 'upsert',
      payload: {
        id: documentId,
        projectId,
        changes: [
          {
            id: 'blk-a',
            type: 'paragraph',
            content: [{ type: 'text', text: 'Added by Device A' }],
          },
        ],
      },
    });
    const runA = await repA.syncOnce();
    expect(runA.pushedCount).toBe(1);
    const pushA = pushResultsA[pushResultsA.length - 1];
    expect(pushA?.results[0]?.resolution).toBe('merged_blocks');

    // Device B pushes concurrently before pulling A's edit; SyncReplicator reconciles the merge locally.
    deviceB.setNow(new Date('2026-01-01T00:01:05.000Z'));
    await deviceB.persistence.outbox.append({
      workspaceId: WS_ID,
      entityType: 'document',
      entityId: documentId,
      operation: 'upsert',
      payload: {
        id: documentId,
        projectId,
        changes: [
          {
            id: 'blk-b',
            type: 'paragraph',
            content: [{ type: 'text', text: 'Added by Device B' }],
          },
        ],
      },
    });
    const runB = await repB.syncOnce();
    expect(runB.pushedCount).toBe(1);
    const pushB = pushResultsB[pushResultsB.length - 1];
    expect(pushB?.results[0]?.status).toBe('conflict_resolved');
    expect(pushB?.results[0]?.resolution).toBe('merged_blocks');

    await repA.syncOnce();
    await repB.syncOnce();

    const hubDoc = await hub.persistence.repositories.documents.findById(documentId);
    const aDoc = await deviceA.persistence.repositories.documents.findById(documentId);
    const bDoc = await deviceB.persistence.repositories.documents.findById(documentId);
    const extractIds = (content: unknown): string[] =>
      Array.isArray(content)
        ? content
            .map((entry) => (entry as { id?: string }).id)
            .filter((id): id is string => typeof id === 'string')
        : [];

    expect(extractIds(hubDoc?.content)).toEqual(['blk-base', 'blk-a', 'blk-b']);
    expect(extractIds(aDoc?.content)).toEqual(['blk-base', 'blk-a', 'blk-b']);
    expect(extractIds(bDoc?.content)).toEqual(['blk-base', 'blk-a', 'blk-b']);
  });

  it('3. resolves concurrent Project rename conflicts deterministically via LWW', async () => {
    hub.setNow(new Date('2026-01-01T00:10:00.000Z'));
    deviceB.setNow(new Date('2026-01-01T00:10:00.000Z'));
    await deviceB.persistence.repositories.projects.update(projectId, {
      name: 'Winner From B',
    });
    await deviceB.persistence.outbox.append({
      workspaceId: WS_ID,
      entityType: 'project',
      entityId: projectId,
      operation: 'upsert',
      payload: { id: projectId, name: 'Winner From B' },
    });
    await repB.syncOnce();
    const newerPush = pushResultsB[pushResultsB.length - 1];
    expect(newerPush?.results[0]?.resolution).toBe('client_wins_lww');

    // Device A queues a stale offline rename and pushes via SyncReplicator.
    deviceA.setNow(new Date('2026-01-01T00:02:00.000Z'));
    await deviceA.persistence.repositories.projects.update(projectId, {
      name: 'Stale Rename From A',
    });
    await deviceA.persistence.outbox.append({
      workspaceId: WS_ID,
      entityType: 'project',
      entityId: projectId,
      operation: 'upsert',
      payload: { id: projectId, name: 'Stale Rename From A' },
    });

    const staleReconcile = await repA.syncOnce();
    expect(staleReconcile.failedCount).toBe(0);
    const stalePush = pushResultsA[pushResultsA.length - 1];
    expect(stalePush?.results[0]?.resolution).toBe('server_wins_lww');
    await repB.syncOnce();

    const hubProject = await hub.persistence.repositories.projects.findById(projectId);
    const aProject = await deviceA.persistence.repositories.projects.findById(projectId);
    const bProject = await deviceB.persistence.repositories.projects.findById(projectId);
    expect(hubProject?.name).toBe('Winner From B');
    expect(aProject?.name).toBe('Winner From B');
    expect(bProject?.name).toBe('Winner From B');
  });

  it('4. propagates KanbanTicket and Bookmark hard-delete tombstones from Device A to Device B', async () => {
    deviceA.setNow(new Date('2026-01-01T00:15:00.000Z'));
    await deviceA.kernel.executeCommand(
      'kanban.deleteTicket',
      { id: ticketId },
      sharedActor,
    );
    const toggled = await deviceA.kernel.executeCommand<{ bookmarked: boolean }>(
      'bookmarks.toggle',
      { documentId },
      sharedActor,
    );
    expect(toggled.bookmarked).toBe(false);

    const pushRun = await repA.syncOnce();
    expect(pushRun.pushedCount).toBe(2);
    await repB.syncOnce();

    expect(
      await hub.persistence.repositories.kanbanTickets.findById(ticketId),
    ).toBeNull();
    expect(
      await deviceB.persistence.repositories.kanbanTickets.findById(ticketId),
    ).toBeNull();
    expect(
      await hub.persistence.repositories.bookmarks.findByUserAndDocument(
        USER_ID,
        documentId,
      ),
    ).toBeNull();
    expect(
      await deviceB.persistence.repositories.bookmarks.findByUserAndDocument(
        USER_ID,
        documentId,
      ),
    ).toBeNull();
  });

  it('5. deduplicates dropped-connection retries carrying the same mutationId', async () => {
    const mutation = {
      mutationId: 'mut-retry-drop-1',
      entityType: 'kanbanColumn',
      entityId: 'col_dedup_test',
      operation: 'upsert' as const,
      payload: {
        id: 'col_dedup_test',
        projectId,
        name: 'Retry Safe Column',
        position: 5,
      },
    };

    const first = await hub.kernel.executeCommand<SyncPushResult>(
      'sync.push',
      { workspaceId: WS_ID, deviceId: 'dev-a', mutations: [mutation] },
      sharedActor,
    );
    const second = await hub.kernel.executeCommand<SyncPushResult>(
      'sync.push',
      { workspaceId: WS_ID, deviceId: 'dev-a', mutations: [mutation] },
      sharedActor,
    );

    expect(first.results[0]?.status).toBe('applied');
    expect(second.results[0]?.status).toBe('deduplicated');
    expect(second.results[0]?.resolution).toBe('deduplicated');
    expect(second.results[0]?.seq).toBe(first.results[0]?.seq);
    expect(second.results[0]?.serverVersion).toBe(first.results[0]?.serverVersion);

    const allChanges = await hub.persistence.repositories.sync.listChangesSince(
      WS_ID,
      0,
      200,
    );
    const matching = allChanges.filter(
      (change) => change.mutationId === 'mut-retry-drop-1',
    );
    expect(matching).toHaveLength(1);
  });

  it('6. claims a local workspace into a cloud workspace and retries idempotently', async () => {
    const localWsId = 'local_ws';
    const localUserId = 'local_owner';
    const cloudWsId = 'cloud_ws_claimed';
    const cloudUserId = 'cloud_ba_user';
    const localActor = makeActor(localUserId, localWsId, 'local');
    const cloudActor = makeActor(cloudUserId, cloudWsId, 'cloud');

    await seedIdentity(deviceA, localWsId, localUserId);
    await seedIdentity(hub, cloudWsId, cloudUserId);

    const localProj = await deviceA.kernel.executeCommand<{ id: string }>(
      'projects.create',
      { workspaceId: localWsId, name: 'Solo Local Project' },
      localActor,
    );
    const localFolder = await deviceA.kernel.executeCommand<{ id: string }>(
      'folders.create',
      { projectId: localProj.id, name: 'Local Notes' },
      localActor,
    );
    const localDoc = await deviceA.kernel.executeCommand<{ id: string }>(
      'documents.create',
      {
        projectId: localProj.id,
        folderId: localFolder.id,
        name: 'Local Draft',
        rawContent: 'Hello cloud',
      },
      localActor,
    );
    await deviceA.kernel.executeCommand(
      'bookmarks.toggle',
      { documentId: localDoc.id },
      localActor,
    );
    const localBoard = await deviceA.kernel.executeQuery<{ id: string }>(
      'thoughtsBoard.getOrCreateTeam',
      { projectId: localProj.id },
      localActor,
    );
    const localBubble = await deviceA.kernel.executeCommand<{ id: string }>(
      'thoughtBubble.create',
      { thoughtsBoardId: localBoard.id, positionX: 10, positionY: 20, label: 'Ideas' },
      localActor,
    );
    const localFokera = await deviceA.kernel.executeCommand<{ id: string }>(
      'fokera.create',
      {
        thoughtsBoardId: localBoard.id,
        positionX: 30,
        positionY: 40,
        name: 'Seed Idea',
      },
      localActor,
    );
    await deviceA.kernel.executeCommand(
      'fokera.assignToBubble',
      { id: localFokera.id, thoughtBubbleId: localBubble.id },
      localActor,
    );
    const localCol = await deviceA.kernel.executeCommand<{ id: string }>(
      'kanban.createColumn',
      { projectId: localProj.id, name: 'Todo' },
      localActor,
    );
    await deviceA.kernel.executeCommand(
      'kanban.createTicket',
      {
        projectId: localProj.id,
        title: 'Migrate to cloud',
        status: localCol.id,
      },
      localActor,
    );
    await deviceA.persistence.repositories.pluginRecords.upsert({
      workspaceId: localWsId,
      pluginId: 'ext.ui',
      namespace: 'layout',
      key: 'sidebar',
      value: { collapsed: false },
    });

    const snapshot = await deviceA.kernel.executeQuery<WorkspaceClaimSnapshot>(
      'sync.exportWorkspaceSnapshot',
      { workspaceId: localWsId },
      localActor,
    );

    const claimInput = {
      localWorkspaceId: localWsId,
      cloudWorkspaceId: cloudWsId,
      localUserId,
      deviceId: 'dev-claim-a',
      snapshot,
    };

    const firstClaim = await hub.kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      claimInput,
      cloudActor,
    );
    expect(firstClaim.cloudWorkspaceId).toBe(cloudWsId);
    expect(firstClaim.cloudUserId).toBe(cloudUserId);
    expect(firstClaim.remappedCounts).toMatchObject({
      projects: 1,
      folders: 1,
      documents: 1,
      bookmarks: 1,
      thoughtsBoards: 1,
      thoughtBubbles: 1,
      fokeras: 1,
      kanbanColumns: 1,
      kanbanTickets: 1,
      pluginRecords: 1,
    });

    const hubProjects = await hub.persistence.repositories.projects.list({
      organizationId: cloudWsId,
      includeDeleted: false,
    });
    expect(hubProjects).toHaveLength(1);
    expect(hubProjects[0]?.authorId).toBe(cloudUserId);
    expect(hubProjects[0]?.organizationId).toBe(cloudWsId);
    expect(hubProjects[0]?.id).not.toBe(localProj.id);

    const changesAfterFirst =
      await hub.persistence.repositories.sync.listChangesSince(cloudWsId, 0, 200);
    expect(changesAfterFirst).toHaveLength(10);

    const secondClaim = await hub.kernel.executeCommand<WorkspaceClaimResult>(
      'sync.claimWorkspace',
      claimInput,
      cloudActor,
    );
    expect(secondClaim.cursorSeq).toBe(firstClaim.cursorSeq);
    expect(secondClaim.remappedCounts).toEqual({});

    const changesAfterSecond =
      await hub.persistence.repositories.sync.listChangesSince(cloudWsId, 0, 200);
    expect(changesAfterSecond).toHaveLength(changesAfterFirst.length);
  });
});
