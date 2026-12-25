import type {
  LoggerPort,
  LogyxKernel,
  PluginCapability,
  PluginInfo,
} from '@logyx/core';
import {
  CURATED_MARKETPLACE_CATALOG,
  PLUGIN_SAFETY_ADVISORIES,
} from '@logyx/plugin-daily-standup';
import {
  assertManifestMatchesPlugin,
  createPluginRuntimeSdk,
  evaluatePluginTrust,
  findSafetyAdvisory,
  parsePluginManifest,
  resolveDynamicPluginExport,
  type MarketplacePluginEntry,
  type PluginManifest,
  type PluginSafetyAdvisory,
  type PluginTrustEvaluation,
  type PluginTrustStatus,
  type PluginUiContribution,
  type PluginUiSlot,
  type RemovedUnsafePluginNotice,
} from '@logyx/plugin-sdk';
import {
  invokePluginsDismissRemovedNotice,
  invokePluginsInspectFolder,
  invokePluginsInstallBundle,
  invokePluginsInstallFromFolder,
  invokePluginsListInstalled,
  invokePluginsListRemovedUnsafe,
  invokePluginsPurgeUnsafe,
  invokePluginsReadEntry,
  invokePluginsSetEnabled,
  invokePluginsUninstall,
  type InspectedPluginFolder,
  type InstalledPluginRecord,
  type TauriInvokeFn,
} from '../core/tauri-ipc.js';

export type DynamicPluginModuleLoader = (
  entryCode: string,
  pluginId: string,
) => Promise<Record<string, unknown>>;

export interface PluginTrustOptions {
  readonly acceptUnverifiedRisk?: boolean;
}

export interface ActivePluginUiContribution {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly trustStatus: PluginTrustStatus;
  readonly contribution: PluginUiContribution;
}

export interface ManagedPluginView {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly author: string;
  readonly source: 'core' | 'marketplace' | 'local';
  readonly enabled: boolean;
  readonly permissions: readonly PluginCapability[];
  readonly approvedPermissions: readonly PluginCapability[];
  readonly needsReapproval: boolean;
  readonly commands: readonly string[];
  readonly queries: readonly string[];
  readonly manifest: PluginManifest | null;
  readonly loadError: string | null;
  readonly trustStatus: PluginTrustStatus;
  readonly verifiedBy: string | null;
  readonly verifiedAt: string | null;
  readonly trustReason: string;
  readonly integrityValid: boolean;
  readonly unverifiedRiskAccepted: boolean;
  readonly uiContributions: readonly PluginUiContribution[];
}

export interface DesktopPluginManagerOptions {
  readonly kernel: LogyxKernel;
  readonly invoke: TauriInvokeFn;
  readonly logger: LoggerPort;
  readonly catalog?: readonly MarketplacePluginEntry[];
  readonly advisories?: readonly PluginSafetyAdvisory[];
  readonly moduleLoader?: DynamicPluginModuleLoader;
  readonly onChanged?: (operation: string) => void;
}

interface TrustSnapshot {
  readonly status: PluginTrustStatus;
  readonly verifiedBy: string | null;
  readonly verifiedAt: string | null;
  readonly reason: string;
  readonly integrityValid: boolean;
}

type MountMode = 'boot' | 'install' | 'enable';

function formatTrustReason(evaluation: PluginTrustEvaluation): string {
  if (evaluation.reason && evaluation.reason.trim().length > 0) {
    return evaluation.reason;
  }
  if (evaluation.status === 'verified') {
    return 'Verified by LogyxCode Security Team.';
  }
  return 'This plugin has not been verified by the LogyxCode Review Team.';
}

