'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  LayoutGrid,
  Loader2,
  Puzzle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  acquireSharedDesktopRuntime,
  type DesktopRuntime,
  type ManagedPluginView,
} from '@/lib/desktop-runtime';
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';
import {
  InstalledPluginsDocument,
  SetPluginEnabledDocument,
  UninstallPluginDocument,
} from '@/src/gql/graphql';
import {
  CURATED_MARKETPLACE_CATALOG,
  PLUGIN_SAFETY_ADVISORIES,
} from '@logyx/plugin-daily-standup';
import {
  findSafetyAdvisory,
  summarizeCapabilityRisk,
  type MarketplacePluginEntry,
  type PluginCapability,
  type PluginManifest,
  type PluginTrustStatus,
  type PluginUiContribution,
  type PluginUiSlot,
  type RemovedUnsafePluginNotice,
} from '@logyx/plugin-sdk';
import {
  PLUGIN_UI_SLOT_LABELS,
  PluginCapabilityDialog,
} from './PluginCapabilityDialog';

export interface PluginsTabProps {
  readonly isDesktop: boolean;
}

type ActiveSubTab = 'installed' | 'marketplace';
type CategoryFilter = 'all' | 'productivity' | 'knowledge';
type TrustFilter = 'all' | 'verified' | 'unverified';

interface PendingApprovalState {
  readonly manifest: PluginManifest;
  readonly source: 'marketplace' | 'local' | 'core';
  readonly mode: 'install' | 'reapprove' | 'inspect';
  readonly trustStatus: PluginTrustStatus;
  readonly verifiedBy: string | null;
  readonly trustReason: string | null;
  readonly integrityValid: boolean;
  readonly advisoryReason: string | null;
  readonly folderPath?: string;
}

interface NormalizedPluginRow {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly author: string;
  readonly source: 'core' | 'marketplace' | 'local';
  readonly enabled: boolean;
  readonly permissions: readonly PluginCapability[];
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

function resolveCatalogEntry(
  pluginId: string,
): MarketplacePluginEntry | null {
  return (
    CURATED_MARKETPLACE_CATALOG.find(
      (entry) => entry.manifest.id === pluginId,
    ) ?? null
  );
}

function getMarketplaceTrustStatus(
  entry: MarketplacePluginEntry,
): { status: PluginTrustStatus; advisoryReason: string | null } {
  const advisory = findSafetyAdvisory(
    entry.manifest.id,
    entry.manifest.version,
    PLUGIN_SAFETY_ADVISORIES,
  );
  if (advisory) {
    return { status: 'unsafe', advisoryReason: advisory.reason };
  }
  const status: PluginTrustStatus =
    entry.verification?.status ?? (entry.verified ? 'verified' : 'unverified');
  return { status, advisoryReason: null };
}

function getUniqueSlotLabels(
  contributions: readonly PluginUiContribution[],
): string[] {
  const seen = new Set<PluginUiSlot>();
  const labels: string[] = [];
  for (const contribution of contributions) {
    if (!seen.has(contribution.slot)) {
      seen.add(contribution.slot);
      labels.push(PLUGIN_UI_SLOT_LABELS[contribution.slot]);
    }
  }
  return labels;
}

function fromManagedView(view: ManagedPluginView): NormalizedPluginRow {
  return {
    id: view.id,
    name: view.name,
    version: view.version,
    description: view.description,
    author: view.author,
    source: view.source,
    enabled: view.enabled,
    permissions: view.permissions,
    needsReapproval: view.needsReapproval,
    commands: view.commands,
    queries: view.queries,
    manifest: view.manifest,
    loadError: view.loadError,
    trustStatus: view.trustStatus,
    verifiedBy: view.verifiedBy,
    verifiedAt: view.verifiedAt,
    trustReason: view.trustReason,
    integrityValid: view.integrityValid,
    unverifiedRiskAccepted: view.unverifiedRiskAccepted,
    uiContributions: view.uiContributions,
  };
}

function toSyntheticManifest(row: NormalizedPluginRow): PluginManifest {
  if (row.manifest) {
    return row.manifest;
  }
  return {
    id: row.id.startsWith('core.') ? `inspected.${row.id}` : row.id,
    name: row.name,
    version: row.version,
    description: row.description || `${row.name} plugin`,
    author: row.author || 'LogyxCode',
    category: 'utilities',
    permissions: [...row.permissions],
    entry: './entry.js',
    uiContributions:
      row.uiContributions.length > 0 ? [...row.uiContributions] : undefined,
  };
}

function requiresDesktopReapproval(plugin: NormalizedPluginRow): boolean {
  if (plugin.needsReapproval) return true;
  if (plugin.trustStatus === 'unsafe') return true;
  if (!plugin.integrityValid) return true;
  return plugin.trustStatus === 'unverified' && !plugin.unverifiedRiskAccepted;
}

function TrustBadge({
  trustStatus,
  integrityValid,
  verifiedBy,
  trustReason,
}: {
  readonly trustStatus: PluginTrustStatus;
  readonly integrityValid: boolean;
  readonly verifiedBy: string | null;
  readonly trustReason: string | null;
}): React.ReactElement {
  if (trustStatus === 'unsafe') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="destructive" className="gap-1 text-[10px]">
            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
            Unsafe
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {trustReason || 'Blocked by a LogyxCode security advisory.'}
        </TooltipContent>
      </Tooltip>
    );
  }

  if (trustStatus === 'verified' && integrityValid) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Verified Safe
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          Reviewed by {verifiedBy || 'LogyxCode Security Team'} · SHA-256
          verified
        </TooltipContent>
      </Tooltip>
    );
  }

  const label = integrityValid ? 'Unverified' : 'Tampered / Unverified';
  const tip = integrityValid
    ? trustReason || 'Awaiting LogyxCode review'
    : trustReason || 'Bundle SHA-256 mismatch against reviewed release';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
        >
          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
          {label}
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}

