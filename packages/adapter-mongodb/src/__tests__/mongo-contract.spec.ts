import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from '@jest/globals';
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
import { MongoClient, type Db } from 'mongodb';
import {
  createMongoPersistence,
  ensureMongoIndexes,
  hasMongoErrorCode,
  initReplicaSetIfNeeded,
  MONGO_COLLECTIONS,
  MongoOutboxAdapter,
  MongoPluginStorageAdapter,
  type MemberDoc,
  type MongoPersistence,
  type OrganizationDoc,
  type PluginRecordEntityDoc,
  type ProjectDoc,
  type SessionDoc,
  type SyncChangeDoc,
  type SyncCursorDoc,
  type UserDoc,
} from '../index.js';

const MONGODB_TEST_URL = process.env.MONGODB_TEST_URL;
const describeMongo = MONGODB_TEST_URL ? describe : describe.skip;

const WORDS_PER_MINUTE = 200;

interface ReadingTimeStats {
  readonly documentId: string;
  readonly wordCount: number;
  readonly readingTimeMinutes: number;
}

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
            authorId: 'user_mongo_e2e',
            projectId: 'proj_mongo_e2e',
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

async function clearAllCollections(db: Db): Promise<void> {
  for (const name of Object.values(MONGO_COLLECTIONS)) {
    await db.collection(name).deleteMany({});
  }
}

