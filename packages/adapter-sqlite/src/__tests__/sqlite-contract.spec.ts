import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { BoardType, UploadContext, UploadType } from '@logyx/core/domain';
import {
  definePhase3SyncContractTests,
  defineRepositoryContractTests,
  defineWave2aRepositoryContractTests,
  defineWave2bRepositoryContractTests,
  defineWave2cRepositoryContractTests,
  defineWave2dRepositoryContractTests,
} from '@logyx/core/testing';
import { NodeSqliteExecutor } from '../node.js';
import { TauriIpcSqliteExecutor } from '../tauri.js';
import {
  createSqlitePersistence,
  runSqliteMigrations,
  SqliteOutboxAdapter,
  SqlitePluginStorageAdapter,
} from '../index.js';

defineRepositoryContractTests('SQLite (NodeSqliteExecutor :memory:)', async () => {
  const executor = new NodeSqliteExecutor(':memory:');
  const persistence = createSqlitePersistence(executor);
  await persistence.runMigrations();

  return {
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    seedWorkspace: (seed) => persistence.seedWorkspace(seed),
    dispose: () => executor.close(),
  };
});

defineWave2aRepositoryContractTests('SQLite (NodeSqliteExecutor :memory:)', async () => {
  const executor = new NodeSqliteExecutor(':memory:');
  const persistence = createSqlitePersistence(executor);
  await persistence.runMigrations();

  return {
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    async seedOrganizationsAndMembers(seed) {
      const orgAIso = seed.orgACreatedAt.toISOString();
      const orgBIso = seed.orgBCreatedAt.toISOString();
      await executor.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'Owner User', ?, 1, ?, ?)`,
          [seed.userId, `${seed.userId}@local.test`, orgAIso, orgAIso],
        );
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'Other User', ?, 1, ?, ?)`,
          [seed.otherUserId, `${seed.otherUserId}@local.test`, orgAIso, orgAIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Org A', ?, ?)`,
          [seed.orgAId, seed.orgAId, orgAIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Org B', ?, ?)`,
          [seed.orgBId, seed.orgBId, orgBIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'owner', ?)`,
          [
            `mem_${seed.orgAId}_${seed.userId}`,
            seed.orgAId,
            seed.userId,
            `${seed.userId}@local.test`,
            seed.memberACreatedAt.toISOString(),
          ],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'owner', ?)`,
          [
            `mem_${seed.orgBId}_${seed.userId}`,
            seed.orgBId,
            seed.userId,
            `${seed.userId}@local.test`,
            seed.memberBCreatedAt.toISOString(),
          ],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'member', ?)`,
          [
            `mem_${seed.orgAId}_${seed.otherUserId}`,
            seed.orgAId,
            seed.otherUserId,
            `${seed.otherUserId}@local.test`,
            seed.otherMemberCreatedAt.toISOString(),
          ],
        );
      });
    },
    dispose: () => executor.close(),
  };
});

defineWave2bRepositoryContractTests('SQLite (NodeSqliteExecutor :memory:)', async () => {
  const executor = new NodeSqliteExecutor(':memory:');
  let currentMs = new Date('2026-01-01T00:00:00.000Z').getTime();
  const persistence = createSqlitePersistence(executor, {
    clock: { now: () => new Date(currentMs) },
  });
  await persistence.runMigrations();

  return {
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    async seedWorkspace(seed) {
      const nowIso = new Date(currentMs).toISOString();
      await executor.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'User One', ?, 1, ?, ?)`,
          [seed.userId, `${seed.userId}@local.test`, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'User Two', ?, 1, ?, ?)`,
          [seed.otherUserId, `${seed.otherUserId}@local.test`, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Org A', ?, ?)`,
          [seed.orgAId, seed.orgAId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Org B', ?, ?)`,
          [seed.orgBId, seed.orgBId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'owner', ?)`,
          [`mem_${seed.orgAId}_${seed.userId}`, seed.orgAId, seed.userId, `${seed.userId}@local.test`, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'owner', ?)`,
          [`mem_${seed.orgBId}_${seed.userId}`, seed.orgBId, seed.userId, `${seed.userId}@local.test`, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Project A1', ?, ?, 0, ?, ?)`,
          [seed.projectA1Id, seed.userId, seed.orgAId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Project A2', ?, ?, 1, ?, ?)`,
          [seed.projectA2Id, seed.userId, seed.orgAId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Project B1', ?, ?, 0, ?, ?)`,
          [seed.projectB1Id, seed.userId, seed.orgBId, nowIso, nowIso],
        );
      });
    },
    advanceTime(ms: number) {
      currentMs += ms;
    },
    dispose: () => executor.close(),
  };
});

defineWave2cRepositoryContractTests('SQLite (NodeSqliteExecutor :memory:)', async () => {
  const executor = new NodeSqliteExecutor(':memory:');
  let currentMs = new Date('2026-01-01T00:00:00.000Z').getTime();
  const persistence = createSqlitePersistence(executor, {
    clock: { now: () => new Date(currentMs) },
  });
  await persistence.runMigrations();

  return {
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    async seedKanbanWorkspace(seed) {
      const nowIso = new Date(currentMs).toISOString();
      await executor.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'User One', ?, 1, ?, ?)`,
          [seed.userId, `${seed.userId}@local.test`, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'User Two', ?, 1, ?, ?)`,
          [seed.otherUserId, `${seed.otherUserId}@local.test`, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Org A', ?, ?)`,
          [seed.orgAId, seed.orgAId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'owner', ?)`,
          [`mem_${seed.orgAId}_${seed.userId}`, seed.orgAId, seed.userId, `${seed.userId}@local.test`, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'member', ?)`,
          [`mem_${seed.orgAId}_${seed.otherUserId}`, seed.orgAId, seed.otherUserId, `${seed.otherUserId}@local.test`, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Project A1', ?, ?, 0, ?, ?)`,
          [seed.projectA1Id, seed.userId, seed.orgAId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Project A2', ?, ?, 1, ?, ?)`,
          [seed.projectA2Id, seed.userId, seed.orgAId, nowIso, nowIso],
        );
      });
    },
    advanceTime(ms: number) {
      currentMs += ms;
    },
    dispose: () => executor.close(),
  };
});

