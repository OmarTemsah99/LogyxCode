import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { createPool, type Pool } from 'mysql2/promise';
import {
  BoardType,
  CapabilityDeniedError,
  createBookmarksPlugin,
  createDocumentsPlugin,
  createUploadsPlugin,
  ForbiddenError,
  LogyxKernel,
  UPLOAD_BUCKET_MAP,
  UploadContext,
  UploadType,
  ValidationError,
  type ActorContext,
  type DocumentEntity,
  type LogyxPlugin,
  type NotificationDispatchPort,
  type QueryDefinition,
  type UploadEntity,
} from '@logyx/core';
import {
  definePhase3SyncContractTests,
  defineRepositoryContractTests,
  defineWave2aRepositoryContractTests,
  defineWave2bRepositoryContractTests,
  defineWave2cRepositoryContractTests,
  defineWave2dRepositoryContractTests,
} from '@logyx/core/testing';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import { NoopCryptoAdapter } from '@logyx/adapters-infra/crypto/noop';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { InMemoryEventBusAdapter } from '@logyx/adapters-infra/events/memory';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { createId } from '@paralleldrive/cuid2';
import {
  createMysqlPersistence,
  Mysql2Executor,
  MysqlOutboxAdapter,
  MysqlPluginStorageAdapter,
  runMysqlMigrations,
} from '../index.js';
import {
  parseJsonObject,
  parseJsonSafe,
  toMysqlDateTime,
  toNullableJsonString,
} from '../repositories/row-mappers.js';

const MYSQL_TEST_URL = process.env.MYSQL_TEST_URL;

const DATA_TABLES: readonly string[] = [
  'SyncChange',
  'SyncCursor',
  'PluginRecord',
  'Notification',
  'Session',
  'TicketWatcher',
  'TicketFokeraLink',
  'TicketDocumentLink',
  'TicketComment',
  'TicketAttachment',
  'TicketAssignee',
  'KanbanTicket',
  'KanbanColumn',
  'DocumentOperation',
  'DocumentLink',
  'Bookmark',
  'Upload',
  'BoardElement',
  'Fokera',
  'ThoughtBubble',
  'ThoughtsBoard',
  'Document',
  'Folder',
  'Project',
  'Member',
  'ApiKey',
  'Organization',
  'User',
  'sync_outbox',
  'plugin_records',
];

async function truncateAllDataTables(pool: Pool): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of DATA_TABLES) {
      await conn.query(`TRUNCATE TABLE \`${table}\``);
    }
  } finally {
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    } finally {
      conn.release();
    }
  }
}

interface ReadingTimeStats {
  readonly documentId: string;
  readonly wordCount: number;
  readonly readingTimeMinutes: number;
}

const WORDS_PER_MINUTE = 200;

function createInputSchema<T>(
  validate: (input: unknown) => T | null,
): QueryDefinition<T, unknown>['inputSchema'] {
  return {
    safeParse(input: unknown) {
      const parsed = validate(input);
      if (parsed === null) {
        return { success: false, error: { issues: [{ message: 'Invalid input' }] } };
      }
      return { success: true, data: parsed };
    },
  } as unknown as QueryDefinition<T, unknown>['inputSchema'];
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function extractDocumentText(doc: DocumentEntity): string {
  if (typeof doc.rawContent === 'string' && doc.rawContent.trim().length > 0) {
    return doc.rawContent;
  }
  return doc.name;
}

function createReadingTimeStatsPlugin(workspaceId: string): LogyxPlugin {
  let hookDisposers: Array<() => void> = [];
  let ctxRef: Parameters<LogyxPlugin['setup']>[0] | null = null;

  const computeAndSave = async (output: unknown): Promise<void> => {
    if (!ctxRef || !output || typeof output !== 'object') {
      return;
    }
    const doc = output as DocumentEntity;
    if (!doc.id) {
      return;
    }
    const wordCount = countWords(extractDocumentText(doc));
    const stats: ReadingTimeStats = {
      documentId: doc.id,
      wordCount,
      readingTimeMinutes: Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE)),
    };
    await ctxRef.adapters.storage.set(
      { workspaceId, pluginId: 'reading-time-stats', namespace: 'stats' },
      doc.id,
      stats,
    );
  };

  const attachHooks = (): void => {
    if (!ctxRef || hookDisposers.length > 0) {
      return;
    }
    hookDisposers = [
      ctxRef.registerHook('after:documents.create', (event) => computeAndSave(event.output)),
      ctxRef.registerHook('after:documents.update', (event) => computeAndSave(event.output)),
    ];
  };

  const detachHooks = (): void => {
    for (const dispose of hookDisposers) {
      dispose();
    }
    hookDisposers = [];
  };

  return {
    id: 'reading-time-stats',
    name: 'Reading Time Stats',
    version: '1.0.0',
    permissions: ['storage', 'hooks'],
    setup(ctx): void {
      ctxRef = ctx;
      ctx.registerQuery<{ documentId: string }, ReadingTimeStats | null>({
        name: 'reading-time-stats.getStats',
        inputSchema: createInputSchema((raw) => {
          if (!raw || typeof raw !== 'object') {
            return null;
          }
          const rec = raw as Record<string, unknown>;
          return typeof rec.documentId === 'string' && rec.documentId.length > 0
            ? { documentId: rec.documentId }
            : null;
        }),
        handler: async (input) =>
          ctx.adapters.storage.get<ReadingTimeStats>(
            { workspaceId, pluginId: 'reading-time-stats', namespace: 'stats' },
            input.documentId,
          ),
      });
    },
    onEnable: attachHooks,
    onDisable: detachHooks,
    onShutdown: detachHooks,
  };
}

function createRoguePlugin(workspaceId: string): LogyxPlugin {
  return {
    id: 'rogue-plugin',
    name: 'Rogue Plugin',
    version: '1.0.0',
    permissions: ['storage'],
    setup(ctx): void {
      ctx.registerCommand<Record<string, never>, void>({
        name: 'rogue.tryWriteDocument',
        inputSchema: createInputSchema(() => ({})),
        handler: async () => {
          await ctx.adapters.repos.documents.create({
            name: 'Unauthorized',
            authorId: 'user_mysql_e2e',
            projectId: 'proj_mysql_e2e',
          });
        },
      });
      ctx.registerQuery<Record<string, never>, unknown>({
        name: 'rogue.tryReadOtherPluginStorage',
        inputSchema: createInputSchema(() => ({})),
        handler: async () =>
          ctx.adapters.storage.get(
            { workspaceId, pluginId: 'reading-time-stats', namespace: 'stats' },
            'any-doc',
          ),
      });
    },
  };
}

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const SPOOFED_PNG_BYTES = new TextEncoder().encode('<script>alert(1)</script>');

const describeMysql = MYSQL_TEST_URL ? describe : describe.skip;

