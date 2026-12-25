import { ApolloClient, InMemoryCache, gql } from '@apollo/client';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import {
  CURATED_MARKETPLACE_CATALOG,
  DAILY_STANDUP_PLUGIN_ID,
  DOC_STATS_PLUGIN_ID,
  PLUGIN_SAFETY_ADVISORIES,
  SPRINT_CHANGELOG_PLUGIN_ID,
} from '@logyx/plugin-daily-standup';
import type { MarketplacePluginEntry } from '@logyx/plugin-sdk';
import {
  createDesktopRuntime,
  type RemovedUnsafeNoticeRecord,
  type TauriIpcTransport,
} from '../../core/index.js';
import { createLocalApolloLink } from '../../graphql/index.js';
import type {
  InstalledPluginRecord,
  PluginEntryPayload,
} from '../../core/tauri-ipc.js';
import { DesktopPluginManager } from '../desktop-plugin.manager.js';

const TEST_MASTER_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function attachNodeModuleLoader(manager: DesktopPluginManager): void {
  const mutable = manager as unknown as {
    moduleLoader: (code: string) => Promise<Record<string, unknown>>;
  };
  mutable.moduleLoader = async (code: string) =>
    (await import(
      `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
    )) as Record<string, unknown>;
}

const nodeModuleLoader = async (
  code: string,
): Promise<Record<string, unknown>> =>
  (await import(
    `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
  )) as Record<string, unknown>;

function createPluginAwareMockHost(dbPath: string): {
  rawSqlite: NodeSqliteExecutor;
  transport: TauriIpcTransport;
  diskPlugins: Map<string, PluginEntryPayload>;
  removedNotices: RemovedUnsafeNoticeRecord[];
  openedUrls: string[];
  purgedPluginIds: string[];
  dismissedPluginIds: string[];
} {
  const rawSqlite = new NodeSqliteExecutor(dbPath);
  const diskPlugins = new Map<string, PluginEntryPayload>();
  const removedNotices: RemovedUnsafeNoticeRecord[] = [];
  const openedUrls: string[] = [];
  const purgedPluginIds: string[] = [];
  const dismissedPluginIds: string[] = [];
  const keychain = new Map<string, string>([
    ['master-encryption-key', TEST_MASTER_KEY],
  ]);

  const toRecord = (entry: PluginEntryPayload): InstalledPluginRecord => ({
    id: entry.id,
    manifest: entry.manifest,
    enabled: entry.enabled,
    approvedPermissions: entry.approvedPermissions,
    unverifiedRiskAccepted: entry.unverifiedRiskAccepted === true,
    needsReapproval: entry.needsReapproval,
    installedAt: '2026-12-26T00:00:00.000Z',
    source: entry.source,
    pluginDir: `/mock/.logyx/plugins/${entry.id}`,
  });

  const transport: TauriIpcTransport = {
    invoke: async (cmd, rawArgs) => {
      const args = rawArgs ? jsonClone(rawArgs) : {};
      switch (cmd) {
        case 'sqlite_query':
          return jsonClone(
            await rawSqlite.query(
              String(args.sql),
              (args.params ?? []) as Array<
                string | number | boolean | null | Uint8Array
              >,
            ),
          );
        case 'sqlite_execute': {
          const res = await rawSqlite.execute(
            String(args.sql),
            (args.params ?? []) as Array<
              string | number | boolean | null | Uint8Array
            >,
          );
          return jsonClone({
            changes: res.changes,
            lastInsertRowid:
              typeof res.lastInsertRowid === 'bigint'
                ? Number(res.lastInsertRowid)
                : (res.lastInsertRowid ?? 0),
          });
        }
        case 'sqlite_begin':
          await rawSqlite.execute('BEGIN IMMEDIATE;');
          return undefined;
        case 'sqlite_commit':
          await rawSqlite.execute('COMMIT;');
          return undefined;
        case 'sqlite_rollback':
          await rawSqlite.execute('ROLLBACK;');
          return undefined;
        case 'sqlite_info':
          return { dbPath, journalMode: 'wal', foreignKeys: true };
        case 'keychain_get':
          return keychain.get(String(args.account)) ?? null;
        case 'keychain_set':
          keychain.set(String(args.account), String(args.value));
          return undefined;
        case 'keychain_delete':
          return keychain.delete(String(args.account));
        case 'keychain_get_or_create_master_key':
          return TEST_MASTER_KEY;
        case 'plugins_list_installed':
          return Array.from(diskPlugins.values()).map(toRecord);
        case 'plugins_read_entry': {
          const entry = diskPlugins.get(String(args.pluginId));
          if (!entry)
            throw new Error(`Plugin ${String(args.pluginId)} not found`);
          return jsonClone(entry);
        }
        case 'plugins_install_bundle': {
          const manifest = JSON.parse(
            String(args.manifestJson),
          ) as PluginEntryPayload['manifest'];
          const entry: PluginEntryPayload = {
            id: manifest.id,
            manifest,
            entryCode: String(args.entryCode),
            enabled: args.enableAfterInstall === true,
            approvedPermissions: (args.approvedPermissions as string[]) ?? [],
            unverifiedRiskAccepted: args.unverifiedRiskAccepted === true,
            needsReapproval: false,
            source: String(args.source ?? 'marketplace'),
          };
          diskPlugins.set(entry.id, entry);
          return jsonClone(toRecord(entry));
        }
        case 'plugins_set_enabled': {
          const entry = diskPlugins.get(String(args.pluginId));
          if (!entry) throw new Error('Not found');
          const next: PluginEntryPayload = {
            ...entry,
            enabled: args.enabled === true,
            approvedPermissions: Array.isArray(args.approvedPermissions)
              ? (args.approvedPermissions as string[])
              : entry.approvedPermissions,
            unverifiedRiskAccepted:
              typeof args.unverifiedRiskAccepted === 'boolean'
                ? args.unverifiedRiskAccepted
                : entry.unverifiedRiskAccepted,
            needsReapproval: false,
          };
          diskPlugins.set(entry.id, next);
          return jsonClone(toRecord(next));
        }
        case 'plugins_uninstall':
          return diskPlugins.delete(String(args.pluginId));
        case 'plugins_purge_unsafe': {
          const pluginId = String(args.pluginId);
          purgedPluginIds.push(pluginId);
          const existed = diskPlugins.delete(pluginId);
          const prevIdx = removedNotices.findIndex(
            (n) => n.pluginId === pluginId,
          );
          if (prevIdx >= 0) {
            removedNotices.splice(prevIdx, 1);
          }
          removedNotices.push({
            pluginId,
            pluginName: String(args.pluginName),
            version: String(args.version),
            advisoryId: String(args.advisoryId),
            reason: String(args.reason),
            removedAt: '2026-12-26T00:00:00.000Z',
          });
          return existed || prevIdx < 0;
        }
        case 'plugins_list_removed_unsafe':
          return jsonClone(removedNotices);
        case 'plugins_dismiss_removed_notice': {
          const pluginId = String(args.pluginId);
          dismissedPluginIds.push(pluginId);
          const idx = removedNotices.findIndex((n) => n.pluginId === pluginId);
          if (idx >= 0) {
            removedNotices.splice(idx, 1);
            return true;
          }
          return false;
        }
        case 'open_external_url': {
          openedUrls.push(String(args.url));
          return undefined;
        }
        case 'plugins_inspect_folder': {
          const dir = String(args.folderPath);
          const { readFileSync } = await import('node:fs');
          const manifest = JSON.parse(
            readFileSync(path.join(dir, 'manifest.json'), 'utf8'),
          ) as PluginEntryPayload['manifest'];
          const entryCode = readFileSync(path.join(dir, manifest.entry), 'utf8');
          return {
            manifest,
            entryPath: path.join(dir, manifest.entry),
            entrySizeBytes: entryCode.length,
            alreadyInstalled: diskPlugins.has(manifest.id),
          };
        }
        case 'plugins_install_from_folder': {
          const dir = String(args.folderPath);
          const { readFileSync } = await import('node:fs');
          const manifest = JSON.parse(
            readFileSync(path.join(dir, 'manifest.json'), 'utf8'),
          ) as PluginEntryPayload['manifest'];
          const entryCode = readFileSync(path.join(dir, manifest.entry), 'utf8');
          const entry: PluginEntryPayload = {
            id: manifest.id,
            manifest,
            entryCode,
            enabled: args.enableAfterInstall === true,
            approvedPermissions: (args.approvedPermissions as string[]) ?? [],
            unverifiedRiskAccepted: args.unverifiedRiskAccepted === true,
            needsReapproval: false,
            source: 'local',
          };
          diskPlugins.set(entry.id, entry);
          return jsonClone(toRecord(entry));
        }
        default:
          throw new Error(`Unhandled IPC: ${cmd}`);
      }
    },
    listen: async () => () => undefined,
  };

  return {
    rawSqlite,
    transport,
    diskPlugins,
    removedNotices,
    openedUrls,
    purgedPluginIds,
    dismissedPluginIds,
  };
}

describe('DesktopPluginManager', () => {
  const dirs: string[] = [];

  afterEach(() => {
    while (dirs.length > 0) {
      rmSync(dirs.pop()!, { recursive: true, force: true });
    }
  });

  it('installs Marketplace plugins dynamically, executes queries/commands, toggles, and uninstalls', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'logyx-plugin-mgr-'));
    dirs.push(dir);
    const dbPath = path.join(dir, 'test.sqlite');
    const host = createPluginAwareMockHost(dbPath);
    const runtime = await createDesktopRuntime({ transport: host.transport });

    const standupEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === DAILY_STANDUP_PLUGIN_ID,
    )!;
    const statsEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === DOC_STATS_PLUGIN_ID,
    )!;

    attachNodeModuleLoader(runtime.pluginManager);

    expect(runtime.pluginManager.listCatalog()).toHaveLength(3);

    await expect(
      runtime.pluginManager.installMarketplacePlugin(DAILY_STANDUP_PLUGIN_ID, [
        'storage',
      ]),
    ).rejects.toThrow(/must be approved/i);

    const installed = await runtime.pluginManager.installMarketplacePlugin(
      DAILY_STANDUP_PLUGIN_ID,
      standupEntry.manifest.permissions,
    );
    expect(installed.id).toBe(DAILY_STANDUP_PLUGIN_ID);
    expect(installed.enabled).toBe(true);

    const preview = await runtime.kernel.executeQuery<{
      markdown: string;
      summary: { totalTickets: number };
    }>('standup.preview', { projectId: runtime.projectId }, runtime.actor);
    expect(preview.markdown).toContain('Daily Standup');

    const generated = await runtime.kernel.executeCommand<{
      documentId: string | null;
      runCount: number;
    }>(
      'standup.generate',
      { projectId: runtime.projectId, createDocument: true },
      runtime.actor,
    );
    expect(generated.documentId).toBeTruthy();
    expect(generated.runCount).toBe(1);

    await runtime.pluginManager.setPluginEnabled(DAILY_STANDUP_PLUGIN_ID, false);
    await expect(
      runtime.kernel.executeQuery(
        'standup.preview',
        { projectId: runtime.projectId },
        runtime.actor,
      ),
    ).rejects.toThrow(/disabled/i);

    await runtime.pluginManager.setPluginEnabled(DAILY_STANDUP_PLUGIN_ID, true);
    const reenabled = await runtime.kernel.executeQuery<{ runCount: number }>(
      'standup.history',
      {},
      runtime.actor,
    );
    expect(reenabled.runCount).toBe(1);

    // Install second curated plugin & verify read-only doc stats sees the standup document.
    await runtime.pluginManager.installMarketplacePlugin(
      DOC_STATS_PLUGIN_ID,
      statsEntry.manifest.permissions,
    );
    const stats = await runtime.kernel.executeQuery<{ documentCount: number }>(
      'docStats.summary',
      { projectId: runtime.projectId },
      runtime.actor,
    );
    expect(stats.documentCount).toBeGreaterThanOrEqual(1);

    // Install from local folder requires explicit unverified risk acceptance.
    const localPluginDir = path.join(dir, 'local-ext');
    mkdirSync(localPluginDir);
    writeFileSync(
      path.join(localPluginDir, 'manifest.json'),
      JSON.stringify({
        id: 'community.folder-ext',
        name: 'Folder Ext',
        version: '1.0.0',
        description: 'Installed from folder',
        author: 'Local',
        category: 'utilities',
        permissions: [],
        entry: './entry.js',
      }),
    );
    writeFileSync(
      path.join(localPluginDir, 'entry.js'),
      `export default () => ({
        id: 'community.folder-ext',
        name: 'Folder Ext',
        version: '1.0.0',
        permissions: [],
        setup(ctx) {
          ctx.registerQuery({ name: 'folderExt.ping', inputSchema: { safeParse: () => ({ success: true, data: {} }) }, handler: async () => 'pong' });
        }
      });`,
    );
    const inspected = await runtime.pluginManager.inspectFolder(localPluginDir);
    expect(inspected.parsedManifest.id).toBe('community.folder-ext');
    await expect(
      runtime.pluginManager.installFromFolder(localPluginDir, []),
    ).rejects.toThrow(/explicit risk acceptance/i);
    await runtime.pluginManager.installFromFolder(localPluginDir, [], {
      acceptUnverifiedRisk: true,
    });
    await expect(
      runtime.kernel.executeQuery('folderExt.ping', {}, runtime.actor),
    ).resolves.toBe('pong');

    // Core plugins cannot be disabled or uninstalled.
    await expect(
      runtime.pluginManager.setPluginEnabled('core.documents', false),
    ).rejects.toThrow(/cannot be toggled/i);
    await expect(
      runtime.pluginManager.uninstallPlugin('core.documents'),
    ).rejects.toThrow(/cannot be uninstalled/i);

    const viewList = await runtime.pluginManager.listInstalled();
    const standupView = viewList.find((p) => p.id === DAILY_STANDUP_PLUGIN_ID);
    expect(standupView).toMatchObject({
      trustStatus: 'verified',
      integrityValid: true,
      verifiedBy: 'LogyxCode Security Team',
    });

    await runtime.pluginManager.uninstallPlugin(DAILY_STANDUP_PLUGIN_ID);
    expect(host.diskPlugins.has(DAILY_STANDUP_PLUGIN_ID)).toBe(false);

    await runtime.dispose();
    await host.rawSqlite.close();
  });

  it('verifies SHA-256 integrity for verified plugins and downgrades tampered bundles to unverified', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'logyx-plugin-trust-'));
    dirs.push(dir);
    const host = createPluginAwareMockHost(path.join(dir, 'test.sqlite'));
    const runtime = await createDesktopRuntime({ transport: host.transport });
    attachNodeModuleLoader(runtime.pluginManager);

    const standupEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === DAILY_STANDUP_PLUGIN_ID,
    )!;
    await runtime.pluginManager.installMarketplacePlugin(
      DAILY_STANDUP_PLUGIN_ID,
      standupEntry.manifest.permissions,
    );

    let views = await runtime.pluginManager.listInstalled();
    let standupView = views.find((v) => v.id === DAILY_STANDUP_PLUGIN_ID)!;
    expect(standupView.trustStatus).toBe('verified');
    expect(standupView.integrityValid).toBe(true);
    expect(standupView.verifiedBy).toBe('LogyxCode Security Team');
    expect(standupView.verifiedAt).toBeTruthy();

    // Tamper the on-disk bundle code and reload on boot.
    const existing = host.diskPlugins.get(DAILY_STANDUP_PLUGIN_ID)!;
    host.diskPlugins.set(DAILY_STANDUP_PLUGIN_ID, {
      ...existing,
      entryCode: `${existing.entryCode}\n// tampered`,
      unverifiedRiskAccepted: true,
    });

    const loaded = await runtime.pluginManager.loadInstalledPlugins();
    expect(loaded.some((p) => p.id === DAILY_STANDUP_PLUGIN_ID)).toBe(false);

    views = await runtime.pluginManager.listInstalled();
    standupView = views.find((v) => v.id === DAILY_STANDUP_PLUGIN_ID)!;
    expect(standupView.trustStatus).toBe('unverified');
    expect(standupView.integrityValid).toBe(false);
    expect(standupView.enabled).toBe(false);
    expect(standupView.loadError).toMatch(/SHA-256/i);

    // Even with previously stored unverifiedRiskAccepted=true, enabling tampered bundle fails without fresh consent.
    await expect(
      runtime.pluginManager.setPluginEnabled(DAILY_STANDUP_PLUGIN_ID, true),
    ).rejects.toThrow(/SHA-256 integrity verification/i);

    // Tampered marketplace catalog entry cannot be installed without explicit consent.
    const tamperedEntry: MarketplacePluginEntry = {
      ...standupEntry,
      bundleSource: `${standupEntry.bundleSource}\n// catalog tampered`,
    };
    const tamperedManager = new DesktopPluginManager({
      kernel: runtime.kernel,
      invoke: host.transport.invoke,
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
      catalog: [tamperedEntry],
      moduleLoader: nodeModuleLoader,
    });
    await expect(
      tamperedManager.installMarketplacePlugin(
        DAILY_STANDUP_PLUGIN_ID,
        standupEntry.manifest.permissions,
      ),
    ).rejects.toThrow(/explicit risk acceptance/i);

    await runtime.dispose();
    await host.rawSqlite.close();
  });

  it('requires explicit consent for unverified plugins and surfaces UI contributions live', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'logyx-plugin-unverified-'));
    dirs.push(dir);
    const host = createPluginAwareMockHost(path.join(dir, 'test.sqlite'));
    const runtime = await createDesktopRuntime({ transport: host.transport });
    attachNodeModuleLoader(runtime.pluginManager);

    const standupEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === DAILY_STANDUP_PLUGIN_ID,
    )!;
    const changelogEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === SPRINT_CHANGELOG_PLUGIN_ID,
    )!;

    // Unverified plugin blocked without acceptUnverifiedRisk.
    await expect(
      runtime.pluginManager.installMarketplacePlugin(
        SPRINT_CHANGELOG_PLUGIN_ID,
        changelogEntry.manifest.permissions,
      ),
    ).rejects.toThrow(/explicit risk acceptance/i);
    expect(host.diskPlugins.has(SPRINT_CHANGELOG_PLUGIN_ID)).toBe(false);

    // Allowed with explicit risk acceptance and persisted.
    await runtime.pluginManager.installMarketplacePlugin(
      SPRINT_CHANGELOG_PLUGIN_ID,
      changelogEntry.manifest.permissions,
      { acceptUnverifiedRisk: true },
    );
    expect(
      host.diskPlugins.get(SPRINT_CHANGELOG_PLUGIN_ID)?.unverifiedRiskAccepted,
    ).toBe(true);

    // Install verified standup plugin too so we verify multiple slots/statuses.
    await runtime.pluginManager.installMarketplacePlugin(
      DAILY_STANDUP_PLUGIN_ID,
      standupEntry.manifest.permissions,
    );

    const kanbanContribs =
      runtime.pluginManager.getActiveUiContributions('kanban-header');
    expect(
      kanbanContribs.map((item) => ({
        pluginId: item.pluginId,
        trustStatus: item.trustStatus,
        label: item.contribution.label,
      })),
    ).toEqual(
      expect.arrayContaining([
        {
          pluginId: SPRINT_CHANGELOG_PLUGIN_ID,
          trustStatus: 'unverified',
          label: 'Release Notes',
        },
        {
          pluginId: DAILY_STANDUP_PLUGIN_ID,
          trustStatus: 'verified',
          label: 'Daily Standup',
        },
      ]),
    );

    // Reloading on boot keeps consented unverified plugin enabled.
    const reloaded = await runtime.pluginManager.loadInstalledPlugins();
    expect(reloaded.some((p) => p.id === SPRINT_CHANGELOG_PLUGIN_ID)).toBe(true);

    // Revoking unverifiedRiskAccepted on disk prevents boot auto-enable.
    const saved = host.diskPlugins.get(SPRINT_CHANGELOG_PLUGIN_ID)!;
    host.diskPlugins.set(SPRINT_CHANGELOG_PLUGIN_ID, {
      ...saved,
      unverifiedRiskAccepted: false,
    });
    const afterRevoke = await runtime.pluginManager.loadInstalledPlugins();
    expect(afterRevoke.some((p) => p.id === SPRINT_CHANGELOG_PLUGIN_ID)).toBe(
      false,
    );
    expect(
      runtime.pluginManager
        .getActiveUiContributions('kanban-header')
        .some((c) => c.pluginId === SPRINT_CHANGELOG_PLUGIN_ID),
    ).toBe(false);

    // Re-enabling without consent throws; re-enabling with consent restores UI contribution.
    await expect(
      runtime.pluginManager.setPluginEnabled(SPRINT_CHANGELOG_PLUGIN_ID, true),
    ).rejects.toThrow(/explicit risk acceptance/i);
    await runtime.pluginManager.setPluginEnabled(
      SPRINT_CHANGELOG_PLUGIN_ID,
      true,
      undefined,
      { acceptUnverifiedRisk: true },
    );
    expect(
      runtime.pluginManager
        .getActiveUiContributions('kanban-header')
        .some((c) => c.pluginId === SPRINT_CHANGELOG_PLUGIN_ID),
    ).toBe(true);

    // Disabling and uninstalling update getActiveUiContributions live.
    await runtime.pluginManager.setPluginEnabled(
      SPRINT_CHANGELOG_PLUGIN_ID,
      false,
    );
    expect(
      runtime.pluginManager
        .getActiveUiContributions('kanban-header')
        .some((c) => c.pluginId === SPRINT_CHANGELOG_PLUGIN_ID),
    ).toBe(false);

    await runtime.pluginManager.setPluginEnabled(
      DAILY_STANDUP_PLUGIN_ID,
      false,
    );
    expect(
      runtime.pluginManager.getActiveUiContributions('kanban-header'),
    ).toHaveLength(0);

    await runtime.pluginManager.setPluginEnabled(DAILY_STANDUP_PLUGIN_ID, true);
    expect(
      runtime.pluginManager
        .getActiveUiContributions('kanban-header')
        .some((c) => c.pluginId === DAILY_STANDUP_PLUGIN_ID),
    ).toBe(true);

    // needsReapproval omits plugin from active UI contributions.
    const standupDisk = host.diskPlugins.get(DAILY_STANDUP_PLUGIN_ID)!;
    host.diskPlugins.set(DAILY_STANDUP_PLUGIN_ID, {
      ...standupDisk,
      needsReapproval: true,
    });
    await runtime.pluginManager.listInstalled();
    expect(
      runtime.pluginManager
        .getActiveUiContributions('kanban-header')
        .some((c) => c.pluginId === DAILY_STANDUP_PLUGIN_ID),
    ).toBe(false);

    await runtime.pluginManager.uninstallPlugin(DAILY_STANDUP_PLUGIN_ID);
    expect(runtime.pluginManager.getActiveUiContributions()).toHaveLength(0);

    await runtime.dispose();
    await host.rawSqlite.close();
  });

  it('auto-purges unsafe plugins on boot, blocks install/enable, and manages removal notices', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'logyx-plugin-unsafe-'));
    dirs.push(dir);
    const host = createPluginAwareMockHost(path.join(dir, 'test.sqlite'));
    const runtime = await createDesktopRuntime({ transport: host.transport });
    const events: string[] = [];

    const revokedManifest = {
      id: 'community.revoked-demo',
      name: 'Revoked Demo',
      version: '1.0.0',
      description: 'Revoked advisory test plugin',
      author: 'Unknown',
      category: 'utilities' as const,
      permissions: [] as [],
      entry: './entry.js',
      uiContributions: [
        {
          id: 'revoked-btn',
          slot: 'kanban-header' as const,
          label: 'Revoked',
          actionKind: 'query' as const,
          actionName: 'revoked.ping',
        },
      ],
    };
    const revokedBundle = `export default () => ({
      id: 'community.revoked-demo',
      name: 'Revoked Demo',
      version: '1.0.0',
      permissions: [],
      setup() {}
    });`;

    const unsafeCatalogEntry: MarketplacePluginEntry = {
      manifest: revokedManifest,
      tagline: 'Revoked plugin',
      highlights: [],
      verified: false,
      verification: { status: 'unverified' },
      bundleSource: revokedBundle,
    };

    const manager = new DesktopPluginManager({
      kernel: runtime.kernel,
      invoke: host.transport.invoke,
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
      catalog: [unsafeCatalogEntry],
      advisories: PLUGIN_SAFETY_ADVISORIES,
      moduleLoader: nodeModuleLoader,
      onChanged: (op) => {
        events.push(op);
      },
    });

    // Seed revoked plugin on disk as if installed before advisory was published.
    host.diskPlugins.set('community.revoked-demo', {
      id: 'community.revoked-demo',
      manifest: revokedManifest,
      entryCode: revokedBundle,
      enabled: true,
      approvedPermissions: [],
      unverifiedRiskAccepted: true,
      needsReapproval: false,
      source: 'marketplace',
    });

    const loaded = await manager.loadInstalledPlugins();
    expect(loaded).toHaveLength(0);
    expect(host.diskPlugins.has('community.revoked-demo')).toBe(false);
    expect(host.purgedPluginIds).toEqual(['community.revoked-demo']);
    expect(events).toContain('plugins.unsafe-removed');
    expect(manager.getActiveUiContributions('kanban-header')).toHaveLength(0);

    const notices = await manager.listRemovedUnsafeNotices();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      pluginId: 'community.revoked-demo',
      pluginName: 'Revoked Demo',
      version: '1.0.0',
      advisoryId: 'LYX-ADV-2026-001',
    });

    await manager.dismissRemovedUnsafeNotice('community.revoked-demo');
    expect(host.dismissedPluginIds).toEqual(['community.revoked-demo']);
    expect(events).toContain('plugins.unsafe-dismissed');
    expect(await manager.listRemovedUnsafeNotices()).toHaveLength(0);

    // Block unsafe plugin on marketplace install even if acceptUnverifiedRisk is true.
    await expect(
      manager.installMarketplacePlugin('community.revoked-demo', [], {
        acceptUnverifiedRisk: true,
      }),
    ).rejects.toThrow(/Blocked unsafe plugin 'community\.revoked-demo'/i);
    expect(host.diskPlugins.has('community.revoked-demo')).toBe(false);

    // Block unsafe plugin on local folder install.
    const unsafeFolder = path.join(dir, 'unsafe-ext');
    mkdirSync(unsafeFolder);
    writeFileSync(
      path.join(unsafeFolder, 'manifest.json'),
      JSON.stringify(revokedManifest),
    );
    writeFileSync(path.join(unsafeFolder, 'entry.js'), revokedBundle);
    await expect(
      manager.installFromFolder(unsafeFolder, [], {
        acceptUnverifiedRisk: true,
      }),
    ).rejects.toThrow(/Blocked unsafe plugin 'community\.revoked-demo'/i);
    expect(host.diskPlugins.has('community.revoked-demo')).toBe(false);

    // Block & purge unsafe plugin on setPluginEnabled(..., true).
    host.diskPlugins.set('community.revoked-demo', {
      id: 'community.revoked-demo',
      manifest: revokedManifest,
      entryCode: revokedBundle,
      enabled: false,
      approvedPermissions: [],
      unverifiedRiskAccepted: true,
      needsReapproval: false,
      source: 'marketplace',
    });
    await expect(
      manager.setPluginEnabled('community.revoked-demo', true, undefined, {
        acceptUnverifiedRisk: true,
      }),
    ).rejects.toThrow(/Blocked unsafe plugin 'community\.revoked-demo'/i);
    expect(host.diskPlugins.has('community.revoked-demo')).toBe(false);
    expect(await manager.listRemovedUnsafeNotices()).toHaveLength(1);

    // Minimal mock transport without plugins_list_removed_unsafe returns [].
    const minimalManager = new DesktopPluginManager({
      kernel: runtime.kernel,
      invoke: async () => {
        throw new Error('unsupported');
      },
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
    });
    await expect(minimalManager.listRemovedUnsafeNotices()).resolves.toEqual(
      [],
    );

    await runtime.dispose();
    await host.rawSqlite.close();
  });

  it('validates https:// and routes openExternalUrl through Tauri IPC or browser fallback', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'logyx-open-url-'));
    dirs.push(dir);
    const host = createPluginAwareMockHost(path.join(dir, 'test.sqlite'));
    const runtime = await createDesktopRuntime({ transport: host.transport });

    const originalWindow = (globalThis as { window?: unknown }).window;
    const originalOpen = globalThis.open;
    const openSpy = jest.fn(() => null);
    globalThis.open = openSpy;

    try {
      await expect(
        runtime.openExternalUrl('http://logyxcode.dev/docs'),
      ).rejects.toThrow(/https:\/\//i);
      await expect(
        runtime.openExternalUrl('javascript:alert(1)'),
      ).rejects.toThrow(/https:\/\//i);
      expect(host.openedUrls).toEqual([]);
      expect(openSpy).not.toHaveBeenCalled();

      // Non-Tauri fallback calls globalThis.open.
      delete (globalThis as { window?: unknown }).window;
      await runtime.openExternalUrl('https://logyxcode.dev/docs/plugins');
      expect(openSpy).toHaveBeenCalledWith(
        'https://logyxcode.dev/docs/plugins',
        '_blank',
        'noopener,noreferrer',
      );
      expect(host.openedUrls).toEqual([]);

      // Tauri runtime calls open_external_url IPC command.
      (globalThis as { window?: unknown }).window = {
        __TAURI_INTERNALS__: {},
      };
      await runtime.openExternalUrl('https://logyxcode.dev/docs/desktop');
      expect(host.openedUrls).toEqual(['https://logyxcode.dev/docs/desktop']);
    } finally {
      globalThis.open = originalOpen;
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
      await runtime.dispose();
      await host.rawSqlite.close();
    }
  });

  it('enforces GraphQL plugin gateway ownership, toggle, and uninstall guards', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'logyx-plugin-gql-'));
    dirs.push(dir);
    const host = createPluginAwareMockHost(path.join(dir, 'test.sqlite'));
    const runtime = await createDesktopRuntime({ transport: host.transport });

    attachNodeModuleLoader(runtime.pluginManager);

    const standupEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === DAILY_STANDUP_PLUGIN_ID,
    )!;
    await runtime.pluginManager.installMarketplacePlugin(
      DAILY_STANDUP_PLUGIN_ID,
      standupEntry.manifest.permissions,
    );

    const apollo = new ApolloClient({
      link: createLocalApolloLink(() => Promise.resolve(runtime)),
      cache: new InMemoryCache(),
    });

    const listRes = await apollo.query<{
      installedPlugins: Array<{
        id: string;
        description: string | null;
        author: string | null;
        source: string;
        enabled: boolean;
      }>;
    }>({
      query: gql`
        query InstalledPluginsTest {
          installedPlugins {
            id
            description
            author
            source
            enabled
          }
        }
      `,
      fetchPolicy: 'network-only',
    });
    const standupInfo = listRes.data?.installedPlugins.find(
      (p) => p.id === DAILY_STANDUP_PLUGIN_ID,
    );
    expect(standupInfo).toMatchObject({
      id: DAILY_STANDUP_PLUGIN_ID,
      author: 'LogyxCode Community',
      source: 'marketplace',
      enabled: true,
    });
    expect(standupInfo?.description).toBeTruthy();

    // Unknown plugin and cross-plugin query/command must fail.
    await expect(
      apollo.query({
        query: gql`
          query UnknownPluginQuery {
            queryPlugin(pluginId: "missing.plugin", query: "x", input: {})
          }
        `,
        fetchPolicy: 'network-only',
      }),
    ).rejects.toThrow(/not installed/i);
    await expect(
      apollo.query({
        query: gql`
          query CrossPluginQuery {
            queryPlugin(
              pluginId: "community.daily-standup"
              query: "documents.findOne"
              input: {}
            )
          }
        `,
        fetchPolicy: 'network-only',
      }),
    ).rejects.toThrow(/does not belong/i);
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation CrossPluginCmd {
            executePluginCommand(
              pluginId: "community.daily-standup"
              command: "documents.create"
              input: {}
            )
          }
        `,
      }),
    ).rejects.toThrow(/does not belong/i);
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation UnknownPluginCmd {
            executePluginCommand(
              pluginId: "missing.plugin"
              command: "x"
              input: {}
            )
          }
        `,
      }),
    ).rejects.toThrow(/not installed/i);

    // Core plugins cannot be toggled or uninstalled via GraphQL.
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation DisableCore {
            setPluginEnabled(pluginId: "core.documents", enabled: false) {
              id
            }
          }
        `,
      }),
    ).rejects.toThrow(/cannot be toggled/i);
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation UninstallCore {
            uninstallPlugin(pluginId: "core.documents")
          }
        `,
      }),
    ).rejects.toThrow(/cannot be uninstalled/i);

    // Unknown plugin toggle / uninstall rejected.
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation ToggleMissing {
            setPluginEnabled(pluginId: "missing.plugin", enabled: false) {
              id
            }
          }
        `,
      }),
    ).rejects.toThrow(/not installed/i);
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation UninstallMissing {
            uninstallPlugin(pluginId: "missing.plugin")
          }
        `,
      }),
    ).rejects.toThrow(/not installed/i);

    // Toggle external plugin off via GraphQL and verify query + command reject while disabled.
    const disabledRes = await apollo.mutate<{
      setPluginEnabled: { id: string; enabled: boolean };
    }>({
      mutation: gql`
        mutation DisableStandup {
          setPluginEnabled(
            pluginId: "community.daily-standup"
            enabled: false
          ) {
            id
            enabled
          }
        }
      `,
    });
    expect(disabledRes.data?.setPluginEnabled.enabled).toBe(false);

    await expect(
      apollo.query({
        query: gql`
          query DisabledPluginQuery {
            queryPlugin(
              pluginId: "community.daily-standup"
              query: "standup.history"
              input: {}
            )
          }
        `,
        fetchPolicy: 'network-only',
      }),
    ).rejects.toThrow(/disabled/i);
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation DisabledPluginCmd {
            executePluginCommand(
              pluginId: "community.daily-standup"
              command: "standup.generate"
              input: {}
            )
          }
        `,
      }),
    ).rejects.toThrow(/disabled/i);

    // Re-enable and run command through GraphQL gateway.
    const enabledRes = await apollo.mutate<{
      setPluginEnabled: { id: string; enabled: boolean };
    }>({
      mutation: gql`
        mutation EnableStandup {
          setPluginEnabled(
            pluginId: "community.daily-standup"
            enabled: true
          ) {
            id
            enabled
          }
        }
      `,
    });
    expect(enabledRes.data?.setPluginEnabled.enabled).toBe(true);

    const runRes = await apollo.mutate<{
      executePluginCommand: { runCount: number };
    }>({
      mutation: gql`
        mutation RunStandup($projectId: String!) {
          executePluginCommand(
            pluginId: "community.daily-standup"
            command: "standup.generate"
            input: { projectId: $projectId, createDocument: false }
          )
        }
      `,
      variables: { projectId: runtime.projectId },
    });
    expect(runRes.data?.executePluginCommand.runCount).toBe(1);

    // Uninstall external plugin via GraphQL.
    const uninstallRes = await apollo.mutate<{ uninstallPlugin: boolean }>({
      mutation: gql`
        mutation UninstallStandup {
          uninstallPlugin(pluginId: "community.daily-standup")
        }
      `,
    });
    expect(uninstallRes.data?.uninstallPlugin).toBe(true);
    expect(host.diskPlugins.has(DAILY_STANDUP_PLUGIN_ID)).toBe(false);

    // GraphQL setPluginEnabled must NOT bypass trust/consent checks via fallback catch.
    const changelogEntry = CURATED_MARKETPLACE_CATALOG.find(
      (c) => c.manifest.id === SPRINT_CHANGELOG_PLUGIN_ID,
    )!;
    await runtime.pluginManager.installMarketplacePlugin(
      SPRINT_CHANGELOG_PLUGIN_ID,
      changelogEntry.manifest.permissions,
      { acceptUnverifiedRisk: true },
    );
    await runtime.pluginManager.setPluginEnabled(
      SPRINT_CHANGELOG_PLUGIN_ID,
      false,
    );
    const savedChangelog = host.diskPlugins.get(SPRINT_CHANGELOG_PLUGIN_ID)!;
    host.diskPlugins.set(SPRINT_CHANGELOG_PLUGIN_ID, {
      ...savedChangelog,
      unverifiedRiskAccepted: false,
    });
    await expect(
      apollo.mutate({
        mutation: gql`
          mutation BypassUnverifiedEnable {
            setPluginEnabled(
              pluginId: "community.sprint-changelog"
              enabled: true
            ) {
              id
              enabled
            }
          }
        `,
      }),
    ).rejects.toThrow(/explicit risk acceptance/i);
    expect(
      runtime.kernel
        .listPlugins()
        .find((p) => p.id === SPRINT_CHANGELOG_PLUGIN_ID)?.enabled,
    ).toBe(false);

    apollo.stop();
    await runtime.dispose();
    await host.rawSqlite.close();
  });
});