defineWave2dRepositoryContractTests('SQLite (NodeSqliteExecutor :memory:)', async () => {
  const executor = new NodeSqliteExecutor(':memory:');
  let currentMs = new Date('2026-01-01T00:00:00.000Z').getTime();
  const persistence = createSqlitePersistence(executor, {
    clock: { now: () => new Date(currentMs) },
  });
  await persistence.runMigrations();

  return {
    repos: persistence.repositories,
    unitOfWork: persistence.unitOfWork,
    async seedWave2dWorkspace(seed) {
      const nowIso = new Date(currentMs).toISOString();
      await executor.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'Wave2D User', 'wave2d@logyx.dev', 1, ?, ?)`,
          [seed.userId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, 'Wave2D Actor', 'actor@logyx.dev', 1, ?, ?)`,
          [seed.otherUserId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, NULL, 'emailonly@logyx.dev', 1, ?, ?)`,
          [seed.emailOnlyActorId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Alpha Workspace', 'org-a', ?)`,
          [seed.orgAId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, 'Beta Workspace', 'org-b', ?)`,
          [seed.orgBId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, 'wave2d@logyx.dev', 'owner', ?)`,
          [`mem_${seed.orgAId}_${seed.userId}`, seed.orgAId, seed.userId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, 'actor@logyx.dev', 'owner', ?)`,
          [`mem_${seed.orgBId}_${seed.otherUserId}`, seed.orgBId, seed.otherUserId, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Alpha Project A1', ?, ?, 0, ?, ?)`,
          [seed.projectA1Id, seed.userId, seed.orgAId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Gamma Project A2', ?, ?, 1, ?, ?)`,
          [seed.projectA2Id, seed.userId, seed.orgAId, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt")
           VALUES (?, 'Alpha Org B Project', ?, ?, 0, ?, ?)`,
          [seed.projectB1Id, seed.otherUserId, seed.orgBId, nowIso, nowIso],
        );
      });
    },
    async seedSession(session) {
      const updatedIso = session.updatedAt.toISOString();
      const expiresIso = new Date(session.updatedAt.getTime() + 86_400_000).toISOString();
      await executor.execute(
        `INSERT INTO "Session" (
           "id", "expiresAt", "token", "createdAt", "updatedAt", "userId", "activeOrganizationId"
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          session.id,
          expiresIso,
          `tok_${session.id}`,
          updatedIso,
          updatedIso,
          session.userId,
          session.activeOrganizationId,
        ],
      );
    },
    advanceTime(ms: number) {
      currentMs += ms;
    },
    dispose: () => executor.close(),
  };
});

definePhase3SyncContractTests('SQLite (NodeSqliteExecutor :memory:)', async () => {
  const executor = new NodeSqliteExecutor(':memory:');
  let currentMs = new Date('2026-01-01T00:00:00.000Z').getTime();
  const clock = { now: () => new Date(currentMs) };
  const persistence = createSqlitePersistence(executor, { clock });
  await persistence.runMigrations();

  return {
    sync: persistence.repositories.sync,
    pluginRecords: persistence.repositories.pluginRecords,
    outbox: persistence.outbox,
    clock,
    async seedWorkspace(workspaceId: string, userId: string) {
      const nowIso = new Date(currentMs).toISOString();
      await executor.transaction(async (tx) => {
        await tx.execute(
          `INSERT OR IGNORE INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
           VALUES (?, ?, ?, 1, ?, ?)`,
          [userId, `User ${userId}`, `${userId}@local.test`, nowIso, nowIso],
        );
        await tx.execute(
          `INSERT OR IGNORE INTO "Organization" ("id", "name", "slug", "createdAt")
           VALUES (?, ?, ?, ?)`,
          [workspaceId, `Workspace ${workspaceId}`, workspaceId, nowIso],
        );
        await tx.execute(
          `INSERT OR IGNORE INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
           VALUES (?, ?, ?, ?, 'owner', ?)`,
          [`mem_${workspaceId}_${userId}`, workspaceId, userId, `${userId}@local.test`, nowIso],
        );
      });
    },
    advanceTime(ms: number) {
      currentMs += ms;
    },
    dispose: () => executor.close(),
  };
});