describeMysql('MySQL 9 Adapter Live Suite', () => {
  let pool: Pool;
  let executor: Mysql2Executor;
  let tempDir = '';

  beforeAll(async () => {
    pool = createPool({
      uri: MYSQL_TEST_URL,
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 5,
    });
    executor = new Mysql2Executor({ pool });
    await runMysqlMigrations(executor);
    tempDir = await mkdtemp(join(tmpdir(), 'logyx-mysql-e2e-blobs-'));
  });

  afterAll(async () => {
    if (pool) {
      await truncateAllDataTables(pool);
      await executor.close();
      await pool.end();
    }
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  defineRepositoryContractTests('MySQL 9 (Mysql2Executor)', async () => {
    await truncateAllDataTables(pool);
    const persistence = createMysqlPersistence(executor);
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      seedWorkspace: (seed) => persistence.seedWorkspace(seed),
      dispose: async () => {
        await truncateAllDataTables(pool);
      },
    };
  });

  defineWave2aRepositoryContractTests('MySQL 9 (Mysql2Executor)', async () => {
    await truncateAllDataTables(pool);
    const persistence = createMysqlPersistence(executor);
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      seedOrganizationsAndMembers: async (seed) => {
        await executor.transaction(async (tx) => {
          const userNow = seed.orgACreatedAt.toISOString();
          await tx.execute(
            `INSERT INTO \`User\` (\`id\`, \`name\`, \`email\`, \`emailVerified\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, 1, ?, ?), (?, ?, ?, 1, ?, ?)`,
            [
              seed.userId,
              'User One',
              `${seed.userId}@w2a.test`,
              userNow,
              userNow,
              seed.otherUserId,
              'User Two',
              `${seed.otherUserId}@w2a.test`,
              userNow,
              userNow,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Organization\` (\`id\`, \`name\`, \`slug\`, \`createdAt\`)
             VALUES (?, ?, ?, ?), (?, ?, ?, ?)`,
            [
              seed.orgAId,
              'Org A',
              seed.orgAId,
              seed.orgACreatedAt.toISOString(),
              seed.orgBId,
              'Org B',
              seed.orgBId,
              seed.orgBCreatedAt.toISOString(),
            ],
          );
          await tx.execute(
            `INSERT INTO \`Member\` (\`id\`, \`organizationId\`, \`userId\`, \`email\`, \`role\`, \`createdAt\`)
             VALUES (?, ?, ?, ?, 'owner', ?), (?, ?, ?, ?, 'owner', ?), (?, ?, ?, ?, 'member', ?)`,
            [
              createId(),
              seed.orgAId,
              seed.userId,
              `${seed.userId}@w2a.test`,
              seed.memberACreatedAt.toISOString(),
              createId(),
              seed.orgBId,
              seed.userId,
              `${seed.userId}@w2a.test`,
              seed.memberBCreatedAt.toISOString(),
              createId(),
              seed.orgAId,
              seed.otherUserId,
              `${seed.otherUserId}@w2a.test`,
              seed.otherMemberCreatedAt.toISOString(),
            ],
          );
        });
      },
      dispose: async () => {
        await truncateAllDataTables(pool);
      },
    };
  });

  defineWave2bRepositoryContractTests('MySQL 9 (Mysql2Executor)', async () => {
    await truncateAllDataTables(pool);
    let currentMs = Date.parse('2026-06-01T00:00:00.000Z');
    const persistence = createMysqlPersistence(executor, {
      clock: { now: () => new Date(currentMs) },
    });
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      advanceTime: (ms: number) => {
        currentMs += ms;
      },
      seedWorkspace: async (seed) => {
        const now = new Date(currentMs).toISOString();
        await executor.transaction(async (tx) => {
          await tx.execute(
            `INSERT INTO \`User\` (\`id\`, \`name\`, \`email\`, \`emailVerified\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, 1, ?, ?), (?, ?, ?, 1, ?, ?)`,
            [
              seed.userId,
              'User One',
              `${seed.userId}@w2b.test`,
              now,
              now,
              seed.otherUserId,
              'User Two',
              `${seed.otherUserId}@w2b.test`,
              now,
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Organization\` (\`id\`, \`name\`, \`slug\`, \`createdAt\`)
             VALUES (?, ?, ?, ?), (?, ?, ?, ?)`,
            [
              seed.orgAId,
              'Org A',
              seed.orgAId,
              now,
              seed.orgBId,
              'Org B',
              seed.orgBId,
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Member\` (\`id\`, \`organizationId\`, \`userId\`, \`email\`, \`role\`, \`createdAt\`)
             VALUES (?, ?, ?, ?, 'owner', ?), (?, ?, ?, ?, 'owner', ?)`,
            [
              createId(),
              seed.orgAId,
              seed.userId,
              `${seed.userId}@w2b.test`,
              now,
              createId(),
              seed.orgBId,
              seed.userId,
              `${seed.userId}@w2b.test`,
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Project\` (\`id\`, \`name\`, \`authorId\`, \`organizationId\`, \`position\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, ?, 0, ?, ?), (?, ?, ?, ?, 1, ?, ?), (?, ?, ?, ?, 0, ?, ?)`,
            [
              seed.projectA1Id,
              'Project A1',
              seed.userId,
              seed.orgAId,
              now,
              now,
              seed.projectA2Id,
              'Project A2',
              seed.userId,
              seed.orgAId,
              now,
              now,
              seed.projectB1Id,
              'Project B1',
              seed.userId,
              seed.orgBId,
              now,
              now,
            ],
          );
        });
      },
      dispose: async () => {
        await truncateAllDataTables(pool);
      },
    };
  });

  defineWave2cRepositoryContractTests('MySQL 9 (Mysql2Executor)', async () => {
    await truncateAllDataTables(pool);
    let currentMs = Date.parse('2026-08-01T00:00:00.000Z');
    const persistence = createMysqlPersistence(executor, {
      clock: { now: () => new Date(currentMs) },
    });
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      advanceTime: (ms: number) => {
        currentMs += ms;
      },
      seedKanbanWorkspace: async (seed) => {
        const now = new Date(currentMs).toISOString();
        await executor.transaction(async (tx) => {
          await tx.execute(
            `INSERT INTO \`User\` (\`id\`, \`name\`, \`email\`, \`emailVerified\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, 1, ?, ?), (?, ?, ?, 1, ?, ?)`,
            [
              seed.userId,
              'Kanban User One',
              `${seed.userId}@w2c.test`,
              now,
              now,
              seed.otherUserId,
              'Kanban User Two',
              `${seed.otherUserId}@w2c.test`,
              now,
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Organization\` (\`id\`, \`name\`, \`slug\`, \`createdAt\`)
             VALUES (?, ?, ?, ?)`,
            [seed.orgAId, 'Kanban Org A', seed.orgAId, now],
          );
          await tx.execute(
            `INSERT INTO \`Member\` (\`id\`, \`organizationId\`, \`userId\`, \`email\`, \`role\`, \`createdAt\`)
             VALUES (?, ?, ?, ?, 'owner', ?), (?, ?, ?, ?, 'member', ?)`,
            [
              createId(),
              seed.orgAId,
              seed.userId,
              `${seed.userId}@w2c.test`,
              now,
              createId(),
              seed.orgAId,
              seed.otherUserId,
              `${seed.otherUserId}@w2c.test`,
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Project\` (\`id\`, \`name\`, \`authorId\`, \`organizationId\`, \`position\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, ?, 0, ?, ?), (?, ?, ?, ?, 1, ?, ?)`,
            [
              seed.projectA1Id,
              'Kanban Project A1',
              seed.userId,
              seed.orgAId,
              now,
              now,
              seed.projectA2Id,
              'Kanban Project A2',
              seed.userId,
              seed.orgAId,
              now,
              now,
            ],
          );
        });
      },
      dispose: async () => {
        await truncateAllDataTables(pool);
      },
    };
  });

  defineWave2dRepositoryContractTests('MySQL 9 (Mysql2Executor)', async () => {
    await truncateAllDataTables(pool);
    let currentMs = Date.parse('2026-10-01T00:00:00.000Z');
    const persistence = createMysqlPersistence(executor, {
      clock: { now: () => new Date(currentMs) },
    });
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      advanceTime: (ms: number) => {
        currentMs += ms;
      },
      seedWave2dWorkspace: async (seed) => {
        const now = new Date(currentMs).toISOString();
        await executor.transaction(async (tx) => {
          await tx.execute(
            `INSERT INTO \`User\` (\`id\`, \`name\`, \`email\`, \`emailVerified\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, 1, ?, ?), (?, ?, ?, 1, ?, ?), (?, NULL, ?, 1, ?, ?)`,
            [
              seed.userId,
              'Wave2D User',
              'wave2d@logyx.dev',
              now,
              now,
              seed.otherUserId,
              'Wave2D Actor',
              'actor@logyx.dev',
              now,
              now,
              seed.emailOnlyActorId,
              'emailonly@logyx.dev',
              now,
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Organization\` (\`id\`, \`name\`, \`slug\`, \`createdAt\`)
             VALUES (?, ?, ?, ?), (?, ?, ?, ?)`,
            [
              seed.orgAId,
              'Alpha Workspace',
              'org-a',
              now,
              seed.orgBId,
              'Beta Workspace',
              'org-b',
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Member\` (\`id\`, \`organizationId\`, \`userId\`, \`email\`, \`role\`, \`createdAt\`)
             VALUES (?, ?, ?, ?, 'owner', ?), (?, ?, ?, ?, 'owner', ?)`,
            [
              createId(),
              seed.orgAId,
              seed.userId,
              'wave2d@logyx.dev',
              now,
              createId(),
              seed.orgBId,
              seed.otherUserId,
              'actor@logyx.dev',
              now,
            ],
          );
          await tx.execute(
            `INSERT INTO \`Project\` (\`id\`, \`name\`, \`authorId\`, \`organizationId\`, \`position\`, \`createdAt\`, \`updatedAt\`)
             VALUES (?, ?, ?, ?, 0, ?, ?), (?, ?, ?, ?, 1, ?, ?), (?, ?, ?, ?, 0, ?, ?)`,
            [
              seed.projectA1Id,
              'Alpha Project A1',
              seed.userId,
              seed.orgAId,
              now,
              now,
              seed.projectA2Id,
              'Beta Project A2',
              seed.userId,
              seed.orgAId,
              now,
              now,
              seed.projectB1Id,
              'Alpha Project B1',
              seed.otherUserId,
              seed.orgBId,
              now,
              now,
            ],
          );
        });
      },
      seedSession: async (session) => {
        const updatedAt = toMysqlDateTime(session.updatedAt);
        const expiresAt = toMysqlDateTime(
          new Date(session.updatedAt.getTime() + 86_400_000),
        );
        await executor.execute(
          `INSERT INTO \`Session\` (\`id\`, \`expiresAt\`, \`token\`, \`createdAt\`, \`updatedAt\`, \`userId\`, \`activeOrganizationId\`)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            session.id,
            expiresAt,
            `tok_${session.id}`,
            updatedAt,
            updatedAt,
            session.userId,
            session.activeOrganizationId,
          ],
        );
      },
      dispose: async () => {
        await truncateAllDataTables(pool);
      },
    };
  });

  definePhase3SyncContractTests('MySQL 9 (Mysql2Executor)', async () => {
    await truncateAllDataTables(pool);
    let currentMs = Date.parse('2026-12-01T00:00:00.000Z');
    const clock = { now: () => new Date(currentMs) };
    const persistence = createMysqlPersistence(executor, { clock });
    return {
      sync: persistence.repositories.sync,
      pluginRecords: persistence.repositories.pluginRecords,
      outbox: persistence.outbox,
      clock,
      seedWorkspace: (workspaceId, userId) =>
        persistence.seedWorkspace({
          workspaceId,
          projectId: `proj_${workspaceId}`,
          userId,
        }),
      advanceTime: (ms: number) => {
        currentMs += ms;
      },
      dispose: async () => {
        await truncateAllDataTables(pool);
      },
    };
  });

  describe('MySQL 9 – Migrations, Savepoints, FULLTEXT, Storage, Outbox & Extended Repos', () => {
    beforeEach(async () => {
      await truncateAllDataTables(pool);
    });

    it('runs migrations idempotently and supports URI/options constructors', async () => {
      const rerun = await runMysqlMigrations(executor);
      expect(rerun).toEqual([]);

      const tableRows = await executor.query<{ ENGINE: string; TABLE_COLLATION: string }>(
        `SELECT \`ENGINE\`, \`TABLE_COLLATION\`
         FROM \`information_schema\`.\`TABLES\`
         WHERE \`TABLE_SCHEMA\` = DATABASE() AND \`TABLE_NAME\` = 'Document'`,
      );
      expect(tableRows[0]?.ENGINE).toBe('InnoDB');
      expect(tableRows[0]?.TABLE_COLLATION).toBe('utf8mb4_unicode_ci');

      const ownedByUri = new Mysql2Executor(MYSQL_TEST_URL ?? '');
      try {
        const versionRows = await ownedByUri.query<{ version: string }>(
          'SELECT VERSION() AS `version`',
        );
        expect(versionRows[0]?.version).toMatch(/^9\./);
      } finally {
        await ownedByUri.close();
      }
    });

    it('supports nested savepoints where inner rollback preserves outer commit', async () => {
      const persistence = createMysqlPersistence(executor);
      await persistence.seedWorkspace({
        workspaceId: 'ws_sp',
        projectId: 'proj_sp',
        userId: 'user_sp',
      });

      await executor.transaction(async (tx) => {
        const txPersistence = createMysqlPersistence(tx);
        await txPersistence.repositories.documents.create({
          name: 'Outer Kept',
          authorId: 'user_sp',
          projectId: 'proj_sp',
        });

        await expect(
          tx.transaction(async (innerTx) => {
            const innerPersistence = createMysqlPersistence(innerTx);
            await innerPersistence.repositories.documents.create({
              name: 'Inner Rolled Back',
              authorId: 'user_sp',
              projectId: 'proj_sp',
            });
            throw new Error('Abort inner');
          }),
        ).rejects.toThrow('Abort inner');

        const locked = await txPersistence.repositories.documents.list({
          workspaceId: 'ws_sp',
          projectId: 'proj_sp',
        });
        expect(locked.map((d) => d.name)).toEqual(['Outer Kept']);
        if (locked[0]) {
          const forUpdateDoc = await txPersistence.repositories.documents.findById(
            locked[0].id,
            { forUpdate: true },
          );
          expect(forUpdateDoc?.name).toBe('Outer Kept');
        }
      });

      const docs = await persistence.repositories.documents.list({
        workspaceId: 'ws_sp',
        projectId: 'proj_sp',
      });
      expect(docs.map((d) => d.name)).toEqual(['Outer Kept']);
    });

    it('queries FULLTEXT idx_document_fts across insert, update, and delete', async () => {
      const persistence = createMysqlPersistence(executor);
      await persistence.seedWorkspace({
        workspaceId: 'ws_fts',
        projectId: 'proj_fts',
        userId: 'user_fts',
      });

      const doc = await persistence.repositories.documents.create({
        name: 'Architecture Blueprint',
        rawContent: 'Hexagonal kernel design with MySQL InnoDB persistence',
        authorId: 'user_fts',
        projectId: 'proj_fts',
      });

      const findByTerm = (term: string) =>
        executor.query<{ id: string }>(
          `SELECT \`id\` FROM \`Document\`
           WHERE MATCH(\`name\`, \`rawContent\`) AGAINST (? IN NATURAL LANGUAGE MODE)`,
          [term],
        );

      expect(await findByTerm('hexagonal')).toEqual([{ id: doc.id }]);
      expect(await findByTerm('blueprint')).toEqual([{ id: doc.id }]);

      await persistence.repositories.documents.update(doc.id, {
        name: 'Distributed Roadmap',
        rawContent: 'Replication topology and fulltext indexing',
      });
      expect(await findByTerm('hexagonal')).toEqual([]);
      expect(await findByTerm('replication')).toEqual([{ id: doc.id }]);
      expect(await findByTerm('roadmap')).toEqual([{ id: doc.id }]);

      await persistence.repositories.documents.hardDelete(doc.id);
      expect(await findByTerm('replication')).toEqual([]);
    });

    it('persists and scopes plugin records with LIKE wildcard escaping and JSON values', async () => {
      const storage = new MysqlPluginStorageAdapter(executor);
      const scopeA = { workspaceId: 'ws_1', pluginId: 'plug_a', namespace: 'stats' };
      const scopeB = { workspaceId: 'ws_1', pluginId: 'plug_b', namespace: 'stats' };

      await storage.set(scopeA, 'doc:1', { words: 10 });
      await storage.set(scopeA, 'doc:1', { words: 42 });
      await storage.set(scopeA, 'doc_2', { words: 5 });
      await storage.set(scopeA, '100%_match', { words: 99 });
      await storage.set(scopeA, 'pipe|key', { words: 1 });
      await storage.set(scopeA, 'slash\\key', { words: 2 });
      await storage.set(scopeA, 'explicit_null', null);
      await storage.set(scopeB, 'doc:1', { words: 7 });

      expect(await storage.get<{ words: number }>(scopeA, 'doc:1')).toEqual({ words: 42 });
      expect(await storage.get<{ words: number }>(scopeB, 'doc:1')).toEqual({ words: 7 });
      expect(await storage.get(scopeA, 'explicit_null')).toBeNull();
      expect(await storage.get(scopeA, 'missing')).toBeNull();

      expect(await storage.list(scopeA, 'doc:')).toEqual(['doc:1']);
      expect(await storage.list(scopeA, '100%_')).toEqual(['100%_match']);
      expect(await storage.list(scopeA, 'pipe|')).toEqual(['pipe|key']);
      expect(await storage.list(scopeA, 'slash\\')).toEqual(['slash\\key']);

      const allKeys = await storage.list(scopeA);
      expect(allKeys).toHaveLength(6);

      await storage.delete(scopeA, 'doc:1');
      expect(await storage.get(scopeA, 'doc:1')).toBeNull();
    });

    it('appends, lists pending in deterministic order, and marks outbox entries synced', async () => {
      let tick = 1_700_000_000_000;
      const outbox = new MysqlOutboxAdapter(executor, {
        now: () => new Date((tick += 1000)),
      });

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
    });

    it('covers extended document, upload, graph, pagination, and workspace-read methods', async () => {
      let tick = 1_750_000_000_000;
      const persistence = createMysqlPersistence(executor, {
        clock: { now: () => new Date((tick += 1000)) },
      });
      await persistence.seedWorkspace({
        workspaceId: 'ws_ext',
        projectId: 'proj_ext',
        folderId: 'folder_ext',
        userId: 'user_ext',
        role: 'owner',
      });

      const doc1 = await persistence.repositories.documents.create({
        name: 'First Spec',
        content: [{ id: '1', type: 'paragraph' }],
        rawContent: 'First body',
        authorId: 'user_ext',
        projectId: 'proj_ext',
        folderId: 'folder_ext',
      });
      const doc2 = await persistence.repositories.documents.create({
        name: 'Second Spec',
        content: [{ id: '2', type: 'paragraph' }],
        rawContent: 'Second body',
        authorId: 'user_ext',
        projectId: 'proj_ext',
      });

      expect((await persistence.repositories.documents.findBySid(doc1.sid))?.id).toBe(doc1.id);
      expect(doc2.sid).toBeGreaterThan(doc1.sid);

      const skippedOnly = await persistence.repositories.documents.list({
        workspaceId: 'ws_ext',
        skip: 1,
        includeContent: true,
      });
      expect(skippedOnly.map((d) => d.id)).toEqual([doc1.id]);
      expect(skippedOnly[0]?.content).toEqual([{ id: '1', type: 'paragraph' }]);

      const paged = await persistence.repositories.documents.list({
        workspaceId: 'ws_ext',
        take: 1,
        skip: 0,
      });
      expect(paged.map((d) => d.id)).toEqual([doc2.id]);

      await persistence.repositories.documents.update(doc1.id, {
        isPublic: true,
        shareToken: 'tok_mysql_share_1',
      });
      expect(
        (await persistence.repositories.documents.findByShareToken('tok_mysql_share_1'))?.id,
      ).toBe(doc1.id);

      const snapshot = await persistence.repositories.projectGraph.loadSnapshot(
        'proj_ext',
        'ws_ext',
      );
      expect(snapshot.documents).toHaveLength(2);

      const upload = await persistence.repositories.uploads.create({
        key: 'user_ext/avatar.png',
        url: 'local://avatar.png',
        filename: 'avatar.png',
        mimeType: 'image/png',
        size: 512,
        type: UploadType.IMAGE,
        context: UploadContext.USER_AVATAR,
        uploadedBy: 'user_ext',
        documentId: doc1.id,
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

      await persistence.repositories.documents.softDelete(
        doc2.id,
        new Date('2025-01-01T00:00:00.000Z'),
      );
      expect(
        await persistence.repositories.documents.purgeExpired(
          new Date('2025-02-01T00:00:00.000Z'),
        ),
      ).toBe(1);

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
      expect(await persistence.repositories.documents.deleteDeletedByAuthor('user_ext')).toBe(0);
      expect(await persistence.repositories.folders.deleteDeletedByAuthor('user_ext')).toBe(0);
      expect(await persistence.repositories.projects.deleteDeletedByAuthor('user_ext')).toBe(0);
      await persistence.repositories.folders.hardDelete('folder_ext');
      expect(await persistence.repositories.folders.findById('folder_ext')).toBeNull();
      await persistence.repositories.projects.hardDelete('proj_ext');
      expect(await persistence.repositories.projects.findById('proj_ext')).toBeNull();
    });

    it('applies 0002 migration column types, rolls back Wave 2A writes atomically, and cascades ApiKey deletes', async () => {
      const colRows = await executor.query<{ TABLE_NAME: string; COLUMN_NAME: string; DATA_TYPE: string }>(
        `SELECT \`TABLE_NAME\`, \`COLUMN_NAME\`, \`DATA_TYPE\`
         FROM \`information_schema\`.\`COLUMNS\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND ((\`TABLE_NAME\` = 'Organization' AND \`COLUMN_NAME\` = 'metadata')
             OR (\`TABLE_NAME\` = 'User' AND \`COLUMN_NAME\` = 'settings'))
         ORDER BY \`TABLE_NAME\``,
      );
      expect(colRows).toEqual([
        { TABLE_NAME: 'Organization', COLUMN_NAME: 'metadata', DATA_TYPE: 'longtext' },
        { TABLE_NAME: 'User', COLUMN_NAME: 'settings', DATA_TYPE: 'longtext' },
      ]);

      const persistence = createMysqlPersistence(executor);
      await persistence.seedWorkspace({
        workspaceId: 'ws_w2a_tx',
        projectId: 'proj_w2a_tx',
        userId: 'user_w2a_tx',
      });

      const createdKey = await persistence.repositories.apiKeys.create({
        name: 'Cascade Key',
        keyHash: 'cascade_hash_1',
        prefix: 'lyx_live_casc',
        userId: 'user_w2a_tx',
      });

      await expect(
        persistence.unitOfWork.run(async (txRepos) => {
          await txRepos.organizations.updateMetadata('ws_w2a_tx', '{"tier":"PRO"}');
          await txRepos.projects.create({
            name: 'Rolled Back Project',
            authorId: 'user_w2a_tx',
            organizationId: 'ws_w2a_tx',
          });
          await txRepos.folders.create({
            name: 'Rolled Back Folder',
            authorId: 'user_w2a_tx',
            projectId: 'proj_w2a_tx',
          });
          throw new Error('Rollback Wave 2A');
        }),
      ).rejects.toThrow('Rollback Wave 2A');

      expect((await persistence.repositories.organizations.findById('ws_w2a_tx'))?.metadata).toBeNull();
      expect(await persistence.repositories.projects.list({ organizationId: 'ws_w2a_tx' })).toHaveLength(1);
      expect(await persistence.repositories.folders.list({ projectId: 'proj_w2a_tx' })).toHaveLength(0);

      const proj = await persistence.repositories.projects.create({
        name: 'To Delete',
        authorId: 'user_w2a_tx',
        organizationId: 'ws_w2a_tx',
      });
      const folder = await persistence.repositories.folders.create({
        name: 'Folder No Project',
        authorId: 'user_w2a_tx',
        projectId: proj.id,
      });
      const folderWithoutProj = await persistence.repositories.folders.findById(folder.id, {
        includeProject: false,
      });
      expect(folderWithoutProj?.project).toBeUndefined();

      await persistence.repositories.folders.softDelete(folder.id, new Date('2026-01-01T00:00:00.000Z'));
      expect(await persistence.repositories.folders.deleteDeletedByAuthor('user_w2a_tx')).toBe(1);
      await persistence.repositories.projects.softDelete(proj.id, new Date('2026-01-01T00:00:00.000Z'));
      expect(await persistence.repositories.projects.deleteDeletedByAuthor('user_w2a_tx')).toBe(1);

      await expect(
        persistence.repositories.users.update('missing_u', { name: 'Nope' }),
      ).rejects.toThrow('User missing_u not found');
      await expect(
        persistence.repositories.organizations.updateMetadata('missing_o', null),
      ).rejects.toThrow('Organization missing_o not found');
      await expect(
        persistence.repositories.projects.update('missing_p', { name: 'Nope' }),
      ).rejects.toThrow('Project missing_p not found');
      await expect(
        persistence.repositories.folders.update('missing_f', { name: 'Nope' }),
      ).rejects.toThrow('Folder missing_f not found');

      await persistence.repositories.users.delete('user_w2a_tx');
      expect(await persistence.repositories.apiKeys.findByIdAndUser(createdKey.id, 'user_w2a_tx')).toBeNull();

      expect(toNullableJsonString(null)).toBeNull();
      expect(toNullableJsonString(undefined)).toBeNull();
      expect(toNullableJsonString('{"raw":true}')).toBe('{"raw":true}');
      expect(toNullableJsonString({ parsed: true })).toBe('{"parsed":true}');
    });

    it('covers Wave 2B migration metadata, JSON safety, empty IN batches, FKs, and error branches', async () => {
      const migrationRows = await executor.query<{ id: string }>(
        'SELECT `id` FROM `schema_migrations` ORDER BY `id` ASC',
      );
      expect(migrationRows.map((row) => row.id)).toEqual([
        '0001_init_pilot',
        '0002_wave2a_workspace_identity',
        '0003_wave2b_ideation_canvas',
        '0004_wave2c_kanban',
        '0005_wave2d_notifications_search',
        '0006_phase3_sync_engine',
      ]);

      const tableMeta = await executor.query<{
        TABLE_NAME: string;
        ENGINE: string;
        TABLE_COLLATION: string;
      }>(
        `SELECT \`TABLE_NAME\`, \`ENGINE\`, \`TABLE_COLLATION\`
         FROM \`information_schema\`.\`TABLES\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND \`TABLE_NAME\` IN ('ThoughtsBoard', 'BoardElement', 'ThoughtBubble', 'Fokera')
         ORDER BY \`TABLE_NAME\` ASC`,
      );
      expect(tableMeta).toEqual([
        { TABLE_NAME: 'BoardElement', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'Fokera', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'ThoughtBubble', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'ThoughtsBoard', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
      ]);

      const fixedNow = new Date('2026-07-01T12:00:00.000Z');
      const persistence = createMysqlPersistence(executor, {
        clock: { now: () => fixedNow },
      });
      await persistence.seedWorkspace({
        workspaceId: 'ws_w2b_ext',
        projectId: 'proj_w2b_ext',
        userId: 'user_w2b_ext',
      });
      await executor.execute(
        `INSERT INTO \`User\` (\`id\`, \`name\`, \`email\`, \`emailVerified\`, \`createdAt\`, \`updatedAt\`)
         VALUES ('user_w2b_ext_2', 'User Two', 'u2@w2b.test', 1, ?, ?)`,
        [fixedNow.toISOString(), fixedNow.toISOString()],
      );

      // Multiple nullable UNIQUE values (projectId=null, shareToken=null, elementId=null)
      const p1 = await persistence.repositories.thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId: 'user_w2b_ext',
      });
      const p2 = await persistence.repositories.thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId: 'user_w2b_ext_2',
      });
      expect(p1.projectId).toBeNull();
      expect(p2.shareToken).toBeNull();

      // Same-ms idempotent update must not throw false not-found
      const unchangedBoard = await persistence.repositories.thoughtsBoards.update(p1.id, {
        seq: 0,
        shareToken: null,
      });
      expect(unchangedBoard.seq).toBe(0);

      // Missing lookups return null
      expect(await persistence.repositories.thoughtsBoards.findById('missing_b')).toBeNull();
      expect(await persistence.repositories.thoughtsBoards.findByProjectId('missing_p')).toBeNull();
      expect(await persistence.repositories.thoughtsBoards.findByShareToken('missing_t')).toBeNull();
      expect(await persistence.repositories.thoughtBubbles.findById('missing_tb')).toBeNull();
      expect(await persistence.repositories.fokeras.findById('missing_f')).toBeNull();
      expect(await persistence.repositories.fokeras.findByElementId('missing_e')).toBeNull();

      // Empty batch arrays short-circuit cleanly
      expect(await persistence.repositories.thoughtsBoards.findByIds([])).toEqual([]);
      expect(await persistence.repositories.boardElements.createMany([])).toEqual([]);
      expect(await persistence.repositories.thoughtBubbles.findByIds([])).toEqual([]);
      expect(await persistence.repositories.thoughtBubbles.createMany([])).toEqual([]);
      expect(await persistence.repositories.thoughtBubbles.clearParentReference([])).toBe(0);
      expect(await persistence.repositories.thoughtBubbles.deleteByIds([])).toBe(0);
      expect(await persistence.repositories.fokeras.findByIds([])).toEqual([]);
      expect(await persistence.repositories.fokeras.findByElementIds([])).toEqual([]);
      expect(await persistence.repositories.fokeras.createMany([])).toEqual([]);
      expect(await persistence.repositories.fokeras.clearBubbleReference([])).toBe(0);
      expect(await persistence.repositories.fokeras.deleteByIds([])).toBe(0);
      expect(await persistence.repositories.fokeras.deleteByBubbleIds([])).toBe(0);

      // BoardElement quoted `index`, parent FK ON DELETE SET NULL, full update patch, and createdById FK
      const [parentEl, childEl] = await persistence.repositories.boardElements.createMany([
        {
          id: 'el_parent_ext',
          thoughtsBoardId: p1.id,
          type: 'frame',
          index: 'a0',
          data: { title: 'Frame' },
          version: 1,
          versionNonce: 1,
          seq: 1,
          isDeleted: false,
          createdById: 'user_w2b_ext_2',
        },
        {
          id: 'el_child_ext',
          thoughtsBoardId: p1.id,
          type: 'card',
          parentId: 'el_parent_ext',
          index: 'a1',
          data: { text: 'plain' },
          version: 1,
          versionNonce: 2,
          seq: 2,
          isDeleted: false,
        },
      ]);
      expect(parentEl?.id).toBe('el_parent_ext');
      expect(childEl?.parentId).toBe('el_parent_ext');

      const updatedEl = await persistence.repositories.boardElements.update('el_child_ext', {
        type: 'note',
        index: 'a2',
        parentId: 'el_parent_ext',
        data: { text: 'updated' },
        version: 2,
        versionNonce: 9,
        seq: 3,
        isDeleted: true,
      });
      expect(updatedEl.index).toBe('a2');
      expect(updatedEl.isDeleted).toBe(true);
      expect(updatedEl.versionNonce).toBe(9);

      await persistence.repositories.boardElements.deleteById('el_parent_ext');
      const [remainingEl] = await persistence.repositories.boardElements.listByBoard(p1.id);
      expect(remainingEl?.parentId).toBeNull();

      // Fokera JSON strings / empty string / primitives / null without double-parse crash
      const fText = await persistence.repositories.fokeras.create({
        thoughtsBoardId: p1.id,
        content: 'plain text content',
        positionX: 1,
        positionY: 2,
      });
      const fEmpty = await persistence.repositories.fokeras.create({
        thoughtsBoardId: p1.id,
        content: '',
        positionX: 3,
        positionY: 4,
      });
      const fBrace = await persistence.repositories.fokeras.create({
        thoughtsBoardId: p1.id,
        content: '{not-json',
        positionX: 5,
        positionY: 6,
      });
      const fNull = await persistence.repositories.fokeras.create({
        thoughtsBoardId: p1.id,
        positionX: 7,
        positionY: 8,
      });
      expect(fText.content).toBe('plain text content');
      expect(fEmpty.content).toBe('');
      expect(fBrace.content).toBe('{not-json');
      expect(fNull.content).toBeNull();

      const updatedFokera = await persistence.repositories.fokeras.update(fText.id, {
        elementId: 'el_f_ext',
        name: 'Updated Name',
        content: [{ type: 'paragraph', text: 'hi' }],
        positionX: 10,
        positionY: 20,
        width: 500,
        height: 400,
        color: '#123456',
        thoughtBubbleId: null,
      });
      expect(updatedFokera.width).toBe(500);
      expect(updatedFokera.color).toBe('#123456');

      // ThoughtBubble update with all fields + self-FK cascade to NULL
      const bubble = await persistence.repositories.thoughtBubbles.create({
        thoughtsBoardId: p1.id,
        positionX: 1,
        positionY: 2,
      });
      const updatedBubble = await persistence.repositories.thoughtBubbles.update(bubble.id, {
        label: 'Cluster X',
        color: '#00ff00',
        positionX: 50,
        positionY: 60,
        width: 700,
        height: 600,
        thoughtBubbleId: null,
      });
      expect(updatedBubble.width).toBe(700);
      expect(updatedBubble.height).toBe(600);

      // Update missing rows throw descriptive errors
      await expect(
        persistence.repositories.thoughtsBoards.update('missing_b', { seq: 1 }),
      ).rejects.toThrow('ThoughtsBoard missing_b not found');
      await expect(
        persistence.repositories.boardElements.update('missing_el', { seq: 1 }),
      ).rejects.toThrow('BoardElement missing_el not found');
      await expect(
        persistence.repositories.thoughtBubbles.update('missing_tb', { label: 'X' }),
      ).rejects.toThrow('ThoughtBubble missing_tb not found');
      await expect(
        persistence.repositories.fokeras.update('missing_f', { name: 'X' }),
      ).rejects.toThrow('Fokera missing_f not found');

      // Row-mapper JSON helpers handle parsed values, JSON strings, plain strings, and non-objects
      expect(parseJsonSafe(null)).toBeNull();
      expect(parseJsonSafe(undefined)).toBeNull();
      expect(parseJsonSafe({ a: 1 })).toEqual({ a: 1 });
      expect(parseJsonSafe('{"a":1}')).toEqual({ a: 1 });
      expect(parseJsonSafe('plain-text')).toBe('plain-text');
      expect(parseJsonObject('{"k":"v"}')).toEqual({ k: 'v' });
      expect(parseJsonObject('[1,2]')).toEqual({});
      expect(parseJsonObject('not-json')).toEqual({});
    });

    it('covers Wave 2C migration metadata, DATETIME(3) UTC, LIKE escaping, projectGraph, and error branches', async () => {
      const tableMeta = await executor.query<{
        TABLE_NAME: string;
        ENGINE: string;
        TABLE_COLLATION: string;
      }>(
        `SELECT \`TABLE_NAME\`, \`ENGINE\`, \`TABLE_COLLATION\`
         FROM \`information_schema\`.\`TABLES\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND \`TABLE_NAME\` IN (
             'KanbanColumn', 'KanbanTicket', 'TicketAssignee', 'TicketAttachment',
             'TicketComment', 'TicketDocumentLink', 'TicketFokeraLink', 'TicketWatcher'
           )
         ORDER BY \`TABLE_NAME\` ASC`,
      );
      expect(tableMeta).toEqual([
        { TABLE_NAME: 'KanbanColumn', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'KanbanTicket', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'TicketAssignee', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'TicketAttachment', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'TicketComment', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'TicketDocumentLink', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'TicketFokeraLink', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'TicketWatcher', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
      ]);

      const colTypes = await executor.query<{
        TABLE_NAME: string;
        COLUMN_NAME: string;
        DATA_TYPE: string;
        DATETIME_PRECISION: number | null;
      }>(
        `SELECT \`TABLE_NAME\`, \`COLUMN_NAME\`, \`DATA_TYPE\`, \`DATETIME_PRECISION\`
         FROM \`information_schema\`.\`COLUMNS\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND (
             (\`TABLE_NAME\` = 'KanbanTicket' AND \`COLUMN_NAME\` IN ('description', 'priority', 'dueDate', 'completedAt', 'createdAt', 'updatedAt'))
             OR (\`TABLE_NAME\` = 'KanbanColumn' AND \`COLUMN_NAME\` IN ('createdAt', 'updatedAt'))
             OR (\`TABLE_NAME\` = 'TicketComment' AND \`COLUMN_NAME\` IN ('content', 'createdAt', 'updatedAt'))
           )
         ORDER BY \`TABLE_NAME\` ASC, \`COLUMN_NAME\` ASC`,
      );
      expect(colTypes).toEqual([
        { TABLE_NAME: 'KanbanColumn', COLUMN_NAME: 'createdAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'KanbanColumn', COLUMN_NAME: 'updatedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'KanbanTicket', COLUMN_NAME: 'completedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'KanbanTicket', COLUMN_NAME: 'createdAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'KanbanTicket', COLUMN_NAME: 'description', DATA_TYPE: 'json', DATETIME_PRECISION: null },
        { TABLE_NAME: 'KanbanTicket', COLUMN_NAME: 'dueDate', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'KanbanTicket', COLUMN_NAME: 'priority', DATA_TYPE: 'enum', DATETIME_PRECISION: null },
        { TABLE_NAME: 'KanbanTicket', COLUMN_NAME: 'updatedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'TicketComment', COLUMN_NAME: 'content', DATA_TYPE: 'text', DATETIME_PRECISION: null },
        { TABLE_NAME: 'TicketComment', COLUMN_NAME: 'createdAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'TicketComment', COLUMN_NAME: 'updatedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
      ]);

      const fixedNow = new Date('2026-09-15T14:22:33.456Z');
      const persistence = createMysqlPersistence(executor, {
        clock: { now: () => fixedNow },
      });
      await persistence.seedWorkspace({
        workspaceId: 'ws_w2c_ext',
        projectId: 'proj_w2c_ext',
        userId: 'user_w2c_ext',
      });

      const emptyList = await persistence.repositories.kanbanTickets.listByProject('proj_w2c_ext', {
        includeAuthor: true,
        includeAssignees: true,
        includeCounts: true,
      });
      expect(emptyList).toEqual([]);

      const colA = await persistence.repositories.kanbanColumns.create({
        id: 'col_cmp_proj_w2c_ext',
        name: 'Completed',
        projectId: 'proj_w2c_ext',
        position: 0,
      });
      const colTrap = await persistence.repositories.kanbanColumns.create({
        id: 'colXcmpYtrap',
        name: 'Wildcard Trap',
        projectId: 'proj_w2c_ext',
        position: 1,
      });

      // Exact millisecond UTC preservation on DATETIME(3)
      expect(colA.createdAt.toISOString()).toBe('2026-09-15T14:22:33.456Z');
      expect(colA.updatedAt.toISOString()).toBe('2026-09-15T14:22:33.456Z');

      const doc = await persistence.repositories.documents.create({
        name: 'Graph Doc',
        authorId: 'user_w2c_ext',
        projectId: 'proj_w2c_ext',
      });
      const board = await persistence.repositories.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: 'proj_w2c_ext',
      });
      const fokera = await persistence.repositories.fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Graph Fokera',
        positionX: 0,
        positionY: 0,
      });

      const tDone = await persistence.repositories.kanbanTickets.create({
        title: 'Done Ticket',
        description: 'plain text description',
        projectId: 'proj_w2c_ext',
        authorId: 'user_w2c_ext',
        status: colA.id,
        position: 0,
        dueDate: new Date('2026-10-01T23:59:59.789Z'),
        completedAt: fixedNow,
      });
      const tTrap = await persistence.repositories.kanbanTickets.create({
        title: 'Trap Ticket',
        description: '{not-json',
        projectId: 'proj_w2c_ext',
        authorId: 'user_w2c_ext',
        status: colTrap.id,
        position: 0,
      });

      expect(tDone.description).toBe('plain text description');
      expect(tDone.dueDate?.toISOString()).toBe('2026-10-01T23:59:59.789Z');
      expect(tDone.completedAt?.toISOString()).toBe('2026-09-15T14:22:33.456Z');
      expect(tTrap.description).toBe('{not-json');

      // Underscore in default prefix 'col_cmp_' must NOT match 'colXcmpYtrap'
      const completed = await persistence.repositories.kanbanTickets.listCompletedCandidates([]);
      expect(completed.map((t) => t.id)).toEqual([tDone.id]);
      expect(await persistence.repositories.kanbanTickets.listCompletedCandidates([], '')).toEqual([]);

      // listByProject with includeDescription=true and optional flags omitted
      const fullList = await persistence.repositories.kanbanTickets.listByProject('proj_w2c_ext');
      expect(fullList).toHaveLength(2);
      expect(fullList.find((t) => t.id === tDone.id)?.description).toBe('plain text description');
      expect(fullList[0]?.author).toBeUndefined();
      expect(fullList[0]?.assignees).toBeUndefined();
      expect(fullList[0]?._count).toBeUndefined();

      // projectGraph populates tickets, ticketDocumentLinks, ticketFokeraLinks with workspace scoping
      await persistence.repositories.ticketLinks.linkDocument(tDone.id, doc.id);
      await persistence.repositories.ticketLinks.linkFokera(tDone.id, fokera.id);
      const graph = await persistence.repositories.projectGraph.loadSnapshot(
        'proj_w2c_ext',
        'ws_w2c_ext',
      );
      expect(graph.tickets.map((t) => t.id).sort()).toEqual([tDone.id, tTrap.id].sort());
      expect(graph.ticketDocumentLinks).toEqual([{ ticketId: tDone.id, documentId: doc.id }]);
      expect(graph.ticketFokeraLinks).toEqual([{ ticketId: tDone.id, fokeraId: fokera.id }]);

      const otherWsGraph = await persistence.repositories.projectGraph.loadSnapshot(
        'proj_w2c_ext',
        'other_ws',
      );
      expect(otherWsGraph.tickets).toEqual([]);
      expect(otherWsGraph.ticketDocumentLinks).toEqual([]);
      expect(otherWsGraph.ticketFokeraLinks).toEqual([]);

      // Unique constraint enforcement on link tables
      await expect(
        persistence.repositories.ticketLinks.linkDocument(tDone.id, doc.id),
      ).rejects.toThrow();

      // Same-ms idempotent updates and missing-row errors
      expect((await persistence.repositories.kanbanColumns.update(colA.id, { name: 'Completed' })).name).toBe('Completed');
      expect((await persistence.repositories.kanbanTickets.update(tDone.id, { title: 'Done Ticket' })).title).toBe('Done Ticket');
      await expect(
        persistence.repositories.kanbanColumns.update('missing_col', { name: 'X' }),
      ).rejects.toThrow('KanbanColumn missing_col not found');
      await expect(
        persistence.repositories.kanbanTickets.update('missing_t', { title: 'X' }),
      ).rejects.toThrow('KanbanTicket missing_t not found');
    });

    it('covers Wave 2D migration metadata, FULLTEXT indexes, LIKE fallback, Session activeOrganizationId, and Notification DATETIME(3)', async () => {
      const tableMeta = await executor.query<{
        TABLE_NAME: string;
        ENGINE: string;
        TABLE_COLLATION: string;
      }>(
        `SELECT \`TABLE_NAME\`, \`ENGINE\`, \`TABLE_COLLATION\`
         FROM \`information_schema\`.\`TABLES\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND \`TABLE_NAME\` IN ('Notification', 'Session')
         ORDER BY \`TABLE_NAME\` ASC`,
      );
      expect(tableMeta).toEqual([
        { TABLE_NAME: 'Notification', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'Session', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
      ]);

      const ftsIndexes = await executor.query<{
        TABLE_NAME: string;
        INDEX_NAME: string;
      }>(
        `SELECT DISTINCT \`TABLE_NAME\`, \`INDEX_NAME\`
         FROM \`information_schema\`.\`STATISTICS\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND \`INDEX_TYPE\` = 'FULLTEXT'
         ORDER BY \`TABLE_NAME\` ASC, \`INDEX_NAME\` ASC`,
      );
      expect(ftsIndexes).toEqual([
        { TABLE_NAME: 'Document', INDEX_NAME: 'idx_document_fts' },
        { TABLE_NAME: 'Fokera', INDEX_NAME: 'idx_fokera_fts' },
        { TABLE_NAME: 'Folder', INDEX_NAME: 'idx_folder_fts' },
        { TABLE_NAME: 'KanbanTicket', INDEX_NAME: 'idx_kanban_ticket_fts' },
        { TABLE_NAME: 'Project', INDEX_NAME: 'idx_project_fts' },
      ]);

      const fixedNow = new Date('2026-11-20T09:15:42.321Z');
      const persistence = createMysqlPersistence(executor, {
        clock: { now: () => fixedNow },
      });
      await persistence.seedWorkspace({
        workspaceId: 'ws_w2d_ext',
        projectId: 'proj_w2d_ext',
        folderId: 'folder_w2d_ext',
        userId: 'user_w2d_ext',
        workspaceName: 'Telemetry Ops',
        projectName: 'Observability Hub',
        folderName: 'Runbooks Vault',
      });

      const doc = await persistence.repositories.documents.create({
        name: '100% Latency Guide',
        rawContent: 'Distributed tracing pipeline for telemetry collectors',
        authorId: 'user_w2d_ext',
        projectId: 'proj_w2d_ext',
        folderId: 'folder_w2d_ext',
      });
      await persistence.repositories.kanbanColumns.create({
        id: 'col_w2d_ext',
        name: 'Backlog',
        projectId: 'proj_w2d_ext',
        position: 0,
      });
      const ticket = await persistence.repositories.kanbanTickets.create({
        title: 'Calibrate collector sampling',
        projectId: 'proj_w2d_ext',
        authorId: 'user_w2d_ext',
        status: 'col_w2d_ext',
        position: 0,
      });
      const board = await persistence.repositories.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: 'proj_w2d_ext',
      });
      const fokera = await persistence.repositories.fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Sampler Topology Idea',
        positionX: 0,
        positionY: 0,
      });

      // Verify FULLTEXT index hits via MATCH ... AGAINST directly
      expect(
        await executor.query<{ id: string }>(
          'SELECT `id` FROM `Project` WHERE MATCH(`name`) AGAINST (? IN BOOLEAN MODE)',
          ['+Observability*'],
        ),
      ).toEqual([{ id: 'proj_w2d_ext' }]);
      expect(
        await executor.query<{ id: string }>(
          'SELECT `id` FROM `Folder` WHERE MATCH(`name`) AGAINST (? IN BOOLEAN MODE)',
          ['+Runbooks*'],
        ),
      ).toEqual([{ id: 'folder_w2d_ext' }]);
      expect(
        await executor.query<{ id: string }>(
          'SELECT `id` FROM `KanbanTicket` WHERE MATCH(`title`) AGAINST (? IN BOOLEAN MODE)',
          ['+collector*'],
        ),
      ).toEqual([{ id: ticket.id }]);
      expect(
        await executor.query<{ id: string }>(
          'SELECT `id` FROM `Fokera` WHERE MATCH(`name`) AGAINST (? IN BOOLEAN MODE)',
          ['+Topology*'],
        ),
      ).toEqual([{ id: fokera.id }]);

      // Infix, short (<3 char), and wildcard-symbol queries via LIKE fallback
      const infix = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_ext'],
        query: 'servab',
        limit: 10,
      });
      expect(infix.map((r) => r.id)).toEqual(['proj_w2d_ext']);

      const symbol = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_ext'],
        query: '100%',
        limit: 10,
      });
      expect(symbol.map((r) => r.id)).toEqual([doc.id]);

      const short = await persistence.repositories.workspaceSearch.searchEntities({
        organizationIds: ['ws_w2d_ext'],
        query: 'ub',
        limit: 10,
      });
      expect(short.map((r) => r.id)).toEqual(['proj_w2d_ext']);

      // Zero limit & empty org guards
      expect(
        await persistence.repositories.workspaceSearch.searchEntities({
          organizationIds: ['ws_w2d_ext'],
          query: 'obs',
          limit: 0,
        }),
      ).toEqual([]);
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: [],
          hint: 'obs',
          type: 'project',
          treatAsId: false,
        }),
      ).toBeNull();
      expect(
        await persistence.repositories.workspaceSearch.listRecentActivity({
          userId: 'user_w2d_ext',
          organizationIds: ['ws_w2d_ext'],
          limitPerType: 0,
        }),
      ).toEqual([]);

      // resolveResource by workspace name fallback, missing id, project name, doc/ticket/folder id
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_ext'],
          hint: 'telemetry',
          type: 'workspace',
          treatAsId: false,
        }),
      ).toEqual({ id: 'ws_w2d_ext', name: 'Telemetry Ops' });
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_ext'],
          hint: 'ws_w2d_ext',
          type: 'workspace',
          treatAsId: true,
        }),
      ).toEqual({ id: 'ws_w2d_ext', name: 'Telemetry Ops' });
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_ext'],
          hint: 'observability',
          type: 'project',
          treatAsId: false,
        }),
      ).toEqual({ id: 'proj_w2d_ext', name: 'Observability Hub' });
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_ext'],
          hint: doc.id,
          type: 'document',
          treatAsId: true,
        }),
      ).toEqual({ id: doc.id, name: '100% Latency Guide' });
      expect(
        await persistence.repositories.workspaceSearch.resolveResource({
          organizationIds: ['ws_w2d_ext'],
          hint: ticket.id,
          type: 'ticket',
          treatAsId: true,
        }),
      ).toEqual({ id: ticket.id, name: 'Calibrate collector sampling' });

      // Session activeOrganizationId ordering and FK cascade
      await executor.execute(
        `INSERT INTO \`Session\` (\`id\`, \`expiresAt\`, \`token\`, \`createdAt\`, \`updatedAt\`, \`userId\`, \`activeOrganizationId\`)
         VALUES (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?)`,
        [
          's_old',
          toMysqlDateTime(new Date('2026-12-01T00:00:00.000Z')),
          'tok_s_old',
          toMysqlDateTime(new Date('2026-11-20T01:00:00.111Z')),
          toMysqlDateTime(new Date('2026-11-20T01:00:00.111Z')),
          'user_w2d_ext',
          'ws_old',
          's_new',
          toMysqlDateTime(new Date('2026-12-01T00:00:00.000Z')),
          'tok_s_new',
          toMysqlDateTime(new Date('2026-11-20T01:00:00.999Z')),
          toMysqlDateTime(new Date('2026-11-20T01:00:00.999Z')),
          'user_w2d_ext',
          'ws_w2d_ext',
        ],
      );
      expect(
        await persistence.repositories.workspaceSearch.findLatestActiveOrganizationId(
          'user_w2d_ext',
        ),
      ).toBe('ws_w2d_ext');

      // Notification DATETIME(3) exact ms round-trip, JSON metadata default {}, limit 0, and FK cascade
      const note = await persistence.repositories.notifications.create({
        userId: 'user_w2d_ext',
        actorId: 'user_w2d_ext',
        type: 'DOC_SHARED',
        message: 'Shared doc',
        action: 'OPEN_DOC',
        docId: doc.id,
        metadata: null,
      });
      expect(note.createdAt.toISOString()).toBe('2026-11-20T09:15:42.321Z');
      expect(note.metadata).toEqual({});
      expect(
        await persistence.repositories.notifications.listByUser('user_w2d_ext', 0),
      ).toEqual([]);

      await persistence.repositories.users.delete('user_w2d_ext');
      expect(
        await persistence.repositories.workspaceSearch.findLatestActiveOrganizationId(
          'user_w2d_ext',
        ),
      ).toBeNull();
      expect(
        await persistence.repositories.notifications.listByUser('user_w2d_ext'),
      ).toEqual([]);
    });

    it('covers Phase 3 migration metadata, DATETIME(3) UTC, concurrency, cursor semantics, input.id, rollback, and cascades', async () => {
      const tableMeta = await executor.query<{
        TABLE_NAME: string;
        ENGINE: string;
        TABLE_COLLATION: string;
      }>(
        `SELECT \`TABLE_NAME\`, \`ENGINE\`, \`TABLE_COLLATION\`
         FROM \`information_schema\`.\`TABLES\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND \`TABLE_NAME\` IN ('PluginRecord', 'SyncChange', 'SyncCursor')
         ORDER BY \`TABLE_NAME\` ASC`,
      );
      expect(tableMeta).toEqual([
        { TABLE_NAME: 'PluginRecord', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'SyncChange', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
        { TABLE_NAME: 'SyncCursor', ENGINE: 'InnoDB', TABLE_COLLATION: 'utf8mb4_unicode_ci' },
      ]);

      const colTypes = await executor.query<{
        TABLE_NAME: string;
        COLUMN_NAME: string;
        DATA_TYPE: string;
        DATETIME_PRECISION: number | null;
      }>(
        `SELECT \`TABLE_NAME\`, \`COLUMN_NAME\`, \`DATA_TYPE\`, \`DATETIME_PRECISION\`
         FROM \`information_schema\`.\`COLUMNS\`
         WHERE \`TABLE_SCHEMA\` = DATABASE()
           AND (
             (\`TABLE_NAME\` = 'PluginRecord' AND \`COLUMN_NAME\` IN ('value', 'updatedAt', 'deletedAt'))
             OR (\`TABLE_NAME\` = 'SyncCursor' AND \`COLUMN_NAME\` IN ('lastPulledAt', 'lastPushedAt', 'createdAt', 'updatedAt'))
             OR (\`TABLE_NAME\` = 'SyncChange' AND \`COLUMN_NAME\` IN ('payload', 'createdAt'))
           )
         ORDER BY \`TABLE_NAME\` ASC, \`COLUMN_NAME\` ASC`,
      );
      expect(colTypes).toEqual([
        { TABLE_NAME: 'PluginRecord', COLUMN_NAME: 'deletedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'PluginRecord', COLUMN_NAME: 'updatedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'PluginRecord', COLUMN_NAME: 'value', DATA_TYPE: 'json', DATETIME_PRECISION: null },
        { TABLE_NAME: 'SyncChange', COLUMN_NAME: 'createdAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'SyncChange', COLUMN_NAME: 'payload', DATA_TYPE: 'json', DATETIME_PRECISION: null },
        { TABLE_NAME: 'SyncCursor', COLUMN_NAME: 'createdAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'SyncCursor', COLUMN_NAME: 'lastPulledAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'SyncCursor', COLUMN_NAME: 'lastPushedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
        { TABLE_NAME: 'SyncCursor', COLUMN_NAME: 'updatedAt', DATA_TYPE: 'datetime', DATETIME_PRECISION: 3 },
      ]);

      let currentMs = Date.parse('2026-12-10T08:09:10.345Z');
      const persistence = createMysqlPersistence(executor, {
        clock: { now: () => new Date(currentMs) },
      });
      await persistence.seedWorkspace({
        workspaceId: 'ws_p3_ext',
        projectId: 'proj_p3_ext',
        userId: 'user_p3_ext',
      });

      // Honor optional input.id on project, folder, document, bookmark
      const project = await persistence.repositories.projects.create({
        id: 'custom_proj_p3',
        name: 'Custom ID Project',
        authorId: 'user_p3_ext',
        organizationId: 'ws_p3_ext',
      });
      const folder = await persistence.repositories.folders.create({
        id: 'custom_folder_p3',
        name: 'Custom ID Folder',
        authorId: 'user_p3_ext',
        projectId: project.id,
      });
      const doc = await persistence.repositories.documents.create({
        id: 'custom_doc_p3',
        name: 'Custom ID Doc',
        authorId: 'user_p3_ext',
        projectId: project.id,
        folderId: folder.id,
      });
      const bookmark = await persistence.repositories.bookmarks.create({
        id: 'custom_bm_p3',
        userId: 'user_p3_ext',
        documentId: doc.id,
        projectId: project.id,
      });
      expect(project.id).toBe('custom_proj_p3');
      expect(folder.id).toBe('custom_folder_p3');
      expect(doc.id).toBe('custom_doc_p3');
      expect(bookmark.id).toBe('custom_bm_p3');

      // Concurrent appendChange serializes per-workspace seq without duplicates
      const concurrent = await Promise.all(
        Array.from({ length: 5 }, (_, idx) =>
          persistence.repositories.sync.appendChange({
            workspaceId: 'ws_p3_ext',
            entityType: 'document',
            entityId: doc.id,
            operation: 'upsert',
            payload: { idx },
            mutationId: `conc_mut_${idx}`,
            actorId: 'user_p3_ext',
            deviceId: 'dev_conc',
          }),
        ),
      );
      expect(concurrent.map((c) => c.seq).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
      expect(concurrent[0]?.createdAt.toISOString()).toBe('2026-12-10T08:09:10.345Z');

      // Duplicate mutationId returns existing change without advancing seq
      const dup = await persistence.repositories.sync.appendChange({
        workspaceId: 'ws_p3_ext',
        entityType: 'document',
        entityId: doc.id,
        operation: 'upsert',
        payload: { idx: 999 },
        mutationId: 'conc_mut_0',
        actorId: 'user_p3_ext',
      });
      expect(dup.payload).toEqual({ idx: 0 });
      expect(await persistence.repositories.sync.getLatestSeq('ws_p3_ext')).toBe(5);
      expect(
        await persistence.repositories.sync.listChangesSince('ws_p3_ext', 0, 0),
      ).toEqual([]);
      expect(
        await persistence.repositories.sync.findLatestChangeForEntity(
          'ws_p3_ext',
          'document',
          'missing_doc',
        ),
      ).toBeNull();

      // SyncCursor upsert preserves undefined timestamps and clears explicit null lastPushedAt
      const pushedAt = new Date('2026-12-10T08:09:10.345Z');
      const pulledAt = new Date('2026-12-10T08:10:00.678Z');
      const c1 = await persistence.repositories.sync.upsertCursor({
        workspaceId: 'ws_p3_ext',
        deviceId: 'dev_meta',
        userId: 'user_p3_ext',
        lastSeq: 1,
        lastPulledAt: pulledAt,
        lastPushedAt: pushedAt,
      });
      expect(c1.lastPulledAt.toISOString()).toBe('2026-12-10T08:10:00.678Z');
      expect(c1.lastPushedAt?.toISOString()).toBe('2026-12-10T08:09:10.345Z');

      currentMs += 5000;
      const c2 = await persistence.repositories.sync.upsertCursor({
        workspaceId: 'ws_p3_ext',
        deviceId: 'dev_meta',
        userId: 'user_p3_ext',
        lastSeq: 2,
      });
      expect(c2.lastPulledAt.toISOString()).toBe('2026-12-10T08:10:00.678Z');
      expect(c2.lastPushedAt?.toISOString()).toBe('2026-12-10T08:09:10.345Z');

      const c3 = await persistence.repositories.sync.upsertCursor({
        workspaceId: 'ws_p3_ext',
        deviceId: 'dev_meta',
        userId: 'user_p3_ext',
        lastSeq: 3,
        lastPushedAt: null,
      });
      expect(c3.lastPushedAt).toBeNull();
      expect(c3.createdAt.toISOString()).toBe('2026-12-10T08:09:10.345Z');
      expect(c3.updatedAt.toISOString()).toBe('2026-12-10T08:09:15.345Z');

      // PluginRecord JSON edge cases, LIKE wildcard escaping, and DATETIME(3) UTC round-trip
      const scope = {
        workspaceId: 'ws_p3_ext',
        pluginId: 'plug_p3',
        namespace: 'ns',
      };
      const undefRec = await persistence.repositories.pluginRecords.upsert({
        ...scope,
        key: 'undef',
        value: undefined,
      });
      expect(undefRec.value).toBeNull();
      expect(undefRec.updatedAt.toISOString()).toBe('2026-12-10T08:09:15.345Z');
      await persistence.repositories.pluginRecords.upsert({
        ...scope,
        key: '100%_a|b\\c',
        value: 'plain-text',
      });
      expect(
        await persistence.repositories.pluginRecords.listKeys({
          ...scope,
          prefix: '100%_a|b\\',
        }),
      ).toEqual(['100%_a|b\\c']);
      expect(
        (await persistence.repositories.pluginRecords.get({ ...scope, key: '100%_a|b\\c' }))
          ?.value,
      ).toBe('plain-text');

      // Outbox empty-array guards & countPending
      expect(await persistence.outbox.countPending('ws_empty_outbox')).toBe(0);
      await persistence.outbox.markFailed([], 'ignored');
      await persistence.outbox.markSynced([]);

      // UnitOfWork rollback reverts sync, cursor, and pluginRecords writes atomically
      await expect(
        persistence.unitOfWork.run(async (txRepos) => {
          await txRepos.sync.appendChange({
            workspaceId: 'ws_p3_ext',
            entityType: 'folder',
            entityId: folder.id,
            operation: 'upsert',
            payload: { name: 'Rolled back' },
            mutationId: 'tx_rb_mut',
            actorId: 'user_p3_ext',
          });
          await txRepos.sync.upsertCursor({
            workspaceId: 'ws_p3_ext',
            deviceId: 'dev_rb',
            userId: 'user_p3_ext',
            lastSeq: 6,
          });
          await txRepos.pluginRecords.upsert({
            ...scope,
            key: 'tx_rb_key',
            value: { rolledBack: true },
          });
          throw new Error('Abort Phase 3 Tx');
        }),
      ).rejects.toThrow('Abort Phase 3 Tx');

      expect(await persistence.repositories.sync.getLatestSeq('ws_p3_ext')).toBe(5);
      expect(await persistence.repositories.sync.getCursor('ws_p3_ext', 'dev_rb')).toBeNull();
      expect(
        await persistence.repositories.pluginRecords.get({ ...scope, key: 'tx_rb_key' }),
      ).toBeNull();

      // Organization DELETE cascades PluginRecord, SyncCursor, SyncChange
      await executor.execute('DELETE FROM `Organization` WHERE `id` = ?', ['ws_p3_ext']);
      expect(await persistence.repositories.sync.getLatestSeq('ws_p3_ext')).toBe(0);
      expect(await persistence.repositories.sync.getCursor('ws_p3_ext', 'dev_meta')).toBeNull();
      expect(
        await persistence.repositories.pluginRecords.listByWorkspace('ws_p3_ext', {
          includeDeleted: true,
        }),
      ).toEqual([]);
    });
  });

  describe('Dynamic Plugin E2E (LogyxKernel + MySQL 9 + LocalFsBlob)', () => {
    const workspaceId = 'ws_mysql_e2e';
    const projectId = 'proj_mysql_e2e';
    const userId = 'user_mysql_e2e';
    const actor: ActorContext = {
      userId,
      name: 'MySQL E2E Owner',
      email: 'e2e@mysql.test',
      activeOrganizationId: workspaceId,
      mode: 'local',
    };

    let blobAdapter: LocalFsBlobAdapter;
    let outbox: MysqlOutboxAdapter;
    let pluginStorage: MysqlPluginStorageAdapter;
    let kernel: LogyxKernel;

    beforeAll(async () => {
      await truncateAllDataTables(pool);
      const persistence = createMysqlPersistence(executor);
      await persistence.seedWorkspace({ workspaceId, projectId, userId, role: 'owner' });

      outbox = new MysqlOutboxAdapter(executor);
      pluginStorage = new MysqlPluginStorageAdapter(executor);
      blobAdapter = new LocalFsBlobAdapter({
        rootDir: tempDir,
        baseUrl: 'http://localhost:8000/local-blobs',
        signingSecret: 'mysql-e2e-test-secret',
      });

      const noopNotifications: NotificationDispatchPort = {
        dispatchToMembers: async () => undefined,
        hasNotification: async () => false,
      };

      kernel = new LogyxKernel({
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        ids: { cuid: () => createId(), uuid: () => globalThis.crypto.randomUUID() },
        clock: { now: () => new Date() },
        logger: {
          debug: () => undefined,
          info: () => undefined,
          warn: () => undefined,
          error: () => undefined,
        },
        blobs: blobAdapter,
        mail: new NoopConsoleMailAdapter(),
        events: new InMemoryEventBusAdapter(),
        docFormat: new PlainMarkdownFormatAdapter(),
        crypto: new NoopCryptoAdapter(),
        storage: pluginStorage,
        notifications: noopNotifications,
        outbox,
      });

      kernel
        .registerPlugin(createDocumentsPlugin())
        .registerPlugin(createBookmarksPlugin())
        .registerPlugin(createUploadsPlugin())
        .registerPlugin(createReadingTimeStatsPlugin(workspaceId))
        .registerPlugin(createRoguePlugin(workspaceId));

      await kernel.boot();
    });

    afterAll(async () => {
      if (kernel) {
        await kernel.shutdown();
      }
    });

    it('computes reading-time stats via hooks, enforces capability isolation, supports hot toggle, and logs outbox entries', async () => {
      const created = await kernel.executeCommand<DocumentEntity>(
        'documents.create',
        {
          name: 'MySQL First Note',
          rawContent: 'one two three four five',
          projectId,
        },
        actor,
      );

      const initialStats = await kernel.executeQuery<ReadingTimeStats | null>(
        'reading-time-stats.getStats',
        { documentId: created.id },
        actor,
      );
      expect(initialStats).toEqual({
        documentId: created.id,
        wordCount: 5,
        readingTimeMinutes: 1,
      });

      const rawRows = await executor.query<{ pluginId: string; key: string }>(
        'SELECT `pluginId`, `key` FROM `plugin_records` WHERE `workspaceId` = ? AND `key` = ?',
        [workspaceId, created.id],
      );
      expect(rawRows).toEqual([{ pluginId: 'reading-time-stats', key: created.id }]);

      await expect(
        kernel.executeCommand('rogue.tryWriteDocument', {}, actor),
      ).rejects.toBeInstanceOf(CapabilityDeniedError);

      await expect(
        kernel.executeQuery('rogue.tryReadOtherPluginStorage', {}, actor),
      ).rejects.toBeInstanceOf(CapabilityDeniedError);

      const longText = Array.from({ length: 250 }, (_, i) => `word${i}`).join(' ');
      await kernel.disablePlugin('reading-time-stats');
      await expect(
        kernel.executeQuery(
          'reading-time-stats.getStats',
          { documentId: created.id },
          actor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await kernel.executeCommand(
        'documents.update',
        {
          id: created.id,
          rawContent: 'only three words',
        },
        actor,
      );

      await kernel.enablePlugin('reading-time-stats');
      const unchangedStats = await kernel.executeQuery<ReadingTimeStats | null>(
        'reading-time-stats.getStats',
        { documentId: created.id },
        actor,
      );
      expect(unchangedStats?.wordCount).toBe(5);

      await kernel.executeCommand(
        'documents.update',
        {
          id: created.id,
          rawContent: longText,
        },
        actor,
      );

      const updatedStats = await kernel.executeQuery<ReadingTimeStats | null>(
        'reading-time-stats.getStats',
        { documentId: created.id },
        actor,
      );
      expect(updatedStats).toEqual({
        documentId: created.id,
        wordCount: 250,
        readingTimeMinutes: 2,
      });

      const pending = await outbox.listPending(workspaceId);
      const docEvents = pending.filter(
        (entry) => entry.entityType === 'document' && entry.entityId === created.id,
      );
      expect(docEvents).toHaveLength(3);
      expect(docEvents.every((entry) => entry.operation === 'upsert')).toBe(true);
    });

    it('verifies local-fs blob uploads with magic-byte checks and removes files on hard delete', async () => {
      const signed = await kernel.executeCommand<{ uploadUrl: string; key: string; token: string }>(
        'uploads.getUploadUrl',
        {
          filename: 'diagram.png',
          mimeType: 'image/png',
          size: VALID_PNG_BYTES.byteLength,
          context: UploadContext.EDITOR_INLINE,
          workspaceId,
        },
        actor,
      );

      const bucket = UPLOAD_BUCKET_MAP[UploadContext.EDITOR_INLINE];
      expect(blobAdapter.verifyUploadToken(bucket, signed.key, signed.token)).toBe(true);
      await blobAdapter.putObject(bucket, signed.key, VALID_PNG_BYTES, 'image/png');

      const upload = await kernel.executeCommand<UploadEntity>(
        'uploads.confirmUpload',
        {
          key: signed.key,
          context: UploadContext.EDITOR_INLINE,
          filename: 'diagram.png',
          mimeType: 'image/png',
          size: VALID_PNG_BYTES.byteLength,
          projectId,
        },
        actor,
      );

      const diskBytes = await blobAdapter.downloadObject(bucket, signed.key);
      expect(Array.from(diskBytes)).toEqual(Array.from(VALID_PNG_BYTES));

      const filePath = join(tempDir, bucket, signed.key);
      await expect(access(filePath)).resolves.toBeUndefined();

      await kernel.executeCommand('uploads.hardDelete', { id: upload.id }, actor);
      await expect(access(filePath)).rejects.toThrow();

      const badSigned = await kernel.executeCommand<{ uploadUrl: string; key: string; token: string }>(
        'uploads.getUploadUrl',
        {
          filename: 'evil.png',
          mimeType: 'image/png',
          size: SPOOFED_PNG_BYTES.byteLength,
          context: UploadContext.EDITOR_INLINE,
          workspaceId,
        },
        actor,
      );
      await blobAdapter.putObject(bucket, badSigned.key, SPOOFED_PNG_BYTES, 'image/png');

      await expect(
        kernel.executeCommand(
          'uploads.confirmUpload',
          {
            key: badSigned.key,
            context: UploadContext.EDITOR_INLINE,
            filename: 'evil.png',
            mimeType: 'image/png',
            size: SPOOFED_PNG_BYTES.byteLength,
            projectId,
          },
          actor,
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      const badFilePath = join(tempDir, bucket, badSigned.key);
      await expect(access(badFilePath)).rejects.toThrow();
    });
  });
});