async function defaultBlobModuleLoader(
  entryCode: string,
): Promise<Record<string, unknown>> {
  const blob = new Blob([entryCode], { type: 'text/javascript' });
  const url = URL.createObjectURL(blob);
  try {
    return (await import(
      /* turbopackIgnore: true */ /* webpackIgnore: true */ /* @vite-ignore */ url
    )) as Record<string, unknown>;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class DesktopPluginManager {
  private readonly kernel: LogyxKernel;
  private readonly invoke: TauriInvokeFn;
  private readonly logger: LoggerPort;
  private readonly catalog: readonly MarketplacePluginEntry[];
  private readonly advisories: readonly PluginSafetyAdvisory[];
  private readonly moduleLoader: DynamicPluginModuleLoader;
  private readonly onChanged?: (operation: string) => void;
  private readonly sdk = createPluginRuntimeSdk();
  private readonly manifests = new Map<string, PluginManifest>();
  private readonly diskRecords = new Map<string, InstalledPluginRecord>();
  private readonly loadErrors = new Map<string, string>();
  private readonly trustCache = new Map<string, PluginTrustEvaluation>();

  constructor(options: DesktopPluginManagerOptions) {
    this.kernel = options.kernel;
    this.invoke = options.invoke;
    this.logger = options.logger;
    this.catalog = options.catalog ?? CURATED_MARKETPLACE_CATALOG;
    this.advisories = options.advisories ?? PLUGIN_SAFETY_ADVISORIES;
    this.moduleLoader = options.moduleLoader ?? defaultBlobModuleLoader;
    this.onChanged = options.onChanged;
  }

  public listCatalog(): readonly MarketplacePluginEntry[] {
    return this.catalog;
  }

  public async loadInstalledPlugins(): Promise<PluginInfo[]> {
    const records = await invokePluginsListInstalled(this.invoke);
    const loaded: PluginInfo[] = [];
    this.diskRecords.clear();
    this.loadErrors.clear();
    this.trustCache.clear();

    for (const record of records) {
      this.diskRecords.set(record.id, record);
      try {
        const info = await this.mountRecordFromDisk(record.id, {
          mode: 'boot',
          record,
        });
        if (info) {
          loaded.push(info);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.loadErrors.set(record.id, msg);
        this.logger.warn(
          `Failed to load desktop plugin '${record.id}': ${msg}`,
        );
      }
    }
    return loaded;
  }

  public async listInstalled(): Promise<ManagedPluginView[]> {
    try {
      const records = await invokePluginsListInstalled(this.invoke);
      this.diskRecords.clear();
      for (const rec of records) {
        this.diskRecords.set(rec.id, rec);
      }
    } catch {
      // Fall back to kernel-only view on minimal mock transports.
    }

    const kernelPlugins = new Map<string, PluginInfo>();
    for (const info of this.kernel.listPlugins()) {
      kernelPlugins.set(info.id, info);
    }

    const views: ManagedPluginView[] = [];
    const seen = new Set<string>();

    for (const [id, rec] of this.diskRecords.entries()) {
      seen.add(id);
      if (!this.trustCache.has(id)) {
        await this.populateTrustCacheFromDisk(rec);
      }
      const kernelInfo = kernelPlugins.get(id);
      const manifest = this.readOrParseManifest(id, rec);
      const trust = this.resolveTrustSnapshot(
        id,
        rec.source === 'marketplace' ? 'marketplace' : 'local',
        rec,
      );
      views.push({
        id,
        name: kernelInfo?.name ?? rec.manifest.name,
        version: kernelInfo?.version ?? rec.manifest.version,
        description: kernelInfo?.description ?? rec.manifest.description,
        author: kernelInfo?.author ?? rec.manifest.author,
        source: rec.source === 'marketplace' ? 'marketplace' : 'local',
        enabled:
          kernelInfo && !rec.needsReapproval && trust.status !== 'unsafe'
            ? kernelInfo.enabled
            : false,
        permissions:
          manifest?.permissions ??
          (rec.manifest.permissions as PluginCapability[]),
        approvedPermissions: rec.approvedPermissions as PluginCapability[],
        needsReapproval: rec.needsReapproval,
        commands: kernelInfo?.commands ?? [],
        queries: kernelInfo?.queries ?? [],
        manifest,
        loadError: this.loadErrors.get(id) ?? null,
        trustStatus: trust.status,
        verifiedBy: trust.verifiedBy,
        verifiedAt: trust.verifiedAt,
        trustReason: trust.reason,
        integrityValid: trust.integrityValid,
        unverifiedRiskAccepted: rec.unverifiedRiskAccepted === true,
        uiContributions: manifest?.uiContributions ?? [],
      });
    }

    for (const info of kernelPlugins.values()) {
      if (seen.has(info.id)) {
        continue;
      }
      const manifest = this.manifests.get(info.id) ?? null;
      const trust = this.resolveTrustSnapshot(info.id, info.source);
      views.push({
        id: info.id,
        name: info.name,
        version: info.version,
        description: info.description ?? '',
        author: info.author ?? 'LogyxCode',
        source: info.source,
        enabled: info.enabled,
        permissions: info.permissions,
        approvedPermissions: info.permissions,
        needsReapproval: false,
        commands: info.commands,
        queries: info.queries,
        manifest,
        loadError: null,
        trustStatus: trust.status,
        verifiedBy: trust.verifiedBy,
        verifiedAt: trust.verifiedAt,
        trustReason: trust.reason,
        integrityValid: trust.integrityValid,
        unverifiedRiskAccepted: false,
        uiContributions: manifest?.uiContributions ?? [],
      });
    }

    return views;
  }

  public getActiveUiContributions(
    slot?: PluginUiSlot,
  ): ActivePluginUiContribution[] {
    const result: ActivePluginUiContribution[] = [];
    for (const info of this.kernel.listPlugins()) {
      if (!info.enabled) {
        continue;
      }
      const diskRecord = this.diskRecords.get(info.id);
      if (diskRecord?.needsReapproval) {
        continue;
      }
      const trust = this.resolveTrustSnapshot(info.id, info.source, diskRecord);
      if (trust.status === 'unsafe') {
        continue;
      }
      const contributions = this.manifests.get(info.id)?.uiContributions ?? [];
      for (const contribution of contributions) {
        if (slot && contribution.slot !== slot) {
          continue;
        }
        result.push({
          pluginId: info.id,
          pluginName: info.name,
          trustStatus: trust.status,
          contribution,
        });
      }
    }
    return result;
  }

  public async listRemovedUnsafeNotices(): Promise<
    RemovedUnsafePluginNotice[]
  > {
    try {
      return await invokePluginsListRemovedUnsafe(this.invoke);
    } catch {
      return [];
    }
  }

  public async dismissRemovedUnsafeNotice(pluginId: string): Promise<void> {
    await invokePluginsDismissRemovedNotice(this.invoke, pluginId);
    this.onChanged?.('plugins.unsafe-dismissed');
  }

  public async inspectFolder(
    folderPath: string,
  ): Promise<InspectedPluginFolder & { parsedManifest: PluginManifest }> {
    const inspected = await invokePluginsInspectFolder(this.invoke, folderPath);
    const parsedManifest = parsePluginManifest(inspected.manifest);
    return { ...inspected, parsedManifest };
  }

  public async installMarketplacePlugin(
    pluginId: string,
    approvedPermissions: readonly PluginCapability[],
    options?: PluginTrustOptions,
  ): Promise<PluginInfo> {
    const entry = this.findCatalogEntry(pluginId);
    if (!entry) {
      throw new Error(`Marketplace plugin '${pluginId}' was not found.`);
    }
    const manifest = parsePluginManifest(entry.manifest);
    const evaluation = evaluatePluginTrust({
      pluginId: manifest.id,
      version: manifest.version,
      entryCode: entry.bundleSource,
      catalogEntry: entry,
      advisories: this.advisories,
    });
    if (evaluation.status === 'unsafe') {
      throw new Error(
        `Blocked unsafe plugin '${pluginId}': ${formatTrustReason(evaluation)}`,
      );
    }
    if (
      evaluation.status === 'unverified' &&
      options?.acceptUnverifiedRisk !== true
    ) {
      const detail = !evaluation.integrityValid
        ? ` ${formatTrustReason(evaluation)}`
        : '';
      throw new Error(
        `Unverified plugin '${pluginId}' requires explicit risk acceptance before installing.${detail}`,
      );
    }

    const approvedSet = new Set(approvedPermissions);
    for (const perm of manifest.permissions) {
      if (!approvedSet.has(perm)) {
        throw new Error(
          `Capability '${perm}' must be approved before installing '${pluginId}'.`,
        );
      }
    }

    const unverifiedRiskAccepted =
      evaluation.status === 'unverified' &&
      options?.acceptUnverifiedRisk === true;
    await invokePluginsInstallBundle(this.invoke, {
      manifestJson: JSON.stringify(manifest),
      entryCode: entry.bundleSource,
      source: 'marketplace',
      approvedPermissions: [...manifest.permissions],
      enableAfterInstall: true,
      unverifiedRiskAccepted,
    });
    this.trustCache.set(manifest.id, evaluation);
    const info = await this.mountPluginCode(
      manifest,
      entry.bundleSource,
      'marketplace',
      manifest.permissions,
      true,
    );
    await this.refreshDiskRecord(manifest.id);
    this.onChanged?.('plugins.install');
    return info;
  }

  public async installFromFolder(
    folderPath: string,
    approvedPermissions: readonly PluginCapability[],
    options?: PluginTrustOptions,
  ): Promise<PluginInfo> {
    const inspected = await this.inspectFolder(folderPath);
    const manifest = inspected.parsedManifest;
    const advisory = findSafetyAdvisory(
      manifest.id,
      manifest.version,
      this.advisories,
    );
    if (advisory) {
      throw new Error(
        `Blocked unsafe plugin '${manifest.id}': ${advisory.reason}`,
      );
    }
    if (options?.acceptUnverifiedRisk !== true) {
      throw new Error(
        `Unverified plugin '${manifest.id}' requires explicit risk acceptance before installing from a local folder.`,
      );
    }

    const record = await invokePluginsInstallFromFolder(this.invoke, {
      folderPath,
      approvedPermissions: [...approvedPermissions],
      enableAfterInstall: true,
      unverifiedRiskAccepted: true,
    });
    this.diskRecords.set(record.id, record);
    const info = await this.mountRecordFromDisk(record.id, {
      mode: 'install',
      record,
      allowTamperedConsent: true,
    });
    if (!info) {
      throw new Error(`Failed to mount installed plugin '${record.id}'.`);
    }
    this.onChanged?.('plugins.install');
    return info;
  }

  public async setPluginEnabled(
    pluginId: string,
    enabled: boolean,
    approvedPermissions?: readonly PluginCapability[],
    options?: PluginTrustOptions,
  ): Promise<PluginInfo> {
    if (pluginId.startsWith('core.')) {
      throw new Error(`Built-in plugin '${pluginId}' cannot be toggled.`);
    }
    if (enabled) {
      await this.assertTrustBeforeEnable(pluginId, options);
    }

    const updated = await invokePluginsSetEnabled(this.invoke, {
      pluginId,
      enabled,
      ...(approvedPermissions ? { approvedPermissions } : {}),
      ...(options?.acceptUnverifiedRisk !== undefined
        ? { unverifiedRiskAccepted: options.acceptUnverifiedRisk }
        : {}),
    });
    this.diskRecords.set(pluginId, updated);

    const inKernel = this.kernel.listPlugins().some((p) => p.id === pluginId);
    if (!inKernel && enabled) {
      const mounted = await this.mountRecordFromDisk(pluginId, {
        mode: 'enable',
        record: updated,
        allowTamperedConsent: options?.acceptUnverifiedRisk === true,
      });
      if (!mounted) {
        throw new Error(`Failed to enable plugin '${pluginId}'.`);
      }
      this.onChanged?.('plugins.toggle');
      return mounted;
    }

    if (inKernel) {
      if (enabled) {
        await this.kernel.enablePlugin(pluginId);
        this.loadErrors.delete(pluginId);
      } else {
        await this.kernel.disablePlugin(pluginId);
      }
    }

    const info = this.kernel.listPlugins().find((p) => p.id === pluginId);
    if (!info) {
      throw new Error(`Plugin '${pluginId}' is not registered.`);
    }
    this.onChanged?.('plugins.toggle');
    return info;
  }

  public async uninstallPlugin(pluginId: string): Promise<boolean> {
    if (pluginId.startsWith('core.')) {
      throw new Error(`Built-in plugin '${pluginId}' cannot be uninstalled.`);
    }
    await this.kernel.unregisterPlugin(pluginId);
    this.manifests.delete(pluginId);
    this.diskRecords.delete(pluginId);
    this.loadErrors.delete(pluginId);
    this.trustCache.delete(pluginId);
    const removed = await invokePluginsUninstall(this.invoke, pluginId);
    this.onChanged?.('plugins.uninstall');
    return removed;
  }

  private findCatalogEntry(
    pluginId: string,
  ): MarketplacePluginEntry | undefined {
    return this.catalog.find((item) => item.manifest.id === pluginId);
  }

  private readOrParseManifest(
    id: string,
    record: InstalledPluginRecord,
  ): PluginManifest | null {
    const cached = this.manifests.get(id);
    if (cached) {
      return cached;
    }
    try {
      const parsed = parsePluginManifest(record.manifest);
      this.manifests.set(id, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  private async populateTrustCacheFromDisk(
    record: InstalledPluginRecord,
  ): Promise<void> {
    try {
      const payload = await invokePluginsReadEntry(this.invoke, record.id);
      const evaluation = evaluatePluginTrust({
        pluginId: payload.id,
        version: payload.manifest.version,
        entryCode: payload.entryCode,
        catalogEntry: this.findCatalogEntry(payload.id),
        advisories: this.advisories,
      });
      this.trustCache.set(payload.id, evaluation);
    } catch {
      // Minimal mock transports may omit plugins_read_entry.
    }
  }

  private resolveTrustSnapshot(
    pluginId: string,
    source: 'core' | 'marketplace' | 'local',
    diskRecord?: InstalledPluginRecord,
  ): TrustSnapshot {
    if (source === 'core' && !diskRecord) {
      return {
        status: 'verified',
        verifiedBy: 'LogyxCode Core',
        verifiedAt: null,
        reason: 'Built-in LogyxCode core plugin.',
        integrityValid: true,
      };
    }

    const cached = this.trustCache.get(pluginId);
    if (cached) {
      return {
        status: cached.status,
        verifiedBy: cached.verifiedBy,
        verifiedAt: cached.verifiedAt,
        reason: formatTrustReason(cached),
        integrityValid: cached.integrityValid,
      };
    }

    const version = diskRecord?.manifest.version ?? '';
    const advisory = version
      ? findSafetyAdvisory(pluginId, version, this.advisories)
      : null;
    if (advisory) {
      return {
        status: 'unsafe',
        verifiedBy: null,
        verifiedAt: null,
        reason: advisory.reason,
        integrityValid: false,
      };
    }

    return {
      status: 'unverified',
      verifiedBy: null,
      verifiedAt: null,
      reason: 'Bundle integrity has not been verified yet.',
      integrityValid: false,
    };
  }

  private async assertTrustBeforeEnable(
    pluginId: string,
    options?: PluginTrustOptions,
  ): Promise<void> {
    const payload = await invokePluginsReadEntry(this.invoke, pluginId);
    const advisory = findSafetyAdvisory(
      payload.id,
      payload.manifest.version,
      this.advisories,
    );
    if (advisory) {
      await this.purgeUnsafePlugin({
        pluginId: payload.id,
        pluginName: payload.manifest.name,
        version: payload.manifest.version,
        advisory,
      });
      throw new Error(
        `Blocked unsafe plugin '${pluginId}': ${advisory.reason}`,
      );
    }

    const manifest = parsePluginManifest(payload.manifest);
    const evaluation = evaluatePluginTrust({
      pluginId: manifest.id,
      version: manifest.version,
      entryCode: payload.entryCode,
      catalogEntry: this.findCatalogEntry(manifest.id),
      advisories: this.advisories,
    });
    this.trustCache.set(manifest.id, evaluation);
    this.manifests.set(manifest.id, manifest);

    if (evaluation.status === 'unsafe' && evaluation.advisory) {
      await this.purgeUnsafePlugin({
        pluginId: manifest.id,
        pluginName: manifest.name,
        version: manifest.version,
        advisory: evaluation.advisory,
      });
      throw new Error(
        `Blocked unsafe plugin '${pluginId}': ${formatTrustReason(evaluation)}`,
      );
    }

    const hasConsent =
      options?.acceptUnverifiedRisk === true ||
      (payload.unverifiedRiskAccepted === true && evaluation.integrityValid);
    if (evaluation.status === 'unverified' && !hasConsent) {
      throw new Error(
        !evaluation.integrityValid
          ? `Plugin '${pluginId}' failed SHA-256 integrity verification and requires explicit risk acceptance before enabling.`
          : `Unverified plugin '${pluginId}' requires explicit risk acceptance before enabling.`,
      );
    }
  }

  private async purgeUnsafePlugin(meta: {
    pluginId: string;
    pluginName: string;
    version: string;
    advisory: PluginSafetyAdvisory;
  }): Promise<void> {
    await this.kernel.unregisterPlugin(meta.pluginId);
    try {
      await invokePluginsPurgeUnsafe(this.invoke, {
        pluginId: meta.pluginId,
        pluginName: meta.pluginName,
        version: meta.version,
        advisoryId: meta.advisory.advisoryId,
        reason: meta.advisory.reason,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to purge unsafe plugin '${meta.pluginId}' from disk: ${msg}`,
      );
    }
    this.diskRecords.delete(meta.pluginId);
    this.manifests.delete(meta.pluginId);
    this.trustCache.delete(meta.pluginId);
    this.loadErrors.delete(meta.pluginId);
    this.logger.warn(
      `Removed unsafe plugin '${meta.pluginId}' (${meta.advisory.advisoryId}): ${meta.advisory.reason}`,
    );
    this.onChanged?.('plugins.unsafe-removed');
  }

  private async refreshDiskRecord(pluginId: string): Promise<void> {
    const records = await invokePluginsListInstalled(this.invoke);
    const match = records.find((r) => r.id === pluginId);
    if (match) {
      this.diskRecords.set(pluginId, match);
    }
  }

  private async mountRecordFromDisk(
    pluginId: string,
    options: {
      mode: MountMode;
      record?: InstalledPluginRecord;
      allowTamperedConsent?: boolean;
    },
  ): Promise<PluginInfo | null> {
    const preAdvisory = options.record
      ? findSafetyAdvisory(
          options.record.id,
          options.record.manifest.version,
          this.advisories,
        )
      : null;
    if (preAdvisory && options.record) {
      await this.purgeUnsafePlugin({
        pluginId: options.record.id,
        pluginName: options.record.manifest.name,
        version: options.record.manifest.version,
        advisory: preAdvisory,
      });
      if (options.mode === 'boot') {
        return null;
      }
      throw new Error(
        `Blocked unsafe plugin '${options.record.id}': ${preAdvisory.reason}`,
      );
    }

    const payload = await invokePluginsReadEntry(this.invoke, pluginId);
    const payloadAdvisory = findSafetyAdvisory(
      payload.id,
      payload.manifest.version,
      this.advisories,
    );
    if (payloadAdvisory) {
      await this.purgeUnsafePlugin({
        pluginId: payload.id,
        pluginName: payload.manifest.name,
        version: payload.manifest.version,
        advisory: payloadAdvisory,
      });
      if (options.mode === 'boot') {
        return null;
      }
      throw new Error(
        `Blocked unsafe plugin '${payload.id}': ${payloadAdvisory.reason}`,
      );
    }

    const manifest = parsePluginManifest(payload.manifest);
    const evaluation = evaluatePluginTrust({
      pluginId: manifest.id,
      version: manifest.version,
      entryCode: payload.entryCode,
      catalogEntry: this.findCatalogEntry(manifest.id),
      advisories: this.advisories,
    });
    this.manifests.set(manifest.id, manifest);
    this.trustCache.set(manifest.id, evaluation);

    if (evaluation.status === 'unsafe' && evaluation.advisory) {
      await this.purgeUnsafePlugin({
        pluginId: manifest.id,
        pluginName: manifest.name,
        version: manifest.version,
        advisory: evaluation.advisory,
      });
      if (options.mode === 'boot') {
        return null;
      }
      throw new Error(
        `Blocked unsafe plugin '${manifest.id}': ${formatTrustReason(evaluation)}`,
      );
    }

    if (payload.needsReapproval) {
      await this.kernel.unregisterPlugin(manifest.id);
      this.loadErrors.set(
        manifest.id,
        'Plugin permissions changed on disk and require re-approval.',
      );
      return null;
    }

    const riskAccepted = payload.unverifiedRiskAccepted === true;
    const integrityBlocked =
      evaluation.status === 'unverified' &&
      !evaluation.integrityValid &&
      !options.allowTamperedConsent;
    const consentBlocked =
      evaluation.status === 'unverified' && !riskAccepted;
    if (integrityBlocked || consentBlocked) {
      await this.kernel.unregisterPlugin(manifest.id);
      this.loadErrors.set(
        manifest.id,
        !evaluation.integrityValid
          ? 'Bundle SHA-256 hash does not match the reviewed release. Re-verification or explicit consent is required.'
          : 'Unverified plugin requires explicit risk acceptance before running.',
      );
      return null;
    }

    const source = payload.source === 'marketplace' ? 'marketplace' : 'local';
    return this.mountPluginCode(
      manifest,
      payload.entryCode,
      source,
      payload.approvedPermissions as PluginCapability[],
      payload.enabled,
    );
  }

  private async mountPluginCode(
    manifest: PluginManifest,
    entryCode: string,
    source: 'marketplace' | 'local',
    approvedPermissions: readonly PluginCapability[],
    enabled: boolean,
  ): Promise<PluginInfo> {
    const moduleExports = await this.moduleLoader(entryCode, manifest.id);
    const rawPlugin = resolveDynamicPluginExport(moduleExports, this.sdk);
    assertManifestMatchesPlugin(manifest, rawPlugin, approvedPermissions);

    await this.kernel.unregisterPlugin(manifest.id);
    const info = await this.kernel.installPlugin(
      {
        ...rawPlugin,
        description: rawPlugin.description ?? manifest.description,
        author: rawPlugin.author ?? manifest.author,
        source,
      },
      { enabled },
    );
    this.manifests.set(manifest.id, manifest);
    this.loadErrors.delete(manifest.id);
    return info;
  }
}