describe('SQLite Adapter – Migrations, FTS5, Storage, Outbox & Executors', () => {
  it('runs migrations idempotently and enables WAL mode for file databases', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'logyx-sqlite-wal-'));
    const dbPath = join(dir, 'pilot.db');
    const executor = new NodeSqliteExecutor(dbPath);
    try {
      const first = await runSqliteMigrations(executor);
      const second = await runSqliteMigrations(executor);
      expect(first).toEqual([
        '0001_init_pilot',
        '0002_wave2a_workspace_identity',
        '0003_wave2b_ideation_canvas',
        '0004_wave2c_kanban',
        '0005_wave2d_notifications_search',
        '0006_phase3_sync_engine',
      ]);
      expect(second).toEqual([]);

      const journalRows = await executor.query<{ journal_mode: string }>(
        'PRAGMA journal_mode;',
      );
      expect(journalRows[0]?.journal_mode.toLowerCase()).toBe('wal');

      const fkRows = await executor.query<{ foreign_keys: number }>(
        'PRAGMA foreign_keys;',
      );
      expect(Number(fkRows[0]?.foreign_keys)).toBe(1);
    } finally {
      await executor.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports nested savepoints where inner rollback preserves outer commit', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_sp',
      projectId: 'proj_sp',
      userId: 'user_sp',
    });

    try {
      await executor.transaction(async () => {
        await persistence.repositories.documents.create({
          name: 'Outer Kept',
          authorId: 'user_sp',
          projectId: 'proj_sp',
        });

        await expect(
          executor.transaction(async () => {
            await persistence.repositories.documents.create({
              name: 'Inner Rolled Back',
              authorId: 'user_sp',
              projectId: 'proj_sp',
            });
            throw new Error('Abort inner');
          }),
        ).rejects.toThrow('Abort inner');
      });

      const docs = await persistence.repositories.documents.list({
        workspaceId: 'ws_sp',
        projectId: 'proj_sp',
      });
      expect(docs.map((d) => d.name)).toEqual(['Outer Kept']);
    } finally {
      await executor.close();
    }
  });

  it('maintains documents_fts FTS5 index across insert, update, and delete triggers', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_fts',
      projectId: 'proj_fts',
      userId: 'user_fts',
    });

    try {
      const doc = await persistence.repositories.documents.create({
        name: 'Architecture Guide',
        rawContent: 'Hexagonal kernel design with SQLite persistence',
        authorId: 'user_fts',
        projectId: 'proj_fts',
      });

      const findByTerm = (term: string) =>
        executor.query<{ id: string }>(
          `SELECT d."id"
           FROM "documents_fts" f
           INNER JOIN "Document" d ON d."rowid" = f."rowid"
           WHERE "documents_fts" MATCH ?`,
          [term],
        );

      expect(await findByTerm('hexagonal')).toEqual([{ id: doc.id }]);
      expect(await findByTerm('architecture')).toEqual([{ id: doc.id }]);

      await persistence.repositories.documents.update(doc.id, {
        name: 'Desktop Roadmap',
        rawContent: 'Tauri IPC bridge and local search',
      });
      expect(await findByTerm('hexagonal')).toEqual([]);
      expect(await findByTerm('tauri')).toEqual([{ id: doc.id }]);
      expect(await findByTerm('roadmap')).toEqual([{ id: doc.id }]);

      await persistence.repositories.documents.hardDelete(doc.id);
      expect(await findByTerm('tauri')).toEqual([]);
    } finally {
      await executor.close();
    }
  });

  it('persists and scopes plugin records including wildcard prefix escaping', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    await runSqliteMigrations(executor);
    const storage = new SqlitePluginStorageAdapter(executor);
    const scopeA = { workspaceId: 'ws_1', pluginId: 'plug_a', namespace: 'stats' };
    const scopeB = { workspaceId: 'ws_1', pluginId: 'plug_b', namespace: 'stats' };

    try {
      await storage.set(scopeA, 'doc:1', { words: 10 });
      await storage.set(scopeA, 'doc:1', { words: 42 });
      await storage.set(scopeA, 'doc_2', { words: 5 });
      await storage.set(scopeA, '100%_match', { words: 99 });
      await storage.set(scopeB, 'doc:1', { words: 7 });

      expect(await storage.get<{ words: number }>(scopeA, 'doc:1')).toEqual({ words: 42 });
      expect(await storage.get<{ words: number }>(scopeB, 'doc:1')).toEqual({ words: 7 });
      expect(await storage.get(scopeA, 'missing')).toBeNull();

      expect(await storage.list(scopeA)).toEqual(['100%_match', 'doc:1', 'doc_2']);
      expect(await storage.list(scopeA, 'doc:')).toEqual(['doc:1']);
      expect(await storage.list(scopeA, '100%_')).toEqual(['100%_match']);

      await storage.delete(scopeA, 'doc:1');
      expect(await storage.get(scopeA, 'doc:1')).toBeNull();
    } finally {
      await executor.close();
    }
  });

  it('appends, lists pending in order, and marks outbox entries synced', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    await runSqliteMigrations(executor);
    let tick = 1_700_000_000_000;
    const outbox = new SqliteOutboxAdapter(executor, {
      now: () => new Date((tick += 1000)),
    });

    try {
      const first = await outbox.append({
        workspaceId: 'ws_1',
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { id: 'doc_1', name: 'One' },
      });
      const second = await outbox.append({
        workspaceId: 'ws_1',
        entityType: 'document',
        entityId: 'doc_2',
        operation: 'delete',
        payload: { id: 'doc_2' },
      });
      await outbox.append({
        workspaceId: 'ws_other',
        entityType: 'document',
        entityId: 'doc_3',
        operation: 'upsert',
        payload: { id: 'doc_3' },
      });

      const limited = await outbox.listPending('ws_1', 1);
      expect(limited.map((e) => e.id)).toEqual([first.id]);

      const pending = await outbox.listPending('ws_1');
      expect(pending.map((e) => e.id)).toEqual([first.id, second.id]);
      expect(pending[0]?.payload).toEqual({ id: 'doc_1', name: 'One' });

      await outbox.markSynced([]);
      await outbox.markSynced([first.id], new Date('2026-01-01T00:00:00.000Z'));

      const remaining = await outbox.listPending('ws_1');
      expect(remaining.map((e) => e.id)).toEqual([second.id]);
    } finally {
      await executor.close();
    }
  });

  it('covers extended document, upload, graph, and workspace-read repository methods', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_ext',
      projectId: 'proj_ext',
      folderId: 'folder_ext',
      userId: 'user_ext',
      role: 'owner',
    });

    try {
      const doc = await persistence.repositories.documents.create({
        name: 'Shared Spec',
        content: [{ id: '1', type: 'paragraph' }],
        rawContent: 'Shared body',
        authorId: 'user_ext',
        projectId: 'proj_ext',
        folderId: 'folder_ext',
      });
      expect((await persistence.repositories.documents.findBySid(doc.sid))?.id).toBe(doc.id);

      await persistence.repositories.documents.update(doc.id, {
        isPublic: true,
        shareToken: 'tok_share_1',
      });
      expect(
        (await persistence.repositories.documents.findByShareToken('tok_share_1'))?.id,
      ).toBe(doc.id);

      const snapshot = await persistence.repositories.projectGraph.loadSnapshot(
        'proj_ext',
        'ws_ext',
      );
      expect(snapshot.documents).toEqual([{ id: doc.id, name: 'Shared Spec' }]);

      const upload = await persistence.repositories.uploads.create({
        key: 'user_ext/avatar.png',
        url: 'local://avatar.png',
        filename: 'avatar.png',
        mimeType: 'image/png',
        size: 512,
        type: UploadType.IMAGE,
        context: UploadContext.USER_AVATAR,
        uploadedBy: 'user_ext',
        documentId: doc.id,
        projectId: 'proj_ext',
        folderId: 'folder_ext',
      });
      const updatedUpload = await persistence.repositories.uploads.update(upload.id, {
        filename: 'renamed.png',
      });
      expect(updatedUpload.filename).toBe('renamed.png');

      const withRel = await persistence.repositories.uploads.findByIdWithRelations(upload.id);
      expect(withRel?.project?.organizationId).toBe('ws_ext');
      expect(withRel?.folder?.project?.organizationId).toBe('ws_ext');
      expect(
        await persistence.repositories.uploads.listByUploaderAndContext(
          'user_ext',
          UploadContext.USER_AVATAR,
        ),
      ).toHaveLength(1);

      await persistence.repositories.uploads.softDelete(
        upload.id,
        new Date('2025-01-01T00:00:00.000Z'),
      );
      expect(
        await persistence.repositories.uploads.listDeletedByUploader('user_ext'),
      ).toHaveLength(1);
      expect(
        await persistence.repositories.uploads.listExpiredDeleted(
          new Date('2025-02-01T00:00:00.000Z'),
        ),
      ).toHaveLength(1);
      expect(await persistence.repositories.uploads.hardDeleteManyByIds([])).toBe(0);
      expect(await persistence.repositories.uploads.hardDeleteManyByIds([upload.id])).toBe(1);

      expect(
        await persistence.repositories.memberships.findMember('ws_ext', 'user_ext'),
      ).toMatchObject({ role: 'owner' });
      expect(await persistence.repositories.memberships.listMembers('ws_ext')).toHaveLength(1);
      expect(await persistence.repositories.projects.findById('proj_ext')).toMatchObject({
        organizationId: 'ws_ext',
      });
      expect(await persistence.repositories.folders.findById('folder_ext')).toMatchObject({
        projectId: 'proj_ext',
      });
      await persistence.repositories.users.updateImage('user_ext', 'https://img/u.png');
      expect((await persistence.repositories.users.findById('user_ext'))?.image).toBe(
        'https://img/u.png',
      );
    } finally {
      await executor.close();
    }
  });

  it('rolls back Wave 2A repository writes inside UnitOfWork and covers ApiKey FK cascade', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_uow_w2a',
      projectId: 'proj_uow_w2a',
      userId: 'user_uow_w2a',
    });

    try {
      await expect(
        persistence.unitOfWork.run(async (repos) => {
          await repos.users.create({
            id: 'user_rolled_back',
            email: 'rb@local.test',
          });
          await repos.apiKeys.create({
            name: 'RB Key',
            keyHash: 'hash_rb',
            prefix: 'lyx_live_rb',
            userId: 'user_rolled_back',
          });
          await repos.organizations.updateMetadata('ws_uow_w2a', '{"tier":"PRO"}');
          await repos.projects.create({
            name: 'RB Project',
            authorId: 'user_uow_w2a',
            organizationId: 'ws_uow_w2a',
          });
          await repos.folders.create({
            name: 'RB Folder',
            authorId: 'user_uow_w2a',
            projectId: 'proj_uow_w2a',
          });
          throw new Error('Abort Wave 2A UoW');
        }),
      ).rejects.toThrow('Abort Wave 2A UoW');

      expect(await persistence.repositories.users.findById('user_rolled_back')).toBeNull();
      expect(await persistence.repositories.apiKeys.findByKeyHashWithUser('hash_rb')).toBeNull();
      expect((await persistence.repositories.organizations.findById('ws_uow_w2a'))?.metadata).toBeNull();
      expect(await persistence.repositories.projects.countActiveByWorkspace('ws_uow_w2a')).toBe(1);
      expect(await persistence.repositories.folders.list({ projectId: 'proj_uow_w2a' })).toHaveLength(0);

      const user = await persistence.repositories.users.create({
        id: 'user_cascade',
        email: 'cascade@local.test',
      });
      await persistence.repositories.apiKeys.create({
        name: 'Cascade Key',
        keyHash: 'hash_cascade',
        prefix: 'lyx_live_cas',
        userId: user.id,
      });
      await persistence.repositories.users.delete(user.id);
      expect(await persistence.repositories.apiKeys.findByKeyHashWithUser('hash_cascade')).toBeNull();

      const folder = await persistence.repositories.folders.create({
        name: 'No Project Option',
        authorId: 'user_uow_w2a',
        projectId: 'proj_uow_w2a',
      });
      const withoutProject = await persistence.repositories.folders.findById(folder.id, {
        includeProject: false,
      });
      expect(withoutProject?.project).toBeUndefined();
      expect(await persistence.repositories.folders.deleteDeletedByAuthor('user_uow_w2a')).toBe(0);
      expect(await persistence.repositories.projects.deleteDeletedByAuthor('user_uow_w2a')).toBe(0);
    } finally {
      await executor.close();
    }
  });

  it('bridges queries, executions, and nested transactions via TauriIpcSqliteExecutor', async () => {
    const calls: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
    const invoke = async (cmd: string, args?: Record<string, unknown>): Promise<unknown> => {
      calls.push({ cmd, args });
      if (cmd === 'sqlite_query') {
        return [{ id: 'row_1' }];
      }
      if (cmd === 'sqlite_execute') {
        return { changes: 1, lastInsertRowid: 7 };
      }
      return undefined;
    };

    const tauri = new TauriIpcSqliteExecutor(invoke);
    const rows = await tauri.query<{ id: string }>('SELECT id FROM "Document" WHERE id = ?', [
      'row_1',
    ]);
    expect(rows).toEqual([{ id: 'row_1' }]);

    await tauri.transaction(async (tx) => {
      const res = await tx.execute('DELETE FROM "Document" WHERE id = ?', ['row_1']);
      expect(res).toEqual({ changes: 1, lastInsertRowid: 7 });

      await expect(
        tx.transaction(async (inner) => {
          await inner.execute('UPDATE "Document" SET name = ?', ['x']);
          throw new Error('inner fail');
        }),
      ).rejects.toThrow('inner fail');
    });

    expect(calls.map((c) => c.cmd)).toEqual([
      'sqlite_query',
      'sqlite_begin',
      'sqlite_execute',
      'sqlite_execute',
      'sqlite_execute',
      'sqlite_execute',
      'sqlite_execute',
      'sqlite_commit',
    ]);
    expect(calls[3]?.args?.sql).toBe('SAVEPOINT sp_1;');
    expect(calls[5]?.args?.sql).toBe('ROLLBACK TO SAVEPOINT sp_1;');
    expect(calls[6]?.args?.sql).toBe('RELEASE SAVEPOINT sp_1;');

    await expect(
      tauri.transaction(async () => {
        throw new Error('outer fail');
      }),
    ).rejects.toThrow('outer fail');
    expect(calls[calls.length - 1]?.cmd).toBe('sqlite_rollback');
  });

  it('covers Wave 2B empty-array guards, FK cascades, and not-found updates', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_w2b_edge',
      projectId: 'proj_w2b_edge',
      userId: 'user_w2b_edge',
    });

    try {
      const { thoughtsBoards, boardElements, thoughtBubbles, fokeras } =
        persistence.repositories;

      expect(await thoughtsBoards.findByIds([])).toEqual([]);
      expect(await boardElements.createMany([])).toEqual([]);
      expect(await thoughtBubbles.findByIds([])).toEqual([]);
      expect(await thoughtBubbles.createMany([])).toEqual([]);
      expect(await thoughtBubbles.clearParentReference([])).toBe(0);
      expect(await thoughtBubbles.deleteByIds([])).toBe(0);
      expect(await fokeras.findByIds([])).toEqual([]);
      expect(await fokeras.findByElementIds([])).toEqual([]);
      expect(await fokeras.createMany([])).toEqual([]);
      expect(await fokeras.clearBubbleReference([])).toBe(0);
      expect(await fokeras.deleteByIds([])).toBe(0);
      expect(await fokeras.deleteByBubbleIds([])).toBe(0);

      await expect(thoughtsBoards.update('missing', { seq: 1 })).rejects.toThrow(
        'ThoughtsBoard missing not found',
      );
      await expect(boardElements.update('missing', { seq: 1 })).rejects.toThrow(
        'BoardElement missing not found',
      );
      await expect(thoughtBubbles.update('missing', { label: 'x' })).rejects.toThrow(
        'ThoughtBubble missing not found',
      );
      await expect(fokeras.update('missing', { name: 'x' })).rejects.toThrow(
        'Fokera missing not found',
      );

      const board = await thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: 'proj_w2b_edge',
      });
      const parentEl = await boardElements.create({
        id: 'el_parent',
        thoughtsBoardId: board.id,
        type: 'frame',
        index: 'a0001',
        data: { label: 'Frame' },
        version: 1,
        versionNonce: 1,
        seq: 1,
        isDeleted: false,
        createdById: 'user_w2b_edge',
      });
      await boardElements.create({
        id: 'el_child',
        thoughtsBoardId: board.id,
        type: 'card',
        parentId: parentEl.id,
        index: 'a0002',
        data: {},
        version: 1,
        versionNonce: 2,
        seq: 2,
        isDeleted: true,
      });
      await boardElements.deleteById(parentEl.id);
      const remainingEls = await boardElements.listByBoard(board.id);
      expect(remainingEls[0]?.parentId).toBeNull();
      expect(remainingEls[0]?.isDeleted).toBe(true);

      const fokera = await fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Standalone',
        positionX: 1,
        positionY: 2,
      });
      expect(await fokeras.deleteByIds([fokera.id])).toBe(1);

      await thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId: 'user_w2b_edge',
      });
      await persistence.repositories.projects.hardDelete('proj_w2b_edge');
      expect(await thoughtsBoards.findByProjectId('proj_w2b_edge')).toBeNull();
    } finally {
      await executor.close();
    }
  });

  it('populates projectGraph Kanban nodes/links and guards Wave 2C edge cases', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_w2c_edge',
      projectId: 'proj_w2c_edge',
      userId: 'user_w2c_edge',
    });

    try {
      const {
        kanbanColumns,
        kanbanTickets,
        ticketLinks,
        documents,
        thoughtsBoards,
        fokeras,
        projectGraph,
      } = persistence.repositories;

      expect(await kanbanTickets.listByProject('proj_w2c_edge')).toEqual([]);
      await expect(kanbanColumns.update('missing_col', { name: 'x' })).rejects.toThrow(
        'KanbanColumn missing_col not found',
      );
      await expect(kanbanTickets.update('missing_tkt', { title: 'x' })).rejects.toThrow(
        'KanbanTicket missing_tkt not found',
      );

      const col = await kanbanColumns.create({
        id: 'col_w2c_edge',
        name: 'Todo',
        projectId: 'proj_w2c_edge',
        position: 0,
      });
      const doc = await documents.create({
        name: 'Spec Doc',
        authorId: 'user_w2c_edge',
        projectId: 'proj_w2c_edge',
      });
      const board = await thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: 'proj_w2c_edge',
      });
      const fokera = await fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Idea Node',
        positionX: 0,
        positionY: 0,
      });
      const ticket = await kanbanTickets.create({
        title: 'Graph Ticket',
        description: { ops: ['ok'] },
        position: 0,
        projectId: 'proj_w2c_edge',
        authorId: 'user_w2c_edge',
        status: col.id,
      });
      await ticketLinks.linkDocument(ticket.id, doc.id);
      await ticketLinks.linkFokera(ticket.id, fokera.id);

      const snapshot = await projectGraph.loadSnapshot('proj_w2c_edge', 'ws_w2c_edge');
      expect(snapshot.tickets).toEqual([{ id: ticket.id, title: 'Graph Ticket' }]);
      expect(snapshot.ticketDocumentLinks).toEqual([
        { ticketId: ticket.id, documentId: doc.id },
      ]);
      expect(snapshot.ticketFokeraLinks).toEqual([
        { ticketId: ticket.id, fokeraId: fokera.id },
      ]);

      const wrongWorkspace = await projectGraph.loadSnapshot('proj_w2c_edge', 'ws_other');
      expect(wrongWorkspace.tickets).toEqual([]);
      expect(wrongWorkspace.ticketDocumentLinks).toEqual([]);
      expect(wrongWorkspace.ticketFokeraLinks).toEqual([]);
    } finally {
      await executor.close();
    }
  });

  it('creates Wave 2D Notification and Better Auth tables with indexes and FK cascades', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_w2d_schema',
      projectId: 'proj_w2d_schema',
      userId: 'user_w2d_schema',
    });

    try {
      const tables = await executor.query<{ name: string }>(
        `SELECT "name" FROM sqlite_master WHERE "type" = 'table'`,
      );
      const tableNames = new Set(tables.map((row) => row.name));
      for (const expected of [
        'Notification',
        'Session',
        'Account',
        'Verification',
        'Invitation',
      ]) {
        expect(tableNames.has(expected)).toBe(true);
      }

      const indexes = await executor.query<{ name: string }>(
        `SELECT "name" FROM sqlite_master WHERE "type" = 'index'`,
      );
      const indexNames = new Set(indexes.map((row) => row.name));
      for (const expected of [
        'Notification_createdAt_idx',
        'Notification_userId_createdAt_idx',
        'Notification_userId_idx',
        'Session_userId_idx',
        'Account_userId_idx',
        'Verification_identifier_idx',
        'Invitation_email_idx',
        'Invitation_organizationId_idx',
      ]) {
        expect(indexNames.has(expected)).toBe(true);
      }

      const nowIso = '2026-01-01T00:00:00.000Z';
      const expiresIso = '2026-01-02T00:00:00.000Z';
      await executor.execute(
        `INSERT INTO "Session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId", "activeOrganizationId")
         VALUES ('sess_1', ?, 'tok_1', ?, ?, 'user_w2d_schema', 'ws_w2d_schema')`,
        [expiresIso, nowIso, nowIso],
      );
      await executor.execute(
        `INSERT INTO "Account" ("id", "accountId", "providerId", "userId", "createdAt", "updatedAt")
         VALUES ('acc_1', 'acct_1', 'credential', 'user_w2d_schema', ?, ?)`,
        [nowIso, nowIso],
      );
      await executor.execute(
        `INSERT INTO "Verification" ("id", "identifier", "value", "expiresAt", "createdAt", "updatedAt")
         VALUES ('ver_1', 'user@local.test', 'code_1', ?, ?, ?)`,
        [expiresIso, nowIso, nowIso],
      );
      await executor.execute(
        `INSERT INTO "Invitation" ("id", "organizationId", "email", "role", "status", "expiresAt", "inviterId", "createdAt")
         VALUES ('inv_1', 'ws_w2d_schema', 'invitee@local.test', 'member', 'pending', ?, 'user_w2d_schema', ?)`,
        [expiresIso, nowIso],
      );
      await persistence.repositories.notifications.create({
        id: 'notif_cascade',
        userId: 'user_w2d_schema',
        actorId: 'user_w2d_schema',
        type: 'SYSTEM',
        message: 'Cascade check',
        action: 'NONE',
      });

      expect(
        await persistence.repositories.workspaceSearch.findLatestActiveOrganizationId(
          'user_w2d_schema',
        ),
      ).toBe('ws_w2d_schema');

      await persistence.repositories.users.delete('user_w2d_schema');
      expect(await executor.query('SELECT "id" FROM "Session"')).toEqual([]);
      expect(await executor.query('SELECT "id" FROM "Account"')).toEqual([]);
      expect(await executor.query('SELECT "id" FROM "Invitation"')).toEqual([]);
      expect(await executor.query('SELECT "id" FROM "Notification"')).toEqual([]);
    } finally {
      await executor.close();
    }
  });

  it('uses documents_fts MATCH with LIKE fallback, safe metadata parsing, and Wave 2D UnitOfWork rollback', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_w2d_fts',
      projectId: 'proj_w2d_fts',
      folderId: 'folder_w2d_fts',
      userId: 'user_w2d_fts',
      workspaceName: 'Hexagonal Hub',
    });

    try {
      const ftsDoc = await persistence.repositories.documents.create({
        name: 'SQLite Blueprint',
        rawContent: 'Uses hexagonal FTS5 tokenization for C++ AND OR lookups',
        authorId: 'user_w2d_fts',
        projectId: 'proj_w2d_fts',
      });
      const symbolDoc = await persistence.repositories.documents.create({
        name: 'Wildcard 100%_Spec',
        rawContent: 'Contains literal foo:bar pattern',
        authorId: 'user_w2d_fts',
        projectId: 'proj_w2d_fts',
      });

      const directFtsRows = await executor.query<{ id: string }>(
        `SELECT d."id"
         FROM "documents_fts" f
         INNER JOIN "Document" d ON d."rowid" = f."rowid"
         WHERE "documents_fts" MATCH ?`,
        ['"hexagonal"*'],
      );
      expect(directFtsRows).toEqual([{ id: ftsDoc.id }]);

      const ftsHit = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_fts'],
        query: 'hexagonal',
        entityType: 'document',
        limit: 5,
      });
      expect(ftsHit.map((r) => r.id)).toEqual([ftsDoc.id]);

      const infixHit = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_fts'],
        query: 'lprint',
        entityType: 'document',
        limit: 5,
      });
      expect(infixHit).toEqual([]);

      const substringHit = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_fts'],
        query: 'uepri',
        entityType: 'document',
        limit: 5,
      });
      expect(substringHit.map((r) => r.id)).toEqual([ftsDoc.id]);

      const operatorSafeHit = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_fts'],
        query: 'C++ AND OR',
        entityType: 'document',
        limit: 5,
      });
      expect(operatorSafeHit.map((r) => r.id)).toEqual([ftsDoc.id]);

      const escapedLikeHit = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_fts'],
        query: '100%_S',
        entityType: 'document',
        limit: 5,
      });
      expect(escapedLikeHit.map((r) => r.id)).toEqual([symbolDoc.id]);

      const punctuationMismatchFiltered =
        await persistence.repositories.workspaceSearch.searchEntities({
          organizationIds: ['ws_w2d_fts'],
          query: 'foo:bar',
          entityType: 'document',
          limit: 5,
        });
      expect(punctuationMismatchFiltered.map((r) => r.id)).toEqual([symbolDoc.id]);

      expect(
        await persistence.repositories.workspaceSearch.searchEntities({
          organizationIds: ['ws_w2d_fts'],
          query: 'hexagonal',
          limit: 0,
        }),
      ).toEqual([]);
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: [],
          hint: 'ws_w2d_fts',
          type: 'workspace',
          treatAsId: true,
        }),
      ).toBeNull();
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_fts'],
          hint: 'Hexagonal',
          type: 'workspace',
          treatAsId: false,
        }),
      ).toEqual({ id: 'ws_w2d_fts', name: 'Hexagonal Hub' });
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_fts'],
          hint: 'folder_w2d_fts',
          type: 'folder',
          treatAsId: true,
        }),
      ).toEqual({ id: 'folder_w2d_fts', name: 'Default Folder' });
      expect(
        await persistence.repositories.workspaceSearch.listRecentActivity({
          userId: 'user_w2d_fts',
          organizationIds: ['ws_w2d_fts'],
          limitPerType: 0,
        }),
      ).toEqual([]);

      await executor.execute(
        `INSERT INTO "Notification" (
           "id", "userId", "actorId", "type", "message", "action", "metadata", "read", "createdAt"
         ) VALUES ('notif_bad_json', 'user_w2d_fts', 'user_w2d_fts', 'SYS', 'Bad meta', 'NONE', '{bad-json', 0, '2026-01-01T00:00:00.000Z')`,
      );
      await executor.execute(
        `INSERT INTO "Notification" (
           "id", "userId", "actorId", "type", "message", "action", "metadata", "read", "createdAt"
         ) VALUES ('notif_arr_json', 'user_w2d_fts', 'user_w2d_fts', 'SYS', 'Arr meta', 'NONE', '[1,2]', 1, '2026-01-01T00:00:01.000Z')`,
      );
      const listed = await persistence.repositories.notifications.listByUser('user_w2d_fts');
      expect(listed.find((n) => n.id === 'notif_bad_json')?.metadata).toEqual({});
      expect(listed.find((n) => n.id === 'notif_arr_json')?.metadata).toEqual({});
      expect(listed.find((n) => n.id === 'notif_arr_json')?.read).toBe(true);
      expect(
        await persistence.repositories.notifications.listByUser('user_w2d_fts', 0),
      ).toEqual([]);

      await expect(
        persistence.unitOfWork.run(async (repos) => {
          await repos.notifications.create({
            id: 'notif_rb',
            userId: 'user_w2d_fts',
            actorId: 'user_w2d_fts',
            type: 'SYS',
            message: 'Rolled back',
            action: 'NONE',
          });
          throw new Error('Abort Wave 2D UoW');
        }),
      ).rejects.toThrow('Abort Wave 2D UoW');
      expect(
        (await persistence.repositories.notifications.listByUser('user_w2d_fts')).some(
          (n) => n.id === 'notif_rb',
        ),
      ).toBe(false);
    } finally {
      await executor.close();
    }
  });

  it('creates Phase 3 sync tables, indexes, FK cascades, and preserves legacy plugin_records', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_p3_schema',
      projectId: 'proj_p3_schema',
      userId: 'user_p3_schema',
    });

    try {
      const tables = await executor.query<{ name: string }>(
        `SELECT "name" FROM sqlite_master WHERE "type" = 'table'`,
      );
      const tableNames = new Set(tables.map((row) => row.name));
      for (const expected of [
        'PluginRecord',
        'plugin_records',
        'SyncCursor',
        'SyncChange',
      ]) {
        expect(tableNames.has(expected)).toBe(true);
      }

      const indexes = await executor.query<{ name: string }>(
        `SELECT "name" FROM sqlite_master WHERE "type" = 'index'`,
      );
      const indexNames = new Set(indexes.map((row) => row.name));
      for (const expected of [
        'PluginRecord_scope_idx',
        'SyncCursor_userId_workspaceId_idx',
        'SyncChange_workspaceId_entity_idx',
        'SyncChange_actorId_idx',
      ]) {
        expect(indexNames.has(expected)).toBe(true);
      }

      await persistence.pluginStorage.set(
        { workspaceId: 'ws_p3_schema', pluginId: 'legacy', namespace: 'ns' },
        'k',
        { ok: true },
      );
      await persistence.repositories.pluginRecords.upsert({
        workspaceId: 'ws_p3_schema',
        pluginId: 'modern',
        namespace: 'ns',
        key: 'k',
        value: { ok: true },
      });
      await persistence.repositories.sync.appendChange({
        workspaceId: 'ws_p3_schema',
        entityType: 'document',
        entityId: 'd1',
        operation: 'upsert',
        payload: { name: 'Doc' },
        mutationId: 'm1',
        actorId: 'user_p3_schema',
      });
      await persistence.repositories.sync.upsertCursor({
        workspaceId: 'ws_p3_schema',
        deviceId: 'dev1',
        userId: 'user_p3_schema',
        lastSeq: 1,
      });

      await executor.execute('DELETE FROM "Organization" WHERE "id" = ?', [
        'ws_p3_schema',
      ]);
      expect(await executor.query('SELECT "id" FROM "PluginRecord"')).toEqual([]);
      expect(await executor.query('SELECT "id" FROM "SyncCursor"')).toEqual([]);
      expect(await executor.query('SELECT "id" FROM "SyncChange"')).toEqual([]);
      expect(await executor.query('SELECT "key" FROM "plugin_records"')).toEqual([
        { key: 'k' },
      ]);
    } finally {
      await executor.close();
    }
  });

  it('covers Phase 3 idempotency, cursor merge rules, wildcard escaping, JSON safety, outbox errors, UoW rollback, and ID preservation', async () => {
    const executor = new NodeSqliteExecutor(':memory:');
    let currentMs = new Date('2026-01-01T00:00:00.000Z').getTime();
    const persistence = createSqlitePersistence(executor, {
      clock: { now: () => new Date(currentMs) },
    });
    await persistence.runMigrations();
    await persistence.seedWorkspace({
      workspaceId: 'ws_p3_edge',
      projectId: 'proj_p3_edge',
      userId: 'user_p3_edge',
    });

    try {
      const { sync, pluginRecords, projects, folders, documents, bookmarks } =
        persistence.repositories;

      const c1 = await sync.appendChange({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd1',
        operation: 'upsert',
        payload: { title: 'Original' },
        mutationId: 'dup_mut',
        actorId: 'user_p3_edge',
      });
      const dup = await sync.appendChange({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd1',
        operation: 'upsert',
        payload: { title: 'Duplicate' },
        mutationId: 'dup_mut',
        actorId: 'user_p3_edge',
      });
      expect(dup.id).toBe(c1.id);
      expect(dup.seq).toBe(1);
      expect(await sync.getLatestSeq('ws_p3_edge')).toBe(1);
      expect(await sync.listChangesSince('ws_p3_edge', 0, 0)).toEqual([]);
      expect(await sync.findChangesByMutationIds?.('ws_p3_edge', [])).toEqual(new Map());
      expect(await sync.findLatestChangesForEntities?.('ws_p3_edge', [])).toEqual(new Map());
      const byMut = await sync.findChangesByMutationIds?.('ws_p3_edge', ['dup_mut', 'missing']);
      expect(byMut?.get('dup_mut')?.id).toBe(c1.id);
      const fast = await sync.appendChange({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd1',
        operation: 'upsert',
        payload: { title: 'Fast' },
        mutationId: 'fast_mut',
        actorId: 'user_p3_edge',
        seq: 10,
        skipDuplicateCheck: true,
      });
      expect(fast.seq).toBe(10);
      const latestMap = await sync.findLatestChangesForEntities?.('ws_p3_edge', [
        { entityType: 'document', entityId: 'd1' },
      ]);
      expect(latestMap?.get('document:d1')?.mutationId).toBe('fast_mut');

      await executor.execute(
        `INSERT INTO "SyncChange" (
           "id", "workspaceId", "seq", "entityType", "entityId", "operation",
           "payload", "mutationId", "deviceId", "actorId", "baseVersion",
           "serverVersion", "createdAt"
         ) VALUES
         ('sc_bad', 'ws_p3_edge', 2, 'document', 'd2', 'upsert', '{bad', 'm_bad', NULL, 'user_p3_edge', NULL, 1, '2026-01-01T00:00:00.000Z'),
         ('sc_arr', 'ws_p3_edge', 3, 'document', 'd3', 'upsert', '[1,2]', 'm_arr', NULL, 'user_p3_edge', 4, 5, '2026-01-01T00:00:00.000Z')`,
      );
      const loaded = await sync.listChangesSince('ws_p3_edge', 1);
      expect(loaded.map((c) => c.payload)).toEqual([{}, {}, { title: 'Fast' }]);
      expect(loaded[1]?.baseVersion).toBe(4);
      expect(loaded[1]?.serverVersion).toBe(5);

      const t0 = new Date('2026-01-01T00:00:00.000Z');
      const tPush = new Date('2026-01-01T00:05:00.000Z');
      await sync.upsertCursor({
        workspaceId: 'ws_p3_edge',
        deviceId: 'dev_x',
        userId: 'user_p3_edge',
        lastSeq: 1,
        lastPulledAt: t0,
        lastPushedAt: tPush,
      });
      currentMs += 600_000;
      const keptTimestamps = await sync.upsertCursor({
        workspaceId: 'ws_p3_edge',
        deviceId: 'dev_x',
        userId: 'user_p3_edge',
        lastSeq: 3,
      });
      expect(keptTimestamps.lastPulledAt.toISOString()).toBe(t0.toISOString());
      expect(keptTimestamps.lastPushedAt?.toISOString()).toBe(tPush.toISOString());

      const clearedPush = await sync.upsertCursor({
        workspaceId: 'ws_p3_edge',
        deviceId: 'dev_x',
        userId: 'user_p3_edge',
        lastSeq: 3,
        lastPushedAt: null,
      });
      expect(clearedPush.lastPushedAt).toBeNull();

      await pluginRecords.upsert({
        workspaceId: 'ws_p3_edge',
        pluginId: 'p1',
        namespace: 'ns',
        key: '100%_match',
        value: undefined,
      });
      await pluginRecords.upsert({
        workspaceId: 'ws_p3_edge',
        pluginId: 'p1',
        namespace: 'ns',
        key: '100X_other',
        value: 'nope',
      });
      expect(
        await pluginRecords.listKeys({
          workspaceId: 'ws_p3_edge',
          pluginId: 'p1',
          namespace: 'ns',
          prefix: '100%_',
        }),
      ).toEqual(['100%_match']);
      expect(
        (
          await pluginRecords.get({
            workspaceId: 'ws_p3_edge',
            pluginId: 'p1',
            namespace: 'ns',
            key: '100%_match',
          })
        )?.value,
      ).toBeNull();

      await executor.execute(
        `INSERT INTO "PluginRecord" (
           "id", "workspaceId", "pluginId", "namespace", "key", "value", "version", "updatedAt", "deletedAt"
         ) VALUES ('pr_bad', 'ws_p3_edge', 'p1', 'ns', 'corrupt', '{bad', 1, '2026-01-01T00:00:00.000Z', NULL)`,
      );
      expect(
        (
          await pluginRecords.get({
            workspaceId: 'ws_p3_edge',
            pluginId: 'p1',
            namespace: 'ns',
            key: 'corrupt',
          })
        )?.value,
      ).toBeNull();

      await persistence.outbox.markFailed([], 'ignored');
      const outboxEntry = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd1',
        operation: 'upsert',
        payload: { id: 'd1' },
      });
      await persistence.outbox.markFailed([outboxEntry.id], 'boom');
      const failedRows = await executor.query<{ status: string; error: string | null }>(
        'SELECT "status", "error" FROM "sync_outbox" WHERE "id" = ?',
        [outboxEntry.id],
      );
      expect(failedRows).toEqual([{ status: 'failed', error: 'boom' }]);
      expect(await persistence.outbox.countFailed?.('ws_p3_edge')).toBe(1);
      expect(await persistence.outbox.requeueFailed?.('ws_p3_edge')).toBe(1);
      expect(await persistence.outbox.countFailed?.('ws_p3_edge')).toBe(0);
      expect(await persistence.outbox.countPending('ws_p3_edge')).toBe(1);
      expect(await persistence.outbox.requeueFailed?.('ws_p3_edge')).toBe(0);

      // Coalescing repeated pending upserts keeps a single pending row with latest payload
      const firstDoc = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd_coal',
        operation: 'upsert',
        payload: { id: 'd_coal', name: 'Draft 1', content: [{ id: 'b1' }] },
      });
      const secondDoc = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd_coal',
        operation: 'upsert',
        payload: { id: 'd_coal', name: 'Draft 2', content: [{ id: 'b2' }] },
      });
      expect(secondDoc.id).toBe(firstDoc.id);
      const coalPending = (await persistence.outbox.listPending('ws_p3_edge', 50)).filter(
        (row) => row.entityId === 'd_coal',
      );
      expect(coalPending).toHaveLength(1);
      expect(coalPending[0]?.payload.name).toBe('Draft 2');

      // Partial document diffs (changes-only) do NOT clobber each other
      const diff1 = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd_diff',
        operation: 'upsert',
        payload: { changes: [{ id: 'blk-a' }] },
      });
      const diff2 = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd_diff',
        operation: 'upsert',
        payload: { changes: [{ id: 'blk-b' }] },
      });
      expect(diff2.id).not.toBe(diff1.id);

      // Board element bursts merge by element id preserving distinct elements
      const board1 = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'boardElement',
        entityId: 'board_coal',
        operation: 'upsert',
        payload: {
          boardId: 'board_coal',
          seq: 1,
          elements: [
            { id: 'el_a', x: 1 },
            { id: 'el_b', x: 2 },
          ],
        },
      });
      const board2 = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'boardElement',
        entityId: 'board_coal',
        operation: 'upsert',
        payload: {
          boardId: 'board_coal',
          seq: 2,
          elements: [
            { id: 'el_b', x: 20 },
            { id: 'el_c', x: 3 },
          ],
        },
      });
      expect(board2.id).toBe(board1.id);
      expect(board2.payload.seq).toBe(2);
      expect(board2.payload.elements).toEqual([
        { id: 'el_a', x: 1 },
        { id: 'el_b', x: 20 },
        { id: 'el_c', x: 3 },
      ]);

      // Synced and failed rows are never overwritten by a later append
      await persistence.outbox.markSynced([firstDoc.id]);
      const afterSyncDoc = await persistence.outbox.append({
        workspaceId: 'ws_p3_edge',
        entityType: 'document',
        entityId: 'd_coal',
        operation: 'upsert',
        payload: { id: 'd_coal', name: 'Draft 3', content: [{ id: 'b3' }] },
      });
      expect(afterSyncDoc.id).not.toBe(firstDoc.id);

      // Project graph includes fokeras and non-deleted boardElements scoped by workspace
      const graphBoard = await persistence.repositories.thoughtsBoards.create({
        projectId: 'proj_p3_edge',
        type: 'TEAM',
      });
      const elLive = await persistence.repositories.boardElements.create({
        thoughtsBoardId: graphBoard.id,
        type: 'card',
        index: 'a0',
        data: { title: 'Live Node' },
        version: 1,
        versionNonce: 1,
        seq: 1,
        isDeleted: false,
      });
      await persistence.repositories.boardElements.create({
        thoughtsBoardId: graphBoard.id,
        type: 'card',
        index: 'a1',
        data: { title: 'Deleted Node' },
        version: 1,
        versionNonce: 2,
        seq: 2,
        isDeleted: true,
      });
      const fokera = await persistence.repositories.fokeras.create({
        thoughtsBoardId: graphBoard.id,
        elementId: elLive.id,
        name: 'Core Idea',
        positionX: 0,
        positionY: 0,
        width: 200,
        height: 150,
      });
      const graphSnap = await persistence.repositories.projectGraph.loadSnapshot(
        'proj_p3_edge',
        'ws_p3_edge',
      );
      expect(graphSnap.fokeras).toEqual([
        { id: fokera.id, elementId: elLive.id, name: 'Core Idea' },
      ]);
      expect(graphSnap.boardElements).toEqual([
        {
          id: elLive.id,
          type: 'card',
          parentId: null,
          isDeleted: false,
          data: { title: 'Live Node' },
        },
      ]);
      const otherWsGraph = await persistence.repositories.projectGraph.loadSnapshot(
        'proj_p3_edge',
        'ws_unrelated',
      );
      expect(otherWsGraph.fokeras).toEqual([]);
      expect(otherWsGraph.boardElements).toEqual([]);

      await expect(
        persistence.unitOfWork.run(async (repos) => {
          await repos.sync.appendChange({
            workspaceId: 'ws_p3_edge',
            entityType: 'document',
            entityId: 'd_rb',
            operation: 'upsert',
            payload: {},
            mutationId: 'm_rb',
            actorId: 'user_p3_edge',
          });
          await repos.sync.upsertCursor({
            workspaceId: 'ws_p3_edge',
            deviceId: 'dev_rb',
            userId: 'user_p3_edge',
            lastSeq: 99,
          });
          await repos.pluginRecords.upsert({
            workspaceId: 'ws_p3_edge',
            pluginId: 'p_rb',
            namespace: 'ns',
            key: 'k_rb',
            value: 1,
          });
          throw new Error('Abort Phase 3 UoW');
        }),
      ).rejects.toThrow('Abort Phase 3 UoW');

      expect(await sync.findChangeByMutationId('ws_p3_edge', 'm_rb')).toBeNull();
      expect(await sync.getCursor('ws_p3_edge', 'dev_rb')).toBeNull();
      expect(
        await pluginRecords.get({
          workspaceId: 'ws_p3_edge',
          pluginId: 'p_rb',
          namespace: 'ns',
          key: 'k_rb',
        }),
      ).toBeNull();

      const p = await projects.create({
        id: 'proj_sync_fixed',
        name: 'Synced Project',
        authorId: 'user_p3_edge',
        organizationId: 'ws_p3_edge',
      });
      const f = await folders.create({
        id: 'fold_sync_fixed',
        name: 'Synced Folder',
        authorId: 'user_p3_edge',
        projectId: p.id,
      });
      const d = await documents.create({
        id: 'doc_sync_fixed',
        name: 'Synced Doc',
        authorId: 'user_p3_edge',
        projectId: p.id,
        folderId: f.id,
      });
      const b = await bookmarks.create({
        id: 'bm_sync_fixed',
        userId: 'user_p3_edge',
        documentId: d.id,
        projectId: p.id,
      });
      expect([p.id, f.id, d.id, b.id]).toEqual([
        'proj_sync_fixed',
        'fold_sync_fixed',
        'doc_sync_fixed',
        'bm_sync_fixed',
      ]);
    } finally {
      await executor.close();
    }
  });
});
