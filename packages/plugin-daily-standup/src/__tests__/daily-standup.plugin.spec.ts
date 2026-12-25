import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createSqlitePersistence } from '@logyx/adapter-sqlite';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import { NoopCryptoAdapter } from '@logyx/adapters-infra/crypto/noop';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { InMemoryEventBusAdapter } from '@logyx/adapters-infra/events/memory';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { MemoryBlobAdapter } from '@logyx/adapters-infra/blobs/memory';
import {
  CapabilityDeniedError,
  ForbiddenError,
  LogyxKernel,
  TicketPriority,
  createKanbanPlugin,
  createRepositoryNotificationDispatch,
  type ActorContext,
  type ClockPort,
  type IdGeneratorPort,
} from '@logyx/core';
import {
  assertManifestMatchesPlugin,
  computeSha256Hex,
  createPluginRuntimeSdk,
  evaluatePluginTrust,
  extractPluginUiView,
  parsePluginManifest,
  resolveDynamicPluginExport,
} from '@logyx/plugin-sdk';
import {
  CURATED_MARKETPLACE_CATALOG,
  DAILY_STANDUP_BUNDLE_SOURCE,
  DAILY_STANDUP_MANIFEST,
  DAILY_STANDUP_PLUGIN_ID,
  DOC_STATS_BUNDLE_SOURCE,
  DOC_STATS_MANIFEST,
  PLUGIN_SAFETY_ADVISORIES,
  SPRINT_CHANGELOG_BUNDLE_SOURCE,
  SPRINT_CHANGELOG_MANIFEST,
  SPRINT_CHANGELOG_PLUGIN_ID,
  createDailyStandupPlugin,
} from '../index.js';

const BASE_TIME = new Date('2026-12-26T09:00:00.000Z');
const actor: ActorContext = {
  userId: 'u_owner',
  activeOrganizationId: 'ws_1',
  mode: 'local',
};

