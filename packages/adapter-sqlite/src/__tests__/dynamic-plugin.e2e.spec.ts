import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  CapabilityDeniedError,
  createBookmarksPlugin,
  createDocumentsPlugin,
  createUploadsPlugin,
  ForbiddenError,
  LogyxKernel,
  UPLOAD_BUCKET_MAP,
  UploadContext,
  ValidationError,
  type ActorContext,
  type DocumentEntity,
  type LogyxPlugin,
  type NotificationDispatchPort,
  type QueryDefinition,
  type UploadEntity,
} from '@logyx/core';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import { NoopCryptoAdapter } from '@logyx/adapters-infra/crypto/noop';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { InMemoryEventBusAdapter } from '@logyx/adapters-infra/events/memory';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { createId } from '@paralleldrive/cuid2';
import { NodeSqliteExecutor } from '../node.js';
import {
  createSqlitePersistence,
  SqliteOutboxAdapter,
  SqlitePluginStorageAdapter,
} from '../index.js';

interface ReadingTimeStats {
  readonly documentId: string;
  readonly wordCount: number;
  readonly readingTimeMinutes: number;
}

const WORDS_PER_MINUTE = 200;

// Structural stand-in so this package does not need a direct zod dependency.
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
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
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
            authorId: 'user_e2e',
            projectId: 'proj_e2e',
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

describe('Dynamic Plugin & Local-First Runtime E2E (SQLite + LocalFsBlob)', () => {
  const workspaceId = 'ws_e2e';
  const projectId = 'proj_e2e';
  const userId = 'user_e2e';
  const actor: ActorContext = {
    userId,
    name: 'E2E Owner',
    email: 'e2e@local.test',
    activeOrganizationId: workspaceId,
    mode: 'local',
  };

  let tempDir = '';
  let executor: NodeSqliteExecutor;
  let blobAdapter: LocalFsBlobAdapter;
  let outbox: SqliteOutboxAdapter;
  let pluginStorage: SqlitePluginStorageAdapter;
  let kernel: LogyxKernel;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'logyx-e2e-blobs-'));
    executor = new NodeSqliteExecutor(':memory:');
    const persistence = createSqlitePersistence(executor);
    await persistence.runMigrations();
    await persistence.seedWorkspace({ workspaceId, projectId, userId, role: 'owner' });

    outbox = new SqliteOutboxAdapter(executor);
    pluginStorage = new SqlitePluginStorageAdapter(executor);
    blobAdapter = new LocalFsBlobAdapter({
      rootDir: tempDir,
      baseUrl: 'http://localhost:8000/local-blobs',
      signingSecret: 'e2e-test-secret',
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
    await executor.close();
    await rm(tempDir, { recursive: true, force: true });
  });

  it('computes reading-time stats via hooks, enforces capability isolation, supports hot toggle, and logs outbox entries', async () => {
    const created = await kernel.executeCommand<DocumentEntity>(
      'documents.create',
      {
        name: 'Local First Note',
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
      'SELECT "pluginId", "key" FROM "plugin_records" WHERE "workspaceId" = ? AND "key" = ?',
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
    expect(docEvents).toHaveLength(1);
    expect(docEvents[0]?.operation).toBe('upsert');
    expect(docEvents[0]?.payload.rawContent).toBe(longText);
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