function UiLocationBadges({
  contributions,
}: {
  readonly contributions: readonly PluginUiContribution[];
}): React.ReactElement | null {
  const slotLabels = getUniqueSlotLabels(contributions);
  if (slotLabels.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
        <LayoutGrid className="h-3 w-3" aria-hidden="true" />
        Workspace UI Locations:
      </span>
      {slotLabels.map((label) => (
        <Badge key={label} variant="secondary" className="text-[10px]">
          {label}
        </Badge>
      ))}
    </div>
  );
}

function RemovedUnsafeBanner({
  notices,
  dismissingId,
  onDismiss,
}: {
  readonly notices: readonly RemovedUnsafePluginNotice[];
  readonly dismissingId: string | null;
  readonly onDismiss: (pluginId: string) => void;
}): React.ReactElement | null {
  if (notices.length === 0) {
    return null;
  }
  return (
    <div
      role="alert"
      data-testid="removed-unsafe-banner"
      className="space-y-2.5 rounded-lg border border-destructive/45 bg-destructive/10 p-3.5"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-destructive">
        <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Auto-Removed Unsafe{' '}
          {notices.length === 1 ? 'Plugin' : `Plugins (${notices.length})`}
        </span>
      </div>
      <div className="space-y-2">
        {notices.map((notice) => (
          <div
            key={notice.pluginId}
            className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-destructive/30 bg-background/80 p-2.5"
          >
            <div className="min-w-0 space-y-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-foreground">
                  {notice.pluginName}
                </span>
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {notice.pluginId}
                </code>
                <Badge variant="outline" className="font-mono text-[10px]">
                  v{notice.version}
                </Badge>
                <Badge variant="destructive" className="font-mono text-[10px]">
                  {notice.advisoryId}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {notice.reason}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={dismissingId === notice.pluginId}
              onClick={() => onDismiss(notice.pluginId)}
            >
              Dismiss
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PluginsTab({ isDesktop }: PluginsTabProps): React.ReactElement {
  const [subTab, setSubTab] = useState<ActiveSubTab>('installed');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [trustFilter, setTrustFilter] = useState<TrustFilter>('all');
  const [showCore, setShowCore] = useState(false);

  const [runtime, setRuntime] = useState<DesktopRuntime | null>(null);
  const [desktopPlugins, setDesktopPlugins] = useState<NormalizedPluginRow[]>(
    [],
  );
  const [removedUnsafeNotices, setRemovedUnsafeNotices] = useState<
    RemovedUnsafePluginNotice[]
  >([]);
  const [dismissingNoticeId, setDismissingNoticeId] = useState<string | null>(
    null,
  );
  const [loadingDesktop, setLoadingDesktop] = useState(isDesktop);
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);

  const [approval, setApproval] = useState<PendingApprovalState | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [uninstallTarget, setUninstallTarget] =
    useState<NormalizedPluginRow | null>(null);

  const {
    data: webPluginsData,
    loading: loadingWeb,
    refetch: refetchWebPlugins,
  } = useQuery(InstalledPluginsDocument, {
    skip: isDesktop,
    fetchPolicy: 'network-only',
  });

  const [setPluginEnabledMutation] = useMutation(SetPluginEnabledDocument);
  const [uninstallPluginMutation] = useMutation(UninstallPluginDocument);

  const refreshDesktopPlugins = useCallback(
    async (rt: DesktopRuntime): Promise<void> => {
      const [views, notices] = await Promise.all([
        rt.pluginManager.listInstalled(),
        typeof rt.pluginManager.listRemovedUnsafeNotices === 'function'
          ? rt.pluginManager.listRemovedUnsafeNotices()
          : Promise.resolve([]),
      ]);
      setDesktopPlugins(views.map(fromManagedView));
      setRemovedUnsafeNotices(notices);
    },
    [],
  );

  useEffect(() => {
    if (!isDesktop) {
      setLoadingDesktop(false);
      return;
    }
    let active = true;
    setLoadingDesktop(true);
    acquireSharedDesktopRuntime()
      .then(async (rt) => {
        if (!active) return;
        setRuntime(rt);
        await refreshDesktopPlugins(rt);
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error(
          error instanceof Error ? error.message : 'Failed to load plugins',
        );
      })
      .finally(() => {
        if (active) setLoadingDesktop(false);
      });
    return () => {
      active = false;
    };
  }, [isDesktop, refreshDesktopPlugins]);

  const allPlugins = useMemo<NormalizedPluginRow[]>(() => {
    if (isDesktop) {
      return desktopPlugins;
    }
    return (webPluginsData?.installedPlugins ?? []).map((p) => {
      const catalogEntry = resolveCatalogEntry(p.id);
      const trust = catalogEntry
        ? getMarketplaceTrustStatus(catalogEntry)
        : { status: 'unverified' as PluginTrustStatus, advisoryReason: null };
      const source =
        p.source === 'marketplace'
          ? 'marketplace'
          : p.source === 'local'
            ? 'local'
            : 'core';
      return {
        id: p.id,
        name: p.name,
        version: p.version,
        description: p.description ?? '',
        author: p.author ?? 'LogyxCode',
        source,
        enabled: p.enabled,
        permissions: p.permissions as PluginCapability[],
        needsReapproval: false,
        commands: p.commands,
        queries: p.queries,
        manifest: catalogEntry?.manifest ?? null,
        loadError: null,
        trustStatus: source === 'core' ? 'verified' : trust.status,
        verifiedBy: catalogEntry?.verification.reviewedBy ?? null,
        verifiedAt: catalogEntry?.verification.reviewedAt ?? null,
        trustReason:
          trust.advisoryReason ??
          catalogEntry?.verification.notes ??
          'Awaiting LogyxCode review',
        integrityValid: trust.status !== 'unsafe',
        unverifiedRiskAccepted: false,
        uiContributions: catalogEntry?.manifest.uiContributions ?? [],
      };
    });
  }, [isDesktop, desktopPlugins, webPluginsData?.installedPlugins]);

  const externalPlugins = useMemo(
    () => allPlugins.filter((p) => p.source !== 'core'),
    [allPlugins],
  );
  const corePlugins = useMemo(
    () => allPlugins.filter((p) => p.source === 'core'),
    [allPlugins],
  );
  const installedIds = useMemo(
    () => new Set(allPlugins.map((p) => p.id)),
    [allPlugins],
  );

  const filteredCatalog = useMemo<readonly MarketplacePluginEntry[]>(() => {
    const q = search.trim().toLowerCase();
    return CURATED_MARKETPLACE_CATALOG.filter((entry) => {
      if (category !== 'all' && entry.manifest.category !== category) {
        return false;
      }
      if (trustFilter !== 'all') {
        const { status } = getMarketplaceTrustStatus(entry);
        if (status !== trustFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        entry.manifest.name.toLowerCase().includes(q) ||
        entry.manifest.description.toLowerCase().includes(q) ||
        entry.tagline.toLowerCase().includes(q) ||
        entry.manifest.id.toLowerCase().includes(q)
      );
    });
  }, [search, category, trustFilter]);

  const openPluginDialog = (
    plugin: NormalizedPluginRow,
    mode: 'reapprove' | 'inspect',
  ): void => {
    const advisory = findSafetyAdvisory(
      plugin.id,
      plugin.version,
      PLUGIN_SAFETY_ADVISORIES,
    );
    setApproval({
      manifest: toSyntheticManifest(plugin),
      source: plugin.source,
      mode,
      trustStatus: plugin.trustStatus,
      verifiedBy: plugin.verifiedBy,
      trustReason: plugin.trustReason,
      integrityValid: plugin.integrityValid,
      advisoryReason: advisory?.reason ?? null,
    });
  };

  const handleToggle = async (plugin: NormalizedPluginRow): Promise<void> => {
    if (
      isDesktop &&
      !plugin.enabled &&
      requiresDesktopReapproval(plugin)
    ) {
      openPluginDialog(plugin, 'reapprove');
      return;
    }
    if (isDesktop && plugin.needsReapproval) {
      openPluginDialog(plugin, 'reapprove');
      return;
    }
    setBusyPluginId(plugin.id);
    try {
      const nextEnabled = !plugin.enabled;
      if (isDesktop && runtime) {
        await runtime.pluginManager.setPluginEnabled(plugin.id, nextEnabled);
        await refreshDesktopPlugins(runtime);
      } else {
        await setPluginEnabledMutation({
          variables: { pluginId: plugin.id, enabled: nextEnabled },
        });
        await refetchWebPlugins();
      }
      toast.success(`${plugin.name} ${nextEnabled ? 'enabled' : 'disabled'}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to toggle plugin',
      );
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleDismissNotice = async (pluginId: string): Promise<void> => {
    if (!runtime) return;
    setDismissingNoticeId(pluginId);
    try {
      await runtime.pluginManager.dismissRemovedUnsafeNotice(pluginId);
      await refreshDesktopPlugins(runtime);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to dismiss notice',
      );
    } finally {
      setDismissingNoticeId(null);
    }
  };

  const handleConfirmUninstall = async (): Promise<void> => {
    if (!uninstallTarget) return;
    setBusyPluginId(uninstallTarget.id);
    try {
      if (isDesktop && runtime) {
        await runtime.pluginManager.uninstallPlugin(uninstallTarget.id);
        await refreshDesktopPlugins(runtime);
      } else {
        await uninstallPluginMutation({
          variables: { pluginId: uninstallTarget.id },
        });
        await refetchWebPlugins();
      }
      toast.success(`Uninstalled ${uninstallTarget.name}`);
      setUninstallTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to uninstall plugin',
      );
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleInstallFromFolder = async (): Promise<void> => {
    if (!runtime) return;
    try {
      const picked = await runtime.pickDirectory(
        'Select LogyxCode Plugin Folder',
      );
      if (!picked) return;
      const inspected = await runtime.pluginManager.inspectFolder(picked);
      const advisory = findSafetyAdvisory(
        inspected.parsedManifest.id,
        inspected.parsedManifest.version,
        PLUGIN_SAFETY_ADVISORIES,
      );
      setApproval({
        manifest: inspected.parsedManifest,
        source: 'local',
        mode: 'install',
        trustStatus: advisory ? 'unsafe' : 'unverified',
        verifiedBy: null,
        trustReason:
          'Local folder plugins are unverified by the LogyxCode Review Team.',
        integrityValid: !advisory,
        advisoryReason: advisory?.reason ?? null,
        folderPath: picked,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Failed to inspect plugin folder',
      );
    }
  };

  const handleApproveDialog = async (
    approvedPermissions: PluginCapability[],
    options: { acceptUnverifiedRisk: boolean },
  ): Promise<void> => {
    if (!approval || !runtime) return;
    setApprovalBusy(true);
    try {
      const trustOptions = {
        acceptUnverifiedRisk: options.acceptUnverifiedRisk,
      };
      if (approval.mode === 'reapprove') {
        await runtime.pluginManager.setPluginEnabled(
          approval.manifest.id,
          true,
          approvedPermissions,
          trustOptions,
        );
        toast.success(`Re-approved and enabled ${approval.manifest.name}`);
      } else if (approval.source === 'local' && approval.folderPath) {
        await runtime.pluginManager.installFromFolder(
          approval.folderPath,
          approvedPermissions,
          trustOptions,
        );
        toast.success(`Installed ${approval.manifest.name}`);
        setSubTab('installed');
      } else {
        await runtime.pluginManager.installMarketplacePlugin(
          approval.manifest.id,
          approvedPermissions,
          trustOptions,
        );
        toast.success(`Installed ${approval.manifest.name}`);
        setSubTab('installed');
      }
      await refreshDesktopPlugins(runtime);
      setApproval(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to activate plugin',
      );
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleOpenDocs = (): void => {
    void openDocumentationLink(DOCS_PATHS.plugins, isDesktop).catch(
      (error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Unable to open Plugin SDK & Submission Guide',
        );
      },
    );
  };

  const isLoading = isDesktop ? loadingDesktop : loadingWeb;

  return (
    <div className="space-y-5">
      <RemovedUnsafeBanner
        notices={removedUnsafeNotices}
        dismissingId={dismissingNoticeId}
        onDismiss={(pluginId) => void handleDismissNotice(pluginId)}
      />

      <Tabs
        value={subTab}
        onValueChange={(value) => setSubTab(value as ActiveSubTab)}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Plugin sections">
            <TabsTrigger value="installed" className="text-xs">
              Installed ({externalPlugins.length})
            </TabsTrigger>
            <TabsTrigger value="marketplace" className="text-xs">
              Marketplace ({CURATED_MARKETPLACE_CATALOG.length})
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={handleOpenDocs}
            >
              <span>Plugin SDK &amp; Submission Guide</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>

            {isDesktop && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => void handleInstallFromFolder()}
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Install from Folder…
              </Button>
            )}
          </div>
        </div>

        <TabsContent value="installed" className="space-y-5">
          {isLoading ? (
            <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading installed plugins...
            </div>
          ) : externalPlugins.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/80 bg-muted/15 px-6 py-10 text-center">
              <Puzzle
                className="h-7 w-7 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-foreground">
                No third-party plugins installed yet
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                Browse the Marketplace to install verified extensions with
                explicit capability review, or load a local plugin folder on
                Desktop.
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-2 text-xs"
                onClick={() => setSubTab('marketplace')}
              >
                Browse Marketplace
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {externalPlugins.map((plugin) => {
                const risk = summarizeCapabilityRisk(plugin.permissions);
                const catalogEntry = resolveCatalogEntry(plugin.id);
                const hasUpdate = Boolean(
                  isDesktop &&
                    catalogEntry &&
                    catalogEntry.manifest.version !== plugin.version,
                );
                const needsReinstall = Boolean(
                  isDesktop &&
                    catalogEntry &&
                    (!plugin.integrityValid || Boolean(plugin.loadError)),
                );

                return (
                  <div
                    key={plugin.id}
                    className="space-y-3 rounded-lg border border-border/70 bg-card/40 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {plugin.name}
                          </span>
                          <Badge
                            variant="outline"
                            className="font-mono text-[10px]"
                          >
                            v{plugin.version}
                          </Badge>
                          <Badge
                            variant="secondary"
                            className="text-[10px] capitalize"
                          >
                            {plugin.source}
                          </Badge>
                          <TrustBadge
                            trustStatus={plugin.trustStatus}
                            integrityValid={plugin.integrityValid}
                            verifiedBy={plugin.verifiedBy}
                            trustReason={plugin.trustReason}
                          />
                          {hasUpdate && catalogEntry && (
                            <Badge
                              variant="outline"
                              className="border-primary/40 bg-primary/10 text-[10px] text-primary"
                            >
                              Update available: v{catalogEntry.manifest.version}
                            </Badge>
                          )}
                          {plugin.needsReapproval && (
                            <Badge
                              variant="destructive"
                              className="gap-1 text-[10px]"
                            >
                              <AlertTriangle
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Needs Re-approval
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {plugin.description || `by ${plugin.author}`}
                        </p>
                        {plugin.loadError && (
                          <p className="text-[11px] text-destructive">
                            {plugin.loadError}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {(hasUpdate || needsReinstall) && catalogEntry && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1.5 text-xs"
                            disabled={busyPluginId === plugin.id}
                            onClick={() => {
                              const trust =
                                getMarketplaceTrustStatus(catalogEntry);
                              setApproval({
                                manifest: catalogEntry.manifest,
                                source: 'marketplace',
                                mode: 'install',
                                trustStatus: trust.status,
                                verifiedBy:
                                  catalogEntry.verification.reviewedBy ?? null,
                                trustReason:
                                  catalogEntry.verification.notes ??
                                  'This plugin has not been verified by the LogyxCode Review Team.',
                                integrityValid: trust.status !== 'unsafe',
                                advisoryReason: trust.advisoryReason,
                              });
                            }}
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            {hasUpdate
                              ? `Update to v${catalogEntry.manifest.version}`
                              : `Reinstall v${catalogEntry.manifest.version}`}
                          </Button>
                        )}
                        <Switch
                          checked={plugin.enabled}
                          aria-label={`Toggle ${plugin.name}`}
                          disabled={busyPluginId === plugin.id}
                          onCheckedChange={() => void handleToggle(plugin)}
                        />

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Inspect permissions for ${plugin.name}`}
                              onClick={() =>
                                openPluginDialog(
                                  plugin,
                                  plugin.needsReapproval
                                    ? 'reapprove'
                                    : 'inspect',
                                )
                              }
                            >
                              <ShieldCheck
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" sideOffset={6}>
                            Permissions ({risk.highestRisk} risk)
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground hover:text-destructive"
                              aria-label={`Uninstall ${plugin.name}`}
                              disabled={busyPluginId === plugin.id}
                              onClick={() => setUninstallTarget(plugin)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" sideOffset={6}>
                            Uninstall
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>

                    <UiLocationBadges contributions={plugin.uiContributions} />

                    <div className="flex flex-wrap gap-1.5">
                      {plugin.permissions.map((cap) => (
                        <code
                          key={cap}
                          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {cap}
                        </code>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Collapsible
            open={showCore}
            onOpenChange={setShowCore}
            className="rounded-lg border border-border/60 bg-muted/10"
          >
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-foreground cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {showCore ? (
                    <ChevronDown
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                  Built-in Core Modules ({corePlugins.length})
                </span>
                <Badge variant="outline" className="text-[10px]">
                  Read-only
                </Badge>
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="divide-y divide-border/50 border-t border-border/50">
              {corePlugins.map((core) => (
                <div
                  key={core.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-medium text-foreground">
                        {core.name}
                      </span>
                      <code className="text-[10px] text-muted-foreground">
                        {core.id}
                      </code>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {core.commands.length} commands · {core.queries.length}{' '}
                      queries · {core.permissions.length} capabilities
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    Built-in
                  </Badge>
                </div>
              ))}
            </CollapsibleContent>
          </Collapsible>
        </TabsContent>

        <TabsContent value="marketplace" className="space-y-4">
          {!isDesktop && (
            <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Local <code className="font-mono">.logyx/plugins/</code> installs
              run inside the <strong>LogyxCode Desktop</strong> app. On Web,
              workspace admins can toggle and inspect plugins loaded on the
              server from{' '}
              <code className="font-mono">.logyx-data/plugins/</code>.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plugins..."
                aria-label="Search marketplace plugins"
                className="h-8 pl-8 text-xs"
              />
            </div>

            <Select
              value={category}
              onValueChange={(value) => setCategory(value as CategoryFilter)}
            >
              <SelectTrigger
                size="sm"
                className="w-[150px] text-xs"
                aria-label="Filter by category"
              >
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="productivity">Productivity</SelectItem>
                <SelectItem value="knowledge">Knowledge</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={trustFilter}
              onValueChange={(value) => setTrustFilter(value as TrustFilter)}
            >
              <SelectTrigger
                size="sm"
                className="w-[155px] text-xs"
                aria-label="Filter by trust status"
              >
                <SelectValue placeholder="Trust status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Trust Levels</SelectItem>
                <SelectItem value="verified">Verified Safe</SelectItem>
                <SelectItem value="unverified">Unverified</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/80 bg-muted/15 px-6 py-8 text-center text-xs text-muted-foreground">
              No marketplace plugins match the current search and filters.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredCatalog.map((entry) => {
                const risk = summarizeCapabilityRisk(
                  entry.manifest.permissions,
                );
                const isInstalled = installedIds.has(entry.manifest.id);
                const trust = getMarketplaceTrustStatus(entry);

                return (
                  <div
                    key={entry.manifest.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-border/70 bg-card/40 p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-semibold text-foreground">
                              {entry.manifest.name}
                            </h3>
                            <TrustBadge
                              trustStatus={trust.status}
                              integrityValid={trust.status !== 'unsafe'}
                              verifiedBy={entry.verification.reviewedBy ?? null}
                              trustReason={
                                trust.advisoryReason ??
                                entry.verification.notes ??
                                null
                              }
                            />
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            v{entry.manifest.version} · {entry.manifest.author}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="shrink-0 text-[10px] capitalize"
                        >
                          {risk.highestRisk} risk
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {entry.tagline}
                      </p>

                      <UiLocationBadges
                        contributions={entry.manifest.uiContributions ?? []}
                      />

                      <ul className="space-y-1 text-[11px] text-muted-foreground">
                        {entry.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-1.5">
                            <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-primary" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-3">
                      <span className="text-[11px] text-muted-foreground">
                        {entry.manifest.permissions.length} capabilities
                      </span>
                      {isInstalled ? (
                        <Badge variant="outline" className="text-[10px]">
                          Installed
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={!isDesktop}
                          className="h-7 text-xs"
                          onClick={() =>
                            setApproval({
                              manifest: entry.manifest,
                              source: 'marketplace',
                              mode: 'install',
                              trustStatus: trust.status,
                              verifiedBy:
                                entry.verification.reviewedBy ?? null,
                              trustReason:
                                entry.verification.notes ??
                                'This plugin has not been verified by the LogyxCode Review Team.',
                              integrityValid: trust.status !== 'unsafe',
                              advisoryReason: trust.advisoryReason,
                            })
                          }
                        >
                          Install
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <PluginCapabilityDialog
        open={Boolean(approval)}
        onOpenChange={(open) => {
          if (!open) setApproval(null);
        }}
        manifest={approval?.manifest ?? null}
        source={approval?.source ?? 'marketplace'}
        mode={approval?.mode ?? 'inspect'}
        trustStatus={approval?.trustStatus ?? 'unverified'}
        verifiedBy={approval?.verifiedBy ?? null}
        trustReason={approval?.trustReason ?? null}
        integrityValid={approval?.integrityValid ?? true}
        advisoryReason={approval?.advisoryReason ?? null}
        isDesktop={isDesktop}
        submitting={approvalBusy}
        onApprove={(perms, options) => void handleApproveDialog(perms, options)}
      />

      <AlertDialog
        open={Boolean(uninstallTarget)}
        onOpenChange={(open) => {
          if (!open) setUninstallTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Uninstall {uninstallTarget?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the plugin files and unregisters its commands,
              queries, and hooks immediately. Documents created by the plugin
              are preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmUninstall()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Uninstall
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