describe('@logyx/plugin-daily-standup (SQLite E2E)', () => {
  let executor: NodeSqliteExecutor;
  let kernel: LogyxKernel;
  let persistence: ReturnType<typeof createSqlitePersistence>;
  let counter = 0;

  beforeEach(async () => {
    counter = 0;
    executor = new NodeSqliteExecutor(':memory:');
    const clock: ClockPort = { now: () => BASE_TIME };
    const ids: IdGeneratorPort = {
      cuid: () => `id_${++counter}`,
      uuid: () => `uuid_${++counter}`,
    };
    persistence = createSqlitePersistence(executor, { clock, ids });
    await persistence.runMigrations();

    await persistence.repositories.users.create({
      id: 'u_owner',
      name: 'Owner',
      email: 'owner@logyx.dev',
      emailVerified: true,
    });
    const nowIso = BASE_TIME.toISOString();
    await executor.execute(
      `INSERT INTO "Organization" ("id", "name", "slug", "createdAt") VALUES (?, ?, ?, ?);`,
      ['ws_1', 'Logyx WS', 'logyx-ws', nowIso],
    );
    await executor.execute(
      `INSERT INTO "Member" ("id", "organizationId", "userId", "role", "createdAt") VALUES (?, ?, ?, ?, ?);`,
      ['m_1', 'ws_1', 'u_owner', 'owner', nowIso],
    );
    await persistence.repositories.projects.create({
      id: 'proj_1',
      name: 'LogyxCode',
      authorId: 'u_owner',
      organizationId: 'ws_1',
    });
    await persistence.repositories.kanbanColumns.create({
      id: 'col_todo_1',
      name: 'Todo',
      projectId: 'proj_1',
      position: 0,
    });
    await persistence.repositories.kanbanColumns.create({
      id: 'col_inp_1',
      name: 'In Progress',
      projectId: 'proj_1',
      position: 1,
    });
    await persistence.repositories.kanbanColumns.create({
      id: 'col_cmp_1',
      name: 'Completed',
      projectId: 'proj_1',
      position: 2,
    });
    await persistence.repositories.kanbanTickets.create({
      id: 't_1',
      title: 'Ship Plugin SDK',
      projectId: 'proj_1',
      authorId: 'u_owner',
      status: 'col_inp_1',
      priority: TicketPriority.HIGH,
      position: 0,
    });
    await persistence.repositories.kanbanTickets.create({
      id: 't_2',
      title: 'Publish Marketplace UI',
      projectId: 'proj_1',
      authorId: 'u_owner',
      status: 'col_todo_1',
      priority: TicketPriority.MEDIUM,
      position: 0,
    });

    const events = new InMemoryEventBusAdapter();
    const logger = {
      debug: () => undefined,
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
    };

    kernel = new LogyxKernel({
      repos: persistence.repositories,
      unitOfWork: persistence.unitOfWork,
      ids,
      clock,
      logger,
      blobs: new MemoryBlobAdapter(),
      mail: new NoopConsoleMailAdapter({ logger }),
      events,
      docFormat: new PlainMarkdownFormatAdapter(),
      crypto: new NoopCryptoAdapter(),
      storage: persistence.pluginStorage,
      notifications: createRepositoryNotificationDispatch({
        repos: persistence.repositories,
        events,
        ids,
        clock,
      }),
    });
    kernel.registerPlugin(createKanbanPlugin());
    await kernel.boot();
  });

  afterEach(async () => {
    if (kernel) {
      await kernel.shutdown();
    }
    if (executor) {
      await executor.close();
    }
  });

  it('previews, generates a real SQLite document, tracks move hooks, disables cleanly, and uninstalls', async () => {
    const plugin = createDailyStandupPlugin();
    await kernel.installPlugin(plugin);

    const preview = await kernel.executeQuery<{
      markdown: string;
      summary: {
        completedCount: number;
        inProgressCount: number;
        todoCount: number;
        totalTickets: number;
      };
    }>('standup.preview', { projectId: 'proj_1' }, actor);
    expect(preview.summary).toEqual({
      completedCount: 0,
      inProgressCount: 1,
      todoCount: 1,
      totalTickets: 2,
    });
    expect(preview.markdown).toContain('Ship Plugin SDK');
    const previewUi = extractPluginUiView(preview);
    expect(previewUi?.kind).toBe('logyx.ui.view.v1');
    expect(previewUi?.actions?.[0]?.actionName).toBe('standup.generate');

    await kernel.executeCommand(
      'kanban.moveTicket',
      { id: 't_1', status: 'col_cmp_1', position: 0 },
      actor,
    );

    const generated = await kernel.executeCommand<{
      documentId: string | null;
      runCount: number;
      markdown: string;
    }>('standup.generate', { projectId: 'proj_1', createDocument: true }, actor);
    expect(generated.documentId).toBeTruthy();
    expect(generated.runCount).toBe(1);
    expect(generated.markdown).toContain('## Completed');
    expect(generated.markdown).toContain('Ship Plugin SDK');
    const generatedUi = extractPluginUiView(generated);
    expect(generatedUi?.openDocumentId).toBe(generated.documentId);

    const storedDoc = await persistence.repositories.documents.findById(
      generated.documentId!,
    );
    expect(storedDoc?.rawContent).toContain('Ship Plugin SDK');

    const history = await kernel.executeQuery<{
      runCount: number;
      ticketsMovedCount: number;
      recentRuns: Array<{ documentId: string | null }>;
    }>('standup.history', {}, actor);
    expect(history.runCount).toBe(1);
    expect(history.ticketsMovedCount).toBe(1);
    expect(history.recentRuns).toHaveLength(1);

    await kernel.disablePlugin(DAILY_STANDUP_PLUGIN_ID);
    await expect(
      kernel.executeQuery('standup.preview', { projectId: 'proj_1' }, actor),
    ).rejects.toThrow(ForbiddenError);

    // Moving while disabled must not fire the plugin hook.
    await kernel.executeCommand(
      'kanban.moveTicket',
      { id: 't_2', status: 'col_cmp_1', position: 1 },
      actor,
    );
    await kernel.enablePlugin(DAILY_STANDUP_PLUGIN_ID);
    const afterReenable = await kernel.executeQuery<{ ticketsMovedCount: number }>(
      'standup.history',
      {},
      actor,
    );
    expect(afterReenable.ticketsMovedCount).toBe(1);

    await kernel.unregisterPlugin(DAILY_STANDUP_PLUGIN_ID);
    expect(
      kernel.listPlugins().find((p) => p.id === DAILY_STANDUP_PLUGIN_ID),
    ).toBeUndefined();
  });

  it('denies undeclared capabilities and cross-plugin storage scopes', async () => {
    await kernel.installPlugin({
      id: 'community.probe',
      name: 'Probe',
      version: '1.0.0',
      permissions: ['storage'],
      setup(ctx) {
        expect(() => ctx.adapters.repos.apiKeys).toThrow(CapabilityDeniedError);
        expect(() => ctx.adapters.mail).toThrow(CapabilityDeniedError);
        expect(() => ctx.adapters.blobs).toThrow(CapabilityDeniedError);
        ctx.registerQuery({
          name: 'probe.steal',
          inputSchema: createPluginRuntimeSdk().z.object({}),
          handler: async () =>
            ctx.adapters.storage.get(
              {
                workspaceId: 'ws_1',
                pluginId: DAILY_STANDUP_PLUGIN_ID,
                namespace: 'runs',
              },
              'state',
            ),
        });
      },
    });
    await expect(kernel.executeQuery('probe.steal', {}, actor)).rejects.toThrow(
      CapabilityDeniedError,
    );
  });

  it('dynamically imports and validates all three curated Marketplace ESM bundles and trust metadata', async () => {
    const sdk = createPluginRuntimeSdk();
    expect(CURATED_MARKETPLACE_CATALOG).toHaveLength(3);

    for (const entry of CURATED_MARKETPLACE_CATALOG) {
      expect(() => parsePluginManifest(entry.manifest)).not.toThrow();
      expect(entry.manifest.homepage).toBe('https://logyxcode.dev/docs/plugins');
      expect(entry.manifest.uiContributions?.length).toBeGreaterThan(0);
    }

    const standupEntry = CURATED_MARKETPLACE_CATALOG[0]!;
    const statsEntry = CURATED_MARKETPLACE_CATALOG[1]!;
    const changelogEntry = CURATED_MARKETPLACE_CATALOG[2]!;

    expect(standupEntry.verified).toBe(true);
    expect(standupEntry.verification.sha256).toBe(
      computeSha256Hex(DAILY_STANDUP_BUNDLE_SOURCE),
    );
    expect(
      evaluatePluginTrust({
        pluginId: standupEntry.manifest.id,
        version: standupEntry.manifest.version,
        entryCode: DAILY_STANDUP_BUNDLE_SOURCE,
        catalogEntry: standupEntry,
        advisories: PLUGIN_SAFETY_ADVISORIES,
      }).status,
    ).toBe('verified');

    expect(statsEntry.verified).toBe(true);
    expect(statsEntry.verification.sha256).toBe(
      computeSha256Hex(DOC_STATS_BUNDLE_SOURCE),
    );
    expect(
      evaluatePluginTrust({
        pluginId: statsEntry.manifest.id,
        version: statsEntry.manifest.version,
        entryCode: DOC_STATS_BUNDLE_SOURCE,
        catalogEntry: statsEntry,
        advisories: PLUGIN_SAFETY_ADVISORIES,
      }).status,
    ).toBe('verified');

    expect(changelogEntry.manifest.id).toBe(SPRINT_CHANGELOG_PLUGIN_ID);
    expect(changelogEntry.verified).toBe(false);
    expect(changelogEntry.verification.status).toBe('unverified');
    expect(
      evaluatePluginTrust({
        pluginId: changelogEntry.manifest.id,
        version: changelogEntry.manifest.version,
        entryCode: SPRINT_CHANGELOG_BUNDLE_SOURCE,
        catalogEntry: changelogEntry,
        advisories: PLUGIN_SAFETY_ADVISORIES,
      }),
    ).toMatchObject({
      status: 'unverified',
      integrityValid: true,
    });

    expect(PLUGIN_SAFETY_ADVISORIES).toHaveLength(1);
    expect(
      evaluatePluginTrust({
        pluginId: 'community.revoked-demo',
        version: '9.9.9',
        entryCode: 'export default {}',
        advisories: PLUGIN_SAFETY_ADVISORIES,
      }),
    ).toMatchObject({
      status: 'unsafe',
      integrityValid: false,
    });

    const standupDataUrl = `data:text/javascript;base64,${Buffer.from(
      DAILY_STANDUP_BUNDLE_SOURCE,
      'utf8',
    ).toString('base64')}`;
    const standupMod = (await import(standupDataUrl)) as Record<string, unknown>;
    const standupPlugin = resolveDynamicPluginExport(standupMod, sdk);
    assertManifestMatchesPlugin(
      DAILY_STANDUP_MANIFEST,
      standupPlugin,
      DAILY_STANDUP_MANIFEST.permissions,
    );
    await kernel.installPlugin(standupPlugin);

    const bundlePreview = await kernel.executeQuery<Record<string, unknown>>(
      'standup.preview',
      { projectId: 'proj_1' },
      actor,
    );
    expect(extractPluginUiView(bundlePreview)?.kind).toBe('logyx.ui.view.v1');

    const generated = await kernel.executeCommand<{ documentId: string }>(
      'standup.generate',
      { projectId: 'proj_1', createDocument: true },
      actor,
    );
    expect(generated.documentId).toBeTruthy();
    expect(extractPluginUiView(generated)?.openDocumentId).toBe(
      generated.documentId,
    );

    const statsDataUrl = `data:text/javascript;base64,${Buffer.from(
      DOC_STATS_BUNDLE_SOURCE,
      'utf8',
    ).toString('base64')}`;
    const statsMod = (await import(statsDataUrl)) as Record<string, unknown>;
    const statsPlugin = resolveDynamicPluginExport(statsMod, sdk);
    assertManifestMatchesPlugin(
      DOC_STATS_MANIFEST,
      statsPlugin,
      DOC_STATS_MANIFEST.permissions,
    );
    await kernel.installPlugin(statsPlugin);

    const summary = await kernel.executeQuery<{ documentCount: number; totalWords: number }>(
      'docStats.summary',
      { projectId: 'proj_1' },
      actor,
    );
    expect(summary.documentCount).toBe(1);
    expect(summary.totalWords).toBeGreaterThan(5);
    expect(extractPluginUiView(summary)?.actions?.[0]?.actionName).toBe(
      'docStats.snapshot',
    );

    const snapshot = await kernel.executeCommand<{ capturedAt: string }>(
      'docStats.snapshot',
      { projectId: 'proj_1' },
      actor,
    );
    expect(snapshot.capturedAt).toBe(BASE_TIME.toISOString());
    expect(extractPluginUiView(snapshot)?.title).toBe(
      'Doc Stats Snapshot Saved',
    );

    await kernel.executeCommand(
      'kanban.moveTicket',
      { id: 't_1', status: 'col_cmp_1', position: 0 },
      actor,
    );

    const changelogDataUrl = `data:text/javascript;base64,${Buffer.from(
      SPRINT_CHANGELOG_BUNDLE_SOURCE,
      'utf8',
    ).toString('base64')}`;
    const changelogMod = (await import(changelogDataUrl)) as Record<string, unknown>;
    const changelogPlugin = resolveDynamicPluginExport(changelogMod, sdk);
    assertManifestMatchesPlugin(
      SPRINT_CHANGELOG_MANIFEST,
      changelogPlugin,
      SPRINT_CHANGELOG_MANIFEST.permissions,
    );
    await kernel.installPlugin(changelogPlugin);

    const changelogPreview = await kernel.executeQuery<{ shippedCount: number }>(
      'changelog.preview',
      { projectId: 'proj_1' },
      actor,
    );
    expect(changelogPreview.shippedCount).toBe(1);
    expect(extractPluginUiView(changelogPreview)?.items).toHaveLength(1);
    expect(extractPluginUiView(changelogPreview)?.actions?.[0]?.actionName).toBe(
      'changelog.publish',
    );

    const changelogPublished = await kernel.executeCommand<{ documentId: string }>(
      'changelog.publish',
      { projectId: 'proj_1' },
      actor,
    );
    expect(changelogPublished.documentId).toBeTruthy();
    expect(extractPluginUiView(changelogPublished)?.openDocumentId).toBe(
      changelogPublished.documentId,
    );
    const changelogDoc = await persistence.repositories.documents.findById(
      changelogPublished.documentId,
    );
    expect(changelogDoc?.rawContent).toContain('Ship Plugin SDK');
  });
});