describeMongo('MongoDB 9.0.9 Adapter (Live Replica Set rs0)', () => {
  let client: MongoClient;
  let db: Db;
  let persistence: MongoPersistence;

  beforeAll(async () => {
    const mongoUrl = MONGODB_TEST_URL as string;
    const host = new URL(mongoUrl).host || '127.0.0.1:27018';
    client = new MongoClient(mongoUrl);
    await client.connect();
    await initReplicaSetIfNeeded(client, { setName: 'rs0', host });
    // Second call verifies replica set initialization is idempotent.
    await initReplicaSetIfNeeded(client, { setName: 'rs0', host });
    persistence = createMongoPersistence(client);
    db = persistence.db;
    await persistence.ensureIndexes();
    await ensureMongoIndexes(db);
  }, 30_000);

  afterAll(async () => {
    await clearAllCollections(db);
    await client.close();
  });

  defineRepositoryContractTests('MongoDB 9.0.9', async () => {
    await clearAllCollections(db);
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      seedWorkspace: (seed) => persistence.seedWorkspace(seed),
      dispose: async () => {
        await clearAllCollections(db);
      },
    };
  });

  defineWave2aRepositoryContractTests('MongoDB 9.0.9', async () => {
    await clearAllCollections(db);
    return {
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      seedOrganizationsAndMembers: async (seed) => {
        await db.collection<UserDoc>(MONGO_COLLECTIONS.users).insertMany([
          {
            _id: seed.userId,
            name: 'Owner User',
            email: `${seed.userId}@logyx.test`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: seed.orgACreatedAt,
            updatedAt: seed.orgACreatedAt,
          },
          {
            _id: seed.otherUserId,
            name: 'Member User',
            email: `${seed.otherUserId}@logyx.test`,
            emailVerified: false,
            image: null,
            settings: null,
            createdAt: seed.orgBCreatedAt,
            updatedAt: seed.orgBCreatedAt,
          },
        ]);
        await db.collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations).insertMany([
          {
            _id: seed.orgAId,
            name: 'Org A',
            slug: seed.orgAId,
            logo: null,
            metadata: null,
            createdAt: seed.orgACreatedAt,
          },
          {
            _id: seed.orgBId,
            name: 'Org B',
            slug: seed.orgBId,
            logo: null,
            metadata: null,
            createdAt: seed.orgBCreatedAt,
          },
        ]);
        await db.collection<MemberDoc>(MONGO_COLLECTIONS.members).insertMany([
          {
            _id: createId(),
            organizationId: seed.orgAId,
            userId: seed.userId,
            email: `${seed.userId}@logyx.test`,
            role: 'owner',
            createdAt: seed.memberACreatedAt,
          },
          {
            _id: createId(),
            organizationId: seed.orgBId,
            userId: seed.userId,
            email: `${seed.userId}@logyx.test`,
            role: 'owner',
            createdAt: seed.memberBCreatedAt,
          },
          {
            _id: createId(),
            organizationId: seed.orgAId,
            userId: seed.otherUserId,
            email: `${seed.otherUserId}@logyx.test`,
            role: 'member',
            createdAt: seed.otherMemberCreatedAt,
          },
        ]);
      },
      dispose: async () => {
        await clearAllCollections(db);
      },
    };
  });

  defineWave2bRepositoryContractTests('MongoDB 9.0.9', async () => {
    await clearAllCollections(db);
    let timeOffsetMs = 0;
    const baseMs = Date.now();
    const w2bPersistence = createMongoPersistence(client, undefined, {
      clock: { now: () => new Date(baseMs + timeOffsetMs) },
    });
    return {
      repos: w2bPersistence.repositories,
      unitOfWork: w2bPersistence.unitOfWork,
      advanceTime: (ms: number) => {
        timeOffsetMs += ms;
      },
      seedWorkspace: async (seed) => {
        const now = new Date(baseMs);
        await db.collection<UserDoc>(MONGO_COLLECTIONS.users).insertMany([
          {
            _id: seed.userId,
            name: 'W2B User 1',
            email: `${seed.userId}@logyx.test`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
          {
            _id: seed.otherUserId,
            name: 'W2B User 2',
            email: `${seed.otherUserId}@logyx.test`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
        ]);
        await db.collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations).insertMany([
          {
            _id: seed.orgAId,
            name: 'Org A',
            slug: seed.orgAId,
            logo: null,
            metadata: null,
            createdAt: now,
          },
          {
            _id: seed.orgBId,
            name: 'Org B',
            slug: seed.orgBId,
            logo: null,
            metadata: null,
            createdAt: now,
          },
        ]);
        await db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects).insertMany([
          {
            _id: seed.projectA1Id,
            name: 'Project A1',
            authorId: seed.userId,
            organizationId: seed.orgAId,
            position: 0,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
          {
            _id: seed.projectA2Id,
            name: 'Project A2',
            authorId: seed.userId,
            organizationId: seed.orgAId,
            position: 1,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
          {
            _id: seed.projectB1Id,
            name: 'Project B1',
            authorId: seed.otherUserId,
            organizationId: seed.orgBId,
            position: 0,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        ]);
      },
      dispose: async () => {
        await clearAllCollections(db);
      },
    };
  });

  defineWave2cRepositoryContractTests('MongoDB 9.0.9', async () => {
    await clearAllCollections(db);
    let timeOffsetMs = 0;
    const baseMs = Date.now();
    const w2cPersistence = createMongoPersistence(client, undefined, {
      clock: { now: () => new Date(baseMs + timeOffsetMs) },
    });
    return {
      repos: w2cPersistence.repositories,
      unitOfWork: w2cPersistence.unitOfWork,
      advanceTime: (ms: number) => {
        timeOffsetMs += ms;
      },
      seedKanbanWorkspace: async (seed) => {
        const now = new Date(baseMs);
        await db.collection<UserDoc>(MONGO_COLLECTIONS.users).insertMany([
          {
            _id: seed.userId,
            name: 'W2C User 1',
            email: `${seed.userId}@logyx.test`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
          {
            _id: seed.otherUserId,
            name: 'W2C User 2',
            email: `${seed.otherUserId}@logyx.test`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
        ]);
        await db.collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations).insertOne({
          _id: seed.orgAId,
          name: 'Org W2C A',
          slug: seed.orgAId,
          logo: null,
          metadata: null,
          createdAt: now,
        });
        await db.collection<MemberDoc>(MONGO_COLLECTIONS.members).insertMany([
          {
            _id: createId(),
            organizationId: seed.orgAId,
            userId: seed.userId,
            email: `${seed.userId}@logyx.test`,
            role: 'owner',
            createdAt: now,
          },
          {
            _id: createId(),
            organizationId: seed.orgAId,
            userId: seed.otherUserId,
            email: `${seed.otherUserId}@logyx.test`,
            role: 'member',
            createdAt: now,
          },
        ]);
        await db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects).insertMany([
          {
            _id: seed.projectA1Id,
            name: 'Project W2C A1',
            authorId: seed.userId,
            organizationId: seed.orgAId,
            position: 0,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
          {
            _id: seed.projectA2Id,
            name: 'Project W2C A2',
            authorId: seed.userId,
            organizationId: seed.orgAId,
            position: 1,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        ]);
      },
      dispose: async () => {
        await clearAllCollections(db);
      },
    };
  });

  defineWave2dRepositoryContractTests('MongoDB 9.0.9', async () => {
    await clearAllCollections(db);
    let timeOffsetMs = 0;
    const baseMs = Date.now();
    const w2dPersistence = createMongoPersistence(client, undefined, {
      clock: { now: () => new Date(baseMs + timeOffsetMs) },
    });
    return {
      repos: w2dPersistence.repositories,
      unitOfWork: w2dPersistence.unitOfWork,
      advanceTime: (ms: number) => {
        timeOffsetMs += ms;
      },
      seedWave2dWorkspace: async (seed) => {
        const now = new Date(baseMs);
        await db.collection<UserDoc>(MONGO_COLLECTIONS.users).insertMany([
          {
            _id: seed.userId,
            name: 'Wave2D User',
            email: `${seed.userId}@logyx.dev`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
          {
            _id: seed.otherUserId,
            name: 'Wave2D Actor',
            email: `${seed.otherUserId}@logyx.dev`,
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
          {
            _id: seed.emailOnlyActorId,
            name: null,
            email: 'emailonly@logyx.dev',
            emailVerified: true,
            image: null,
            settings: null,
            createdAt: now,
            updatedAt: now,
          },
        ]);
        await db.collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations).insertMany([
          {
            _id: seed.orgAId,
            name: 'Alpha Workspace',
            slug: 'org-a',
            logo: null,
            metadata: null,
            createdAt: now,
          },
          {
            _id: seed.orgBId,
            name: 'Beta Workspace',
            slug: 'org-b',
            logo: null,
            metadata: null,
            createdAt: now,
          },
        ]);
        await db.collection<MemberDoc>(MONGO_COLLECTIONS.members).insertMany([
          {
            _id: createId(),
            organizationId: seed.orgAId,
            userId: seed.userId,
            email: `${seed.userId}@logyx.dev`,
            role: 'owner',
            createdAt: now,
          },
          {
            _id: createId(),
            organizationId: seed.orgBId,
            userId: seed.otherUserId,
            email: `${seed.otherUserId}@logyx.dev`,
            role: 'owner',
            createdAt: now,
          },
        ]);
        await db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects).insertMany([
          {
            _id: seed.projectA1Id,
            name: 'Alpha Project 1',
            authorId: seed.userId,
            organizationId: seed.orgAId,
            position: 0,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
          {
            _id: seed.projectA2Id,
            name: 'Beta Project 2',
            authorId: seed.userId,
            organizationId: seed.orgAId,
            position: 1,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
          {
            _id: seed.projectB1Id,
            name: 'Alpha Org B Project',
            authorId: seed.otherUserId,
            organizationId: seed.orgBId,
            position: 0,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        ]);
      },
      seedSession: async (session) => {
        await db.collection<SessionDoc>(MONGO_COLLECTIONS.sessions).insertOne({
          _id: session.id,
          token: `tok_${session.id}`,
          userId: session.userId,
          activeOrganizationId: session.activeOrganizationId,
          ipAddress: null,
          userAgent: null,
          createdAt: session.updatedAt,
          updatedAt: session.updatedAt,
          expiresAt: new Date(session.updatedAt.getTime() + 86_400_000),
        });
      },
      dispose: async () => {
        await clearAllCollections(db);
      },
    };
  });

  definePhase3SyncContractTests('MongoDB 9.0.9', async () => {
    await clearAllCollections(db);
    let timeOffsetMs = 0;
    const baseMs = Date.now();
    const clock = { now: () => new Date(baseMs + timeOffsetMs) };
    const p3Persistence = createMongoPersistence(client, undefined, { clock });
    return {
      sync: p3Persistence.repositories.sync,
      pluginRecords: p3Persistence.repositories.pluginRecords,
      outbox: p3Persistence.outbox,
      clock,
      advanceTime: (ms: number) => {
        timeOffsetMs += ms;
      },
      seedWorkspace: async (workspaceId, userId) => {
        await p3Persistence.seedWorkspace({
          workspaceId,
          projectId: `proj_${workspaceId}`,
          userId,
          role: 'owner',
        });
      },
      dispose: async () => {
        await clearAllCollections(db);
      },
    };
  });

  describe('Indexes, Text Search, Transactions & Adapters', () => {
    const workspaceId = 'ws_mongo_extra';
    const projectId = 'proj_mongo_extra';
    const folderId = 'folder_mongo_extra';
    const userId = 'user_mongo_extra';

    beforeEach(async () => {
      await clearAllCollections(db);
      await persistence.seedWorkspace({
        workspaceId,
        projectId,
        folderId,
        userId,
        role: 'owner',
      });
    });

    it('creates all required idempotent indexes', async () => {
      const docIndexes = await db.collection(MONGO_COLLECTIONS.documents).indexes();
      const docIndexNames = docIndexes.map((idx) => idx.name);
      expect(docIndexNames).toContain('document_sid_unique');
      expect(docIndexNames).toContain('document_project_deleted_idx');
      expect(docIndexNames).toContain('document_share_token_unique_sparse');
      expect(docIndexNames).toContain('document_text_idx');

      const pluginIndexes = await db.collection(MONGO_COLLECTIONS.pluginRecords).indexes();
      expect(pluginIndexes.map((idx) => idx.name)).toContain('plugin_records_scope_key_unique');

      const pluginEntityIndexes = await db
        .collection(MONGO_COLLECTIONS.pluginRecordEntities)
        .indexes();
      expect(
        pluginEntityIndexes.find((idx) => idx.name === 'plugin_record_scope_key_unique')?.unique,
      ).toBe(true);
      expect(pluginEntityIndexes.map((idx) => idx.name)).toContain('plugin_record_scope_idx');

      const syncCursorIndexes = await db.collection(MONGO_COLLECTIONS.syncCursors).indexes();
      expect(
        syncCursorIndexes.find((idx) => idx.name === 'sync_cursor_workspace_device_unique')?.unique,
      ).toBe(true);
      expect(syncCursorIndexes.map((idx) => idx.name)).toContain('sync_cursor_user_workspace_idx');

      const syncChangeIndexes = await db.collection(MONGO_COLLECTIONS.syncChanges).indexes();
      expect(
        syncChangeIndexes.find((idx) => idx.name === 'sync_change_workspace_seq_unique')?.unique,
      ).toBe(true);
      expect(
        syncChangeIndexes.find((idx) => idx.name === 'sync_change_workspace_mutation_unique')
          ?.unique,
      ).toBe(true);
      expect(syncChangeIndexes.map((idx) => idx.name)).toContain('sync_change_workspace_entity_idx');
      expect(syncChangeIndexes.map((idx) => idx.name)).toContain('sync_change_actor_idx');

      const outboxIndexes = await db.collection(MONGO_COLLECTIONS.syncOutbox).indexes();
      expect(outboxIndexes.map((idx) => idx.name)).toContain(
        'sync_outbox_workspace_synced_created_idx',
      );

      const userIndexes = await db.collection(MONGO_COLLECTIONS.users).indexes();
      expect(userIndexes.map((idx) => idx.name)).toContain('user_email_unique');

      const apiKeyIndexes = await db.collection(MONGO_COLLECTIONS.apiKeys).indexes();
      const apiKeyIndexNames = apiKeyIndexes.map((idx) => idx.name);
      expect(apiKeyIndexNames).toContain('api_key_hash_unique');
      expect(apiKeyIndexNames).toContain('api_key_user_idx');

      const orgIndexes = await db.collection(MONGO_COLLECTIONS.organizations).indexes();
      expect(orgIndexes.map((idx) => idx.name)).toContain('organization_slug_unique');

      const memberIndexes = await db.collection(MONGO_COLLECTIONS.members).indexes();
      const memberIndexNames = memberIndexes.map((idx) => idx.name);
      expect(memberIndexNames).toContain('member_org_user_unique');
      expect(memberIndexNames).toContain('member_user_idx');

      const projectIndexes = await db.collection(MONGO_COLLECTIONS.projects).indexes();
      expect(projectIndexes.map((idx) => idx.name)).toContain('project_org_deleted_idx');

      const folderIndexes = await db.collection(MONGO_COLLECTIONS.folders).indexes();
      expect(folderIndexes.map((idx) => idx.name)).toContain('folder_project_deleted_idx');

      const boardIndexes = await db.collection(MONGO_COLLECTIONS.thoughtsBoards).indexes();
      const boardIndexNames = boardIndexes.map((idx) => idx.name);
      expect(boardIndexNames).toContain('thoughts_board_project_unique_sparse');
      expect(boardIndexNames).toContain('thoughts_board_share_token_unique_sparse');
      expect(boardIndexNames).toContain('thoughts_board_user_idx');

      const elementIndexes = await db.collection(MONGO_COLLECTIONS.boardElements).indexes();
      const elementIndexNames = elementIndexes.map((idx) => idx.name);
      expect(elementIndexNames).toContain('board_element_board_idx');
      expect(elementIndexNames).toContain('board_element_board_seq_idx');
      expect(elementIndexNames).toContain('board_element_parent_idx');
      expect(elementIndexNames).toContain('board_element_created_by_idx');

      const bubbleIndexes = await db.collection(MONGO_COLLECTIONS.thoughtBubbles).indexes();
      expect(bubbleIndexes.map((idx) => idx.name)).toContain('thought_bubble_board_idx');

      const fokeraIndexes = await db.collection(MONGO_COLLECTIONS.fokeras).indexes();
      const fokeraIndexNames = fokeraIndexes.map((idx) => idx.name);
      expect(fokeraIndexNames).toContain('fokera_element_unique_sparse');
      expect(fokeraIndexNames).toContain('fokera_board_idx');

      const kanbanColIndexes = await db.collection(MONGO_COLLECTIONS.kanbanColumns).indexes();
      expect(kanbanColIndexes.map((idx) => idx.name)).toContain(
        'kanban_column_project_position_idx',
      );

      const kanbanTicketIndexes = await db.collection(MONGO_COLLECTIONS.kanbanTickets).indexes();
      const kanbanTicketIndexNames = kanbanTicketIndexes.map((idx) => idx.name);
      expect(kanbanTicketIndexNames).toContain('kanban_ticket_project_position_idx');
      expect(kanbanTicketIndexNames).toContain('kanban_ticket_project_status_position_idx');
      expect(kanbanTicketIndexNames).toContain('kanban_ticket_status_idx');
      expect(kanbanTicketIndexNames).toContain('kanban_ticket_author_idx');

      const assigneeIndexes = await db.collection(MONGO_COLLECTIONS.ticketAssignees).indexes();
      expect(assigneeIndexes.find((idx) => idx.name === 'ticket_assignee_ticket_user_unique')?.unique).toBe(true);
      expect(assigneeIndexes.map((idx) => idx.name)).toContain('ticket_assignee_user_idx');

      const attachmentIndexes = await db.collection(MONGO_COLLECTIONS.ticketAttachments).indexes();
      expect(attachmentIndexes.find((idx) => idx.name === 'ticket_attachment_ticket_upload_unique')?.unique).toBe(true);
      expect(attachmentIndexes.map((idx) => idx.name)).toContain('ticket_attachment_upload_idx');

      const commentIndexes = await db.collection(MONGO_COLLECTIONS.ticketComments).indexes();
      const commentIndexNames = commentIndexes.map((idx) => idx.name);
      expect(commentIndexNames).toContain('ticket_comment_ticket_created_idx');
      expect(commentIndexNames).toContain('ticket_comment_author_idx');

      const docLinkIndexes = await db.collection(MONGO_COLLECTIONS.ticketDocumentLinks).indexes();
      expect(docLinkIndexes.find((idx) => idx.name === 'ticket_doc_link_ticket_doc_unique')?.unique).toBe(true);
      expect(docLinkIndexes.map((idx) => idx.name)).toContain('ticket_doc_link_doc_idx');

      const fokeraLinkIndexes = await db.collection(MONGO_COLLECTIONS.ticketFokeraLinks).indexes();
      expect(fokeraLinkIndexes.find((idx) => idx.name === 'ticket_fokera_link_ticket_fokera_unique')?.unique).toBe(true);
      expect(fokeraLinkIndexes.map((idx) => idx.name)).toContain('ticket_fokera_link_fokera_idx');

      const watcherIndexes = await db.collection(MONGO_COLLECTIONS.ticketWatchers).indexes();
      const watcherIndexNames = watcherIndexes.map((idx) => idx.name);
      expect(watcherIndexNames).toContain('ticket_watcher_ticket_user_idx');
      expect(watcherIndexNames).toContain('ticket_watcher_user_idx');

      const notificationIndexes = await db
        .collection(MONGO_COLLECTIONS.notifications)
        .indexes();
      const notificationIndexNames = notificationIndexes.map((idx) => idx.name);
      expect(notificationIndexNames).toContain('notification_user_created_idx');
      expect(notificationIndexNames).toContain('notification_created_idx');
      expect(notificationIndexNames).toContain('notification_actor_type_doc_idx');
      expect(notificationIndexNames).toContain('notification_user_idx');

      const sessionIndexes = await db.collection(MONGO_COLLECTIONS.sessions).indexes();
      expect(
        sessionIndexes.find((idx) => idx.name === 'session_token_unique')?.unique,
      ).toBe(true);
      expect(sessionIndexes.map((idx) => idx.name)).toContain('session_user_updated_idx');

      expect(projectIndexes.map((idx) => idx.name)).toContain('project_text_idx');
      expect(folderIndexes.map((idx) => idx.name)).toContain('folder_text_idx');
      expect(kanbanTicketIndexNames).toContain('kanban_ticket_text_idx');
      expect(fokeraIndexNames).toContain('fokera_text_idx');
    });

    it('executes Wave 2D $text search hits, regex fallback, empty guards, and tx-safe search/notifications', async () => {
      const repos = persistence.repositories;
      const folder = await repos.folders.create({
        name: 'Telemetry Runbooks',
        projectId,
        authorId: userId,
      });
      const doc = await repos.documents.create({
        name: 'Observability Playbook',
        rawContent: 'Distributed tracing with OpenTelemetry collectors.',
        authorId: userId,
        projectId,
        folderId: folder.id,
      });
      const ticket = await repos.kanbanTickets.create({
        title: 'Wire Telemetry Collector',
        projectId,
        authorId: userId,
        status: 'col_todo',
        position: 0,
      });
      const board = await repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId,
      });
      const fokera = await repos.fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Telemetry Pipeline Map',
        positionX: 0,
        positionY: 0,
      });

      // Native $text index hits across all 5 searchable collections.
      const textHits = await repos.workspaceSearch.searchEntities({
        organizationIds: [workspaceId],
        query: 'telemetry',
        limit: 10,
      });
      const hitIds = textHits.map((r) => r.id);
      expect(hitIds).toContain(folder.id);
      expect(hitIds).toContain(doc.id);
      expect(hitIds).toContain(ticket.id);
      expect(hitIds).toContain(fokera.id);

      // Substring/infix fallback via escaped $regex when $text returns no stemmed hit.
      const infixHits = await repos.workspaceSearch.searchEntities({
        organizationIds: [workspaceId],
        query: 'servabil',
        limit: 10,
      });
      expect(infixHits.map((r) => r.id)).toEqual([doc.id]);

      // Empty/zero guards.
      expect(await repos.notifications.listByUser(userId, 0)).toEqual([]);
      expect(
        await repos.workspaceSearch.searchEntities({
          organizationIds: [workspaceId],
          query: 'telemetry',
          limit: 0,
        }),
      ).toEqual([]);
      expect(
        await repos.workspaceSearch.resolveResource({
          organizationIds: [],
          hint: 'anything',
          type: 'project',
          treatAsId: false,
        }),
      ).toBeNull();
      expect(
        await repos.workspaceSearch.listRecentActivity({
          userId,
          organizationIds: [workspaceId],
          limitPerType: 0,
        }),
      ).toEqual([]);
      expect(
        await repos.workspaceSearch.listRecentActivity({
          userId,
          organizationIds: ['ws_empty_org'],
        }),
      ).toEqual([]);
      expect(
        await repos.workspaceSearch.resolveResource({
          organizationIds: [workspaceId],
          hint: 'missing',
          type: 'workspace',
          treatAsId: false,
        }),
      ).toBeNull();
      expect(
        await repos.workspaceSearch.resolveResource({
          organizationIds: [workspaceId],
          hint: 'missing',
          type: 'document',
          projectId: 'proj_missing',
          treatAsId: false,
        }),
      ).toBeNull();

      // Session unique token constraint.
      const now = new Date();
      await db.collection<SessionDoc>(MONGO_COLLECTIONS.sessions).insertOne({
        _id: 'sess_dup_1',
        token: 'dup_tok_1',
        userId,
        activeOrganizationId: workspaceId,
        createdAt: now,
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 60_000),
      });
      let dupErr: unknown = null;
      try {
        await db.collection<SessionDoc>(MONGO_COLLECTIONS.sessions).insertOne({
          _id: 'sess_dup_2',
          token: 'dup_tok_1',
          userId,
          activeOrganizationId: workspaceId,
          createdAt: now,
          updatedAt: now,
          expiresAt: new Date(now.getTime() + 60_000),
        });
      } catch (error) {
        dupErr = error;
      }
      expect(hasMongoErrorCode(dupErr, 11000)).toBe(true);

      // Inside UnitOfWork tx: search falls back safely without $text, and notifications roll back.
      await expect(
        persistence.unitOfWork.run(async (tx) => {
          await tx.notifications.create({
            userId,
            actorId: userId,
            type: 'TX_TEST',
            message: 'Rollback me',
            action: 'NONE',
          });
          const txHits = await tx.workspaceSearch.searchEntities({
            organizationIds: [workspaceId],
            query: 'telemetry',
            limit: 10,
          });
          expect(txHits.length).toBeGreaterThan(0);
          expect(
            await tx.entityBatch.countActiveDocumentsByProjectIds([projectId]),
          ).toEqual({ [projectId]: 1 });
          throw new Error('Abort Wave 2D tx');
        }),
      ).rejects.toThrow('Abort Wave 2D tx');
      expect(await repos.notifications.listByUser(userId)).toEqual([]);

      // Direct $text index hits verify indexes exist and match on Project/Folder/Document/Ticket/Fokera.
      const telemetryProject = await repos.projects.create({
        name: 'Telemetry Core Project',
        organizationId: workspaceId,
        authorId: userId,
      });
      const telemetryDoc = await repos.documents.create({
        name: 'Telemetry Design Doc',
        rawContent: 'Pure telemetry architecture notes.',
        authorId: userId,
        projectId: telemetryProject.id,
      });
      const directTextChecks = await Promise.all([
        db
          .collection(MONGO_COLLECTIONS.projects)
          .countDocuments({ $text: { $search: 'telemetry' } }),
        db
          .collection(MONGO_COLLECTIONS.folders)
          .countDocuments({ $text: { $search: 'telemetry' } }),
        db
          .collection(MONGO_COLLECTIONS.documents)
          .countDocuments({ _id: telemetryDoc.id, $text: { $search: 'telemetry' } }),
        db
          .collection(MONGO_COLLECTIONS.kanbanTickets)
          .countDocuments({ $text: { $search: 'telemetry' } }),
        db
          .collection(MONGO_COLLECTIONS.fokeras)
          .countDocuments({ $text: { $search: 'telemetry' } }),
      ]);
      expect(directTextChecks.every((count) => count >= 1)).toBe(true);

      // Missing actor falls back to 'Unknown' actorName in MongoDB.
      const orphanActorNote = await repos.notifications.create({
        userId,
        actorId: 'u_nonexistent_actor',
        type: 'SYSTEM',
        message: 'Fallback check',
        action: 'NONE',
      });
      expect(orphanActorNote.actorName).toBe('Unknown');
    });

    it('populates projectGraph tickets/links, enforces Wave 2C uniques, cascades all 6 child collections, and handles edge cases', async () => {
      const repos = persistence.repositories;

      const doc = await repos.documents.create({
        name: 'Graph Doc',
        authorId: userId,
        projectId,
      });
      const board = await repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId,
      });
      const fokera = await repos.fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Graph Fokera',
        positionX: 0,
        positionY: 0,
      });
      const upload = await repos.uploads.create({
        key: `${userId}/graph-att.png`,
        url: 'https://cdn.test/graph-att.png',
        filename: 'graph-att.png',
        mimeType: 'image/png',
        size: 64,
        type: UploadType.IMAGE,
        context: UploadContext.TICKET_ATTACHMENT,
        uploadedBy: userId,
        projectId,
      });
      const col = await repos.kanbanColumns.create({
        name: 'Todo',
        projectId,
        position: 0,
      });
      const ticket = await repos.kanbanTickets.create({
        title: 'Graph Ticket',
        projectId,
        authorId: userId,
        status: col.id,
        position: 0,
      });

      await repos.ticketCollaboration.replaceAssignees(ticket.id, [userId]);
      await repos.ticketCollaboration.toggleWatcher(ticket.id, userId);
      await repos.ticketCollaboration.addComment({
        ticketId: ticket.id,
        authorId: userId,
        content: 'Cascade check',
      });
      await repos.ticketLinks.addAttachment(ticket.id, upload.id);
      await repos.ticketLinks.linkDocument(ticket.id, doc.id);
      await repos.ticketLinks.linkFokera(ticket.id, fokera.id);

      const snapshot = await repos.projectGraph.loadSnapshot(projectId, workspaceId);
      expect(snapshot.tickets).toEqual([{ id: ticket.id, title: 'Graph Ticket' }]);
      expect(snapshot.ticketDocumentLinks).toEqual([
        { ticketId: ticket.id, documentId: doc.id },
      ]);
      expect(snapshot.ticketFokeraLinks).toEqual([
        { ticketId: ticket.id, fokeraId: fokera.id },
      ]);

      // Enforce E11000 on all 4 unique join collections.
      const expectDuplicateKey = async (action: Promise<unknown>): Promise<void> => {
        let caught: unknown = null;
        try {
          await action;
        } catch (error) {
          caught = error;
        }
        expect(hasMongoErrorCode(caught, 11000)).toBe(true);
      };
      await expectDuplicateKey(
        db.collection(MONGO_COLLECTIONS.ticketAssignees).insertOne({
          _id: createId(),
          ticketId: ticket.id,
          userId,
        }),
      );
      await expectDuplicateKey(repos.ticketLinks.addAttachment(ticket.id, upload.id));
      await expectDuplicateKey(repos.ticketLinks.linkDocument(ticket.id, doc.id));
      await expectDuplicateKey(repos.ticketLinks.linkFokera(ticket.id, fokera.id));

      // Missing-record errors and empty-project guard.
      expect(await repos.kanbanTickets.listByProject('proj_empty')).toEqual([]);
      expect(
        await repos.kanbanTickets.deleteByProjectAndStatuses(projectId, ['missing_status']),
      ).toBe(0);
      await expect(repos.kanbanColumns.update('missing_col', { name: 'X' })).rejects.toThrow(
        'not found',
      );
      await expect(repos.kanbanTickets.update('missing_ticket', { title: 'X' })).rejects.toThrow(
        'not found',
      );
      await expect(
        repos.ticketCollaboration.addComment({
          ticketId: ticket.id,
          authorId: 'missing_author',
          content: 'Nope',
        }),
      ).rejects.toThrow('not found');

      // Deleting the column cascades the ticket and all 6 child collections in MongoDB.
      expect(await repos.kanbanColumns.delete(col.id)).toBe(true);
      for (const childCol of [
        MONGO_COLLECTIONS.kanbanTickets,
        MONGO_COLLECTIONS.ticketAssignees,
        MONGO_COLLECTIONS.ticketAttachments,
        MONGO_COLLECTIONS.ticketComments,
        MONGO_COLLECTIONS.ticketDocumentLinks,
        MONGO_COLLECTIONS.ticketFokeraLinks,
        MONGO_COLLECTIONS.ticketWatchers,
      ]) {
        expect(await db.collection(childCol).countDocuments({})).toBe(0);
      }

      const emptySnapshot = await repos.projectGraph.loadSnapshot(projectId, workspaceId);
      expect(emptySnapshot.tickets).toEqual([]);
      expect(emptySnapshot.ticketDocumentLinks).toEqual([]);
      expect(emptySnapshot.ticketFokeraLinks).toEqual([]);
    });

    it('allows multiple null sparse-unique fields on ThoughtsBoard and Fokera without E11000', async () => {
      const repos = persistence.repositories;

      const p1 = await repos.thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId: 'personal_u1',
        projectId: null,
        shareToken: null,
      });
      const p2 = await repos.thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId: 'personal_u2',
        projectId: null,
        shareToken: null,
      });
      expect(p1.projectId).toBeNull();
      expect(p1.shareToken).toBeNull();
      expect(p2.projectId).toBeNull();
      expect(p2.shareToken).toBeNull();

      // Verify setting then clearing shareToken via $unset avoids E11000 across boards.
      await repos.thoughtsBoards.update(p1.id, { isPublic: true, shareToken: 'tok_b1' });
      await repos.thoughtsBoards.update(p2.id, { isPublic: true, shareToken: 'tok_b2' });
      const cleared1 = await repos.thoughtsBoards.update(p1.id, {
        isPublic: false,
        shareToken: null,
      });
      const cleared2 = await repos.thoughtsBoards.update(p2.id, {
        isPublic: false,
        shareToken: null,
      });
      expect(cleared1.shareToken).toBeNull();
      expect(cleared2.shareToken).toBeNull();

      const rawBoards = await db
        .collection(MONGO_COLLECTIONS.thoughtsBoards)
        .find({ _id: { $in: [p1.id, p2.id] } })
        .toArray();
      for (const raw of rawBoards) {
        expect('projectId' in raw).toBe(false);
        expect('shareToken' in raw).toBe(false);
      }

      const [f1, f2] = await repos.fokeras.createMany([
        {
          thoughtsBoardId: p1.id,
          elementId: null,
          name: 'Legacy 1',
          positionX: 0,
          positionY: 0,
        },
        {
          thoughtsBoardId: p2.id,
          elementId: null,
          name: 'Legacy 2',
          positionX: 1,
          positionY: 1,
        },
      ]);
      expect(f1?.elementId).toBeNull();
      expect(f2?.elementId).toBeNull();

      // Verify assigning then clearing elementId via $unset avoids E11000 across fokeras.
      await repos.fokeras.update(f1!.id, { elementId: 'el_legacy_1' });
      await repos.fokeras.update(f2!.id, { elementId: 'el_legacy_2' });
      const clearedF1 = await repos.fokeras.update(f1!.id, { elementId: null });
      const clearedF2 = await repos.fokeras.update(f2!.id, { elementId: null });
      expect(clearedF1.elementId).toBeNull();
      expect(clearedF2.elementId).toBeNull();

      const rawFokeras = await db
        .collection(MONGO_COLLECTIONS.fokeras)
        .find({ _id: { $in: [f1!.id, f2!.id] } })
        .toArray();
      for (const raw of rawFokeras) {
        expect('elementId' in raw).toBe(false);
      }
    });

    it('handles Wave 2B empty-array guards, missing-record errors, and bulk fokera deleteByIds', async () => {
      const repos = persistence.repositories;
      expect(await repos.thoughtsBoards.findByIds([])).toEqual([]);
      expect(await repos.boardElements.createMany([])).toEqual([]);
      expect(await repos.thoughtBubbles.findByIds([])).toEqual([]);
      expect(await repos.thoughtBubbles.createMany([])).toEqual([]);
      expect(await repos.thoughtBubbles.clearParentReference([])).toBe(0);
      expect(await repos.thoughtBubbles.deleteByIds([])).toBe(0);
      expect(await repos.fokeras.findByIds([])).toEqual([]);
      expect(await repos.fokeras.findByElementIds([])).toEqual([]);
      expect(await repos.fokeras.createMany([])).toEqual([]);
      expect(await repos.fokeras.clearBubbleReference([])).toBe(0);
      expect(await repos.fokeras.deleteByIds([])).toBe(0);
      expect(await repos.fokeras.deleteByBubbleIds([])).toBe(0);
      expect(
        await repos.fokeras.listByWorkspace({ organizationId: 'ws_missing' }),
      ).toEqual([]);
      expect(
        await repos.fokeras.listByWorkspace({
          organizationId: workspaceId,
          projectId: 'proj_missing',
        }),
      ).toEqual([]);

      await expect(repos.thoughtsBoards.update('missing_tb', { seq: 2 })).rejects.toThrow(
        'not found',
      );
      await expect(repos.boardElements.update('missing_el', { seq: 2 })).rejects.toThrow(
        'not found',
      );
      await expect(repos.thoughtBubbles.update('missing_bb', { label: 'X' })).rejects.toThrow(
        'not found',
      );
      await expect(repos.fokeras.update('missing_fk', { name: 'X' })).rejects.toThrow(
        'not found',
      );

      const board = await repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId,
      });
      const fk = await repos.fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Delete Me',
        positionX: 0,
        positionY: 0,
      });
      expect(await repos.fokeras.deleteByIds([fk.id])).toBe(1);
      expect(await repos.fokeras.findById(fk.id)).toBeNull();
    });

    it('rolls back Wave 2A repository writes cleanly inside a UnitOfWork transaction', async () => {
      await expect(
        persistence.unitOfWork.run(async (tx) => {
          const createdUser = await tx.users.create({
            name: 'Tx User',
            email: 'tx-rollback@logyx.test',
          });
          await tx.apiKeys.create({
            name: 'Tx Key',
            keyHash: 'hash_tx_rollback',
            prefix: 'lyx_live_tx',
            userId: createdUser.id,
          });
          await tx.organizations.updateMetadata(workspaceId, '{"tier":"PRO"}');
          const createdProj = await tx.projects.create({
            name: 'Tx Project',
            authorId: createdUser.id,
            organizationId: workspaceId,
          });
          await tx.folders.create({
            name: 'Tx Folder',
            authorId: createdUser.id,
            projectId: createdProj.id,
          });
          throw new Error('Abort Wave 2A tx');
        }),
      ).rejects.toThrow('Abort Wave 2A tx');

      expect(await persistence.repositories.users.findByEmail('tx-rollback@logyx.test')).toBeNull();
      expect(
        await persistence.repositories.apiKeys.findByKeyHashWithUser('hash_tx_rollback'),
      ).toBeNull();
      expect((await persistence.repositories.organizations.findById(workspaceId))?.metadata).toBeNull();
      expect(await persistence.repositories.projects.countActiveByWorkspace(workspaceId)).toBe(1);
      expect(await persistence.repositories.folders.list({ projectId })).toHaveLength(1);
    });

    it('handles Wave 2A edge cases, pagination take=0, optional relations, and missing errors', async () => {
      const repos = persistence.repositories;

      expect(await repos.users.list({ take: 0 })).toEqual([]);
      expect(await repos.projects.list({ organizationId: workspaceId, take: 0 })).toEqual([]);
      expect(await repos.folders.list({ projectId, take: 0 })).toEqual([]);
      expect(await repos.organizations.listByUserId('missing_user')).toEqual([]);
      expect(await repos.memberships.findMember(workspaceId, 'missing_user')).toBeNull();
      expect(await repos.memberships.listMembers('missing_org')).toEqual([]);
      expect(await repos.apiKeys.findByKeyHashWithUser('missing_hash')).toBeNull();
      expect(await repos.folders.listDeletedByWorkspace('missing_org', new Date(0))).toEqual([]);

      const folderNoProj = await repos.folders.findById(folderId, { includeProject: false });
      expect(folderNoProj?.project).toBeUndefined();

      await repos.folders.softDelete(folderId, new Date());
      expect(await repos.folders.deleteDeletedByAuthor(userId)).toBe(1);

      await repos.projects.softDelete(projectId, new Date());
      expect(await repos.projects.deleteDeletedByAuthor(userId)).toBe(1);

      await expect(repos.users.update('missing_u', { name: 'X' })).rejects.toThrow('not found');
      await expect(
        repos.organizations.updateMetadata('missing_o', null),
      ).rejects.toThrow('not found');
      await expect(repos.projects.update('missing_p', { name: 'X' })).rejects.toThrow('not found');
      await expect(repos.folders.update('missing_f', { name: 'X' })).rejects.toThrow('not found');
    });

    it('supports MongoDB text index search on Document name and rawContent', async () => {
      await persistence.repositories.documents.create({
        name: 'Hexagonal Architecture Guide',
        rawContent: 'Ports and adapters decouple MongoDB transactions from plugins.',
        authorId: userId,
        projectId,
      });
      await persistence.repositories.documents.create({
        name: 'Grocery Checklist',
        rawContent: 'Apples oranges bananas and oat milk.',
        authorId: userId,
        projectId,
      });

      const matches = await db
        .collection<{ name: string }>(MONGO_COLLECTIONS.documents)
        .find({ $text: { $search: 'decouple MongoDB' }, deletedAt: null })
        .toArray();
      expect(matches).toHaveLength(1);
      expect(matches[0]?.name).toBe('Hexagonal Architecture Guide');
    });

    it('reuses active ClientSession for nested UnitOfWork calls on commit and rollback', async () => {
      const committed = await persistence.unitOfWork.run(async (outerTx) => {
        const doc = await outerTx.documents.create({
          name: 'Nested Commit Doc',
          authorId: userId,
          projectId,
        });
        await persistence.unitOfWork.run(async (innerTx) => {
          await innerTx.documents.update(doc.id, { name: 'Nested Updated', version: 2 });
          await innerTx.bookmarks.create({ userId, documentId: doc.id, projectId });
        });
        return doc;
      });

      const reloaded = await persistence.repositories.documents.findById(committed.id);
      expect(reloaded?.name).toBe('Nested Updated');
      expect(reloaded?.version).toBe(2);
      expect(
        await persistence.repositories.bookmarks.findByUserAndDocument(userId, committed.id),
      ).not.toBeNull();

      await expect(
        persistence.unitOfWork.run(async (outerTx) => {
          const doc = await outerTx.documents.create({
            name: 'Nested Rollback Doc',
            authorId: userId,
            projectId,
          });
          await persistence.unitOfWork.run(async (innerTx) => {
            await innerTx.bookmarks.create({ userId, documentId: doc.id, projectId });
            throw new Error('Inner failure');
          });
        }),
      ).rejects.toThrow('Inner failure');

      const docs = await persistence.repositories.documents.list({ workspaceId, projectId });
      expect(docs).toHaveLength(1);

      const afterRollback = await persistence.repositories.documents.create({
        name: 'Post Rollback Doc',
        authorId: userId,
        projectId,
      });
      expect(afterRollback.sid).toBeGreaterThan(0);
    });

    it('supports MongoPluginStorageAdapter CRUD, isolation, and regex-escaped prefix listing', async () => {
      const storage = new MongoPluginStorageAdapter(db);
      const scopeA = { workspaceId, pluginId: 'plugin-a', namespace: 'ns' };
      const scopeB = { workspaceId, pluginId: 'plugin-b', namespace: 'ns' };

      await storage.set(scopeA, 'a.b[0]', { ok: true });
      await storage.set(scopeA, 'aXb0', { ok: false });
      await storage.set(scopeA, 'a.b[0]/child', { nested: 1 });
      await storage.set(scopeB, 'a.b[0]', { other: true });

      expect(await storage.get(scopeA, 'a.b[0]')).toEqual({ ok: true });
      expect(await storage.get(scopeA, 'missing')).toBeNull();
      expect(await storage.list(scopeA, 'a.b[0]')).toEqual(['a.b[0]', 'a.b[0]/child']);
      expect(await storage.list(scopeA)).toEqual(['a.b[0]', 'a.b[0]/child', 'aXb0']);

      await storage.delete(scopeA, 'a.b[0]');
      expect(await storage.get(scopeA, 'a.b[0]')).toBeNull();
      expect(await storage.get(scopeB, 'a.b[0]')).toEqual({ other: true });
    });

    it('supports MongoOutboxAdapter append, ordered pending queries, and markSynced', async () => {
      const outbox = new MongoOutboxAdapter(db);
      const first = await outbox.append({
        workspaceId,
        entityType: 'document',
        entityId: 'd1',
        operation: 'upsert',
        payload: { v: 1 },
      });
      const second = await outbox.append({
        workspaceId,
        entityType: 'document',
        entityId: 'd2',
        operation: 'delete',
        payload: { v: 2 },
      });

      const limited = await outbox.listPending(workspaceId, 1);
      expect(limited).toHaveLength(1);
      expect(limited[0]?.id).toBe(first.id);

      const syncedAt = new Date('2026-06-01T00:00:00.000Z');
      await outbox.markSynced([first.id], syncedAt);
      await outbox.markSynced([]);
      await outbox.markFailed([], 'ignored');

      const remaining = await outbox.listPending(workspaceId);
      expect(remaining).toHaveLength(1);
      expect(remaining[0]?.id).toBe(second.id);
      expect(await outbox.countPending(workspaceId)).toBe(1);
    });

    it('enforces Phase 3 uniques, idempotency, tx rollback, explicit input.id, and plugin_records isolation', async () => {
      const repos = persistence.repositories;
      const now = new Date();

      const expectDuplicateKey = async (action: Promise<unknown>): Promise<void> => {
        let caught: unknown = null;
        try {
          await action;
        } catch (error) {
          caught = error;
        }
        expect(hasMongoErrorCode(caught, 11000)).toBe(true);
      };

      // Unique constraints on PluginRecord, SyncCursor, and SyncChange.
      await db.collection<PluginRecordEntityDoc>(MONGO_COLLECTIONS.pluginRecordEntities).insertOne({
        _id: 'pr_dup_1',
        workspaceId,
        pluginId: 'core.sync',
        namespace: 'ns',
        key: 'k1',
        value: { a: 1 },
        version: 1,
        updatedAt: now,
        deletedAt: null,
      });
      await expectDuplicateKey(
        db.collection<PluginRecordEntityDoc>(MONGO_COLLECTIONS.pluginRecordEntities).insertOne({
          _id: 'pr_dup_2',
          workspaceId,
          pluginId: 'core.sync',
          namespace: 'ns',
          key: 'k1',
          value: { a: 2 },
          version: 1,
          updatedAt: now,
          deletedAt: null,
        }),
      );

      await db.collection<SyncCursorDoc>(MONGO_COLLECTIONS.syncCursors).insertOne({
        _id: 'sc_dup_1',
        workspaceId,
        deviceId: 'dev_dup',
        userId,
        lastSeq: 1,
        lastPulledAt: now,
        lastPushedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      await expectDuplicateKey(
        db.collection<SyncCursorDoc>(MONGO_COLLECTIONS.syncCursors).insertOne({
          _id: 'sc_dup_2',
          workspaceId,
          deviceId: 'dev_dup',
          userId,
          lastSeq: 2,
          lastPulledAt: now,
          lastPushedAt: null,
          createdAt: now,
          updatedAt: now,
        }),
      );

      const firstChange = await repos.sync.appendChange({
        workspaceId,
        entityType: 'document',
        entityId: 'doc_p3_1',
        operation: 'upsert',
        payload: { name: 'Initial' },
        mutationId: 'mut_p3_1',
        deviceId: 'dev_1',
        actorId: userId,
      });
      const replayedChange = await repos.sync.appendChange({
        workspaceId,
        entityType: 'document',
        entityId: 'doc_p3_1',
        operation: 'upsert',
        payload: { name: 'Should Be Ignored' },
        mutationId: 'mut_p3_1',
        deviceId: 'dev_1',
        actorId: userId,
      });
      expect(replayedChange.id).toBe(firstChange.id);
      expect(replayedChange.seq).toBe(firstChange.seq);
      expect(await repos.sync.getLatestSeq(workspaceId)).toBe(1);
      expect(await repos.sync.listChangesSince(workspaceId, 0, 0)).toEqual([]);

      await expectDuplicateKey(
        db.collection<SyncChangeDoc>(MONGO_COLLECTIONS.syncChanges).insertOne({
          _id: 'ch_dup_seq',
          workspaceId,
          seq: firstChange.seq,
          entityType: 'document',
          entityId: 'doc_other',
          operation: 'upsert',
          payload: {},
          mutationId: 'mut_other',
          deviceId: 'dev_1',
          actorId: userId,
          baseVersion: null,
          serverVersion: 1,
          createdAt: now,
        }),
      );
      await expectDuplicateKey(
        db.collection<SyncChangeDoc>(MONGO_COLLECTIONS.syncChanges).insertOne({
          _id: 'ch_dup_mut',
          workspaceId,
          seq: 99,
          entityType: 'document',
          entityId: 'doc_other',
          operation: 'upsert',
          payload: {},
          mutationId: 'mut_p3_1',
          deviceId: 'dev_1',
          actorId: userId,
          baseVersion: null,
          serverVersion: 1,
          createdAt: now,
        }),
      );

      // Concurrent appendChange calls with the same mutationId recover cleanly outside tx.
      const concurrent = await Promise.all([
        repos.sync.appendChange({
          workspaceId,
          entityType: 'folder',
          entityId: 'fold_race',
          operation: 'upsert',
          payload: { name: 'Race' },
          mutationId: 'mut_race',
          actorId: userId,
        }),
        repos.sync.appendChange({
          workspaceId,
          entityType: 'folder',
          entityId: 'fold_race',
          operation: 'upsert',
          payload: { name: 'Race' },
          mutationId: 'mut_race',
          actorId: userId,
        }),
      ]);
      expect(concurrent[0].id).toBe(concurrent[1].id);

      // UnitOfWork rollback reverts SyncChange, SyncCursor, PluginRecord, and seq counter.
      const seqBeforeTx = await repos.sync.getLatestSeq(workspaceId);
      await expect(
        persistence.unitOfWork.run(async (tx) => {
          await tx.sync.appendChange({
            workspaceId,
            entityType: 'document',
            entityId: 'doc_tx_abort',
            operation: 'upsert',
            payload: { v: 1 },
            mutationId: 'mut_tx_abort',
            actorId: userId,
          });
          await tx.sync.upsertCursor({
            workspaceId,
            deviceId: 'dev_tx_abort',
            userId,
            lastSeq: 42,
          });
          await tx.pluginRecords.upsert({
            workspaceId,
            pluginId: 'core.tx',
            namespace: 'ns',
            key: 'tx_key',
            value: { rolledBack: true },
          });
          throw new Error('Abort Phase 3 tx');
        }),
      ).rejects.toThrow('Abort Phase 3 tx');

      expect(await repos.sync.findChangeByMutationId(workspaceId, 'mut_tx_abort')).toBeNull();
      expect(await repos.sync.getCursor(workspaceId, 'dev_tx_abort')).toBeNull();
      expect(await repos.sync.getLatestSeq(workspaceId)).toBe(seqBeforeTx);
      expect(
        await repos.pluginRecords.get({
          workspaceId,
          pluginId: 'core.tx',
          namespace: 'ns',
          key: 'tx_key',
        }),
      ).toBeNull();

      // Backwards-compat isolation: plugin_records (PluginStoragePort) is separate from PluginRecord.
      await persistence.pluginStorage.set(
        { workspaceId, pluginId: 'core.legacy', namespace: 'kv' },
        'legacy_key',
        { legacy: true },
      );
      expect(
        await repos.pluginRecords.get({
          workspaceId,
          pluginId: 'core.legacy',
          namespace: 'kv',
          key: 'legacy_key',
        }),
      ).toBeNull();

      // Explicit input.id preservation across Project, Folder, Document, and Bookmark.
      const customProj = await repos.projects.create({
        id: 'proj_explicit_id',
        name: 'Explicit Project',
        authorId: userId,
        organizationId: workspaceId,
      });
      const customFolder = await repos.folders.create({
        id: 'folder_explicit_id',
        name: 'Explicit Folder',
        authorId: userId,
        projectId: customProj.id,
      });
      const customDoc = await repos.documents.create({
        id: 'doc_explicit_id',
        name: 'Explicit Doc',
        authorId: userId,
        projectId: customProj.id,
        folderId: customFolder.id,
      });
      const customBookmark = await repos.bookmarks.create({
        id: 'bm_explicit_id',
        userId,
        documentId: customDoc.id,
        projectId: customProj.id,
      });
      expect(customProj.id).toBe('proj_explicit_id');
      expect(customFolder.id).toBe('folder_explicit_id');
      expect(customDoc.id).toBe('doc_explicit_id');
      expect(customBookmark.id).toBe('bm_explicit_id');
    });

    it('covers extended document, upload, graph, and workspace read-port methods', async () => {
      const repos = persistence.repositories;
      const doc1 = await repos.documents.create({
        name: 'Doc One',
        content: [{ type: 'paragraph' }],
        rawContent: 'Hello world',
        authorId: userId,
        projectId,
        folderId,
      });
      const doc2 = await repos.documents.create({
        name: 'Doc Two',
        authorId: userId,
        projectId,
      });

      expect((await repos.documents.findBySid(doc1.sid))?.id).toBe(doc1.id);
      await repos.documents.update(doc1.id, {
        isPublic: true,
        shareToken: 'tok_mongo_123',
        folderId: null,
        updatedBy: userId,
      });
      expect((await repos.documents.findByShareToken('tok_mongo_123'))?.id).toBe(doc1.id);
      await repos.documents.update(doc2.id, { isPublic: true, shareToken: 'tok_mongo_456' });
      const revoked1 = await repos.documents.update(doc1.id, { isPublic: false, shareToken: null });
      const revoked2 = await repos.documents.update(doc2.id, { isPublic: false, shareToken: null });
      expect(revoked1.shareToken).toBeNull();
      expect(revoked2.shareToken).toBeNull();
      expect(await repos.documents.findByShareToken('tok_mongo_123')).toBeNull();

      const page = await repos.documents.list({
        workspaceId,
        skip: 0,
        take: 1,
        includeContent: false,
      });
      expect(page).toHaveLength(1);
      expect(page[0]?.content).toBeUndefined();
      expect(await repos.documents.list({ workspaceId, take: 0 })).toEqual([]);
      expect(await repos.documents.list({ workspaceId: 'ws_missing' })).toEqual([]);

      await repos.documents.replaceLinks(doc1.id, projectId, [doc2.id], []);
      const snapshot = await repos.projectGraph.loadSnapshot(projectId, workspaceId);
      expect(snapshot.documents).toHaveLength(2);
      expect(snapshot.documentLinks).toEqual([{ sourceId: doc1.id, targetId: doc2.id }]);
      expect((await repos.projectGraph.loadSnapshot(projectId, 'ws_other')).documents).toEqual([]);

      const upload = await repos.uploads.create({
        key: `${userId}/asset.png`,
        url: 'https://storage.test/asset.png',
        filename: 'asset.png',
        mimeType: 'image/png',
        size: 512,
        type: UploadType.IMAGE,
        context: UploadContext.DOCUMENT_ATTACHMENT,
        uploadedBy: userId,
        documentId: doc1.id,
        projectId,
        folderId,
      });
      const withRel = await repos.uploads.findByIdWithRelations(upload.id);
      expect(withRel?.user?.id).toBe(userId);
      expect(withRel?.project?.id).toBe(projectId);
      expect(withRel?.document?.id).toBe(doc1.id);
      expect(withRel?.folder?.id).toBe(folderId);

      const updatedUpload = await repos.uploads.update(upload.id, {
        filename: 'renamed.png',
        folderId: null,
      });
      expect(updatedUpload.filename).toBe('renamed.png');
      expect(updatedUpload.folderId).toBeNull();
      expect(
        await repos.uploads.listByUploaderAndContext(userId, UploadContext.DOCUMENT_ATTACHMENT),
      ).toHaveLength(1);

      const expiredDate = new Date('2025-01-01T00:00:00.000Z');
      await repos.uploads.softDelete(upload.id, expiredDate);
      expect(await repos.uploads.listDeletedByUploader(userId)).toHaveLength(1);
      expect(await repos.uploads.listExpiredDeleted(new Date('2025-06-01T00:00:00.000Z'))).toHaveLength(1);
      expect(await repos.uploads.hardDeleteManyByIds([upload.id])).toBe(1);
      expect(await repos.uploads.hardDeleteManyByIds([])).toBe(0);

      await repos.documents.hardDelete(doc1.id);
      expect(await repos.documents.findById(doc1.id, { includeDeleted: true })).toBeNull();

      await repos.documents.softDelete(doc2.id, expiredDate);
      expect(await repos.documents.purgeExpired(new Date('2025-06-01T00:00:00.000Z'))).toBe(1);

      const doc3 = await repos.documents.create({ name: 'Author Del', authorId: userId, projectId });
      await repos.documents.softDelete(doc3.id, new Date());
      expect(await repos.documents.deleteDeletedByAuthor(userId)).toBe(1);

      expect((await repos.memberships.findMember(workspaceId, userId))?.role).toBe('owner');
      expect(await repos.memberships.listMembers(workspaceId)).toHaveLength(1);
      expect((await repos.projects.findById(projectId))?.organizationId).toBe(workspaceId);
      expect((await repos.folders.findById(folderId))?.project?.id).toBe(projectId);
      await repos.users.updateImage(userId, 'https://img.test/avatar.png');
      expect((await repos.users.findById(userId))?.image).toBe('https://img.test/avatar.png');
      await repos.folders.hardDelete(folderId);
      expect(await repos.folders.findById(folderId)).toBeNull();
      await repos.projects.hardDelete(projectId);
      expect(await repos.projects.findById(projectId)).toBeNull();
    });
  });

  describe('Dynamic Plugin & Local-First Runtime E2E (MongoDB 9.0.9 + LocalFsBlob)', () => {
    const workspaceId = 'ws_mongo_e2e';
    const projectId = 'proj_mongo_e2e';
    const userId = 'user_mongo_e2e';
    const actor: ActorContext = {
      userId,
      name: 'Mongo E2E Owner',
      email: 'mongo-e2e@local.test',
      activeOrganizationId: workspaceId,
      mode: 'local',
    };

    let tempDir = '';
    let blobAdapter: LocalFsBlobAdapter;
    let outbox: MongoOutboxAdapter;
    let pluginStorage: MongoPluginStorageAdapter;
    let kernel: LogyxKernel;

    beforeAll(async () => {
      await clearAllCollections(db);
      tempDir = await mkdtemp(join(tmpdir(), 'logyx-mongo-e2e-blobs-'));
      await persistence.seedWorkspace({ workspaceId, projectId, userId, role: 'owner' });

      outbox = new MongoOutboxAdapter(db);
      pluginStorage = new MongoPluginStorageAdapter(db);
      blobAdapter = new LocalFsBlobAdapter({
        rootDir: tempDir,
        baseUrl: 'http://localhost:8000/local-blobs',
        signingSecret: 'mongo-e2e-secret',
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
      await kernel.shutdown();
      await rm(tempDir, { recursive: true, force: true });
    });

    it('computes reading-time stats via hooks, isolates capabilities, supports hot toggle, and persists outbox entries', async () => {
      const created = await kernel.executeCommand<DocumentEntity>(
        'documents.create',
        {
          name: 'Mongo Local Note',
          rawContent: 'one two three four five',
          projectId,
        },
        actor,
      );

      expect(
        await kernel.executeQuery<ReadingTimeStats | null>(
          'reading-time-stats.getStats',
          { documentId: created.id },
          actor,
        ),
      ).toEqual({
        documentId: created.id,
        wordCount: 5,
        readingTimeMinutes: 1,
      });

      const rawRecords = await db
        .collection<{ pluginId: string; key: string }>(MONGO_COLLECTIONS.pluginRecords)
        .find({ workspaceId, key: created.id }, { projection: { pluginId: 1, key: 1, _id: 0 } })
        .toArray();
      expect(rawRecords).toEqual([{ pluginId: 'reading-time-stats', key: created.id }]);

      await expect(
        kernel.executeCommand('rogue.tryWriteDocument', {}, actor),
      ).rejects.toBeInstanceOf(CapabilityDeniedError);
      await expect(
        kernel.executeQuery('rogue.tryReadOtherPluginStorage', {}, actor),
      ).rejects.toBeInstanceOf(CapabilityDeniedError);

      await kernel.disablePlugin('reading-time-stats');
      await expect(
        kernel.executeQuery('reading-time-stats.getStats', { documentId: created.id }, actor),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await kernel.executeCommand(
        'documents.update',
        { id: created.id, rawContent: 'only three words' },
        actor,
      );

      await kernel.enablePlugin('reading-time-stats');
      expect(
        (
          await kernel.executeQuery<ReadingTimeStats | null>(
            'reading-time-stats.getStats',
            { documentId: created.id },
            actor,
          )
        )?.wordCount,
      ).toBe(5);

      const longText = Array.from({ length: 250 }, (_, i) => `word${i}`).join(' ');
      await kernel.executeCommand(
        'documents.update',
        { id: created.id, rawContent: longText },
        actor,
      );

      expect(
        await kernel.executeQuery<ReadingTimeStats | null>(
          'reading-time-stats.getStats',
          { documentId: created.id },
          actor,
        ),
      ).toEqual({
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

      await expect(access(join(tempDir, bucket, badSigned.key))).rejects.toThrow();
    });
  });
});
