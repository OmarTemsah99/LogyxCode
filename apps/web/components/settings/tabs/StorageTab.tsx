'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Cloud,
  Copy,
  Database,
  FolderOpen,
  FolderSync,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import type { DesktopStorageConfig } from '@logyx/desktop-runtime';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  acquireSharedDesktopRuntime,
  type DesktopRuntime,
  type SqliteInfo,
  type VaultFileChangedEvent,
  type VaultScannedNote,
  type VaultStatus,
  type WorkspaceMirrorSummary,
} from '@/lib/desktop-runtime';
import { DesktopUpdaterCard } from '@/components/desktop/DesktopUpdaterCard';
import { cn } from '@/lib/utils';
import { getErrorMessage } from './shared';

const VAULT_FEED_LIMIT = 20;

interface VaultEventEntry {
  readonly id: string;
  readonly event: VaultFileChangedEvent;
  readonly receivedAt: string;
}

interface CopyPathButtonProps {
  readonly label: string;
  readonly copied: boolean;
  readonly onCopy: () => void;
}

function CopyPathButton({
  label,
  copied,
  onCopy,
}: CopyPathButtonProps): React.ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          onClick={onCopy}
          className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
        >
          {copied ? (
            <Check
              className="h-3.5 w-3.5 text-emerald-500"
              aria-hidden="true"
            />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {copied ? 'Copied' : label}
      </TooltipContent>
    </Tooltip>
  );
}

export interface StorageTabProps {
  readonly isDesktop: boolean;
}

function WebStorageView(): React.ReactElement {
  return (
    <div className="space-y-5 max-w-2xl">
      <div className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cloud
              className="h-5 w-5 text-muted-foreground"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Managed Cloud Storage
              </h3>
              <p className="text-xs text-muted-foreground">
                Your documents, boards, and uploads are persisted in the cloud.
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            <span>Encrypted</span>
          </Badge>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Attachments are stored securely in object storage and workspace data
          is protected with AES-256-GCM envelope encryption.
        </p>
      </div>

      <div className="rounded-xl border border-border/60 bg-muted/25 p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <HardDrive
            className="h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <span>Need unlimited offline disk storage?</span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          The LogyxCode Desktop app offers{' '}
          <strong className="font-semibold text-foreground">
            Local Unlimited — Free Forever
          </strong>{' '}
          with local SQLite storage, custom folder locations, and live Markdown
          vault mirroring directly on your machine.
        </p>
      </div>
    </div>
  );
}

function DesktopStorageView(): React.ReactElement {
  const [runtime, setRuntime] = useState<DesktopRuntime | null>(null);
  const [storageConfig, setStorageConfig] =
    useState<DesktopStorageConfig | null>(null);
  const [sqliteInfo, setSqliteInfo] = useState<SqliteInfo | null>(null);
  const [vaultStatus, setVaultStatus] = useState<VaultStatus | null>(null);
  const [vaultPathInput, setVaultPathInput] = useState('');
  const [scannedNotes, setScannedNotes] = useState<VaultScannedNote[] | null>(
    null,
  );
  const [vaultFeed, setVaultFeed] = useState<VaultEventEntry[]>([]);
  const [mirrorSummary, setMirrorSummary] =
    useState<WorkspaceMirrorSummary | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [copiedPathKey, setCopiedPathKey] = useState<string | null>(null);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  const handleCopyPath = async (
    key: string,
    path: string,
    label: string,
  ): Promise<void> => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPathKey(key);
      toast.success(`Copied ${label}`);
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = setTimeout(() => {
        copyResetTimerRef.current = null;
        setCopiedPathKey(null);
      }, 2000);
    } catch {
      toast.error('Unable to access clipboard');
    }
  };

  const refreshAll = useCallback(async (rt: DesktopRuntime): Promise<void> => {
    const [config, info, vault] = await Promise.all([
      rt.storageConfig(),
      rt.sqliteInfo(),
      rt.vaultBridge.status(),
    ]);
    setStorageConfig(config);
    setSqliteInfo(info);
    setVaultStatus(vault);
    setVaultPathInput(vault.vaultDir ?? '');
  }, []);

  useEffect(() => {
    let active = true;
    let unlistenVault: (() => void) | null = null;

    acquireSharedDesktopRuntime()
      .then(async (rt) => {
        if (!active) return;
        setRuntime(rt);
        unlistenVault = await rt.transport.listen<VaultFileChangedEvent>(
          'vault:file-changed',
          (envelope) => {
            if (!active) return;
            const entry: VaultEventEntry = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              event: envelope.payload,
              receivedAt: new Date().toLocaleTimeString(),
            };
            setVaultFeed((prev) => [entry, ...prev].slice(0, VAULT_FEED_LIMIT));
          },
        );
        await refreshAll(rt);
      })
      .catch((error: unknown) => {
        toast.error(getErrorMessage(error, 'Failed to load storage settings'));
      });

    return () => {
      active = false;
      unlistenVault?.();
    };
  }, [refreshAll]);

  const runAction = async (
    key: string,
    fn: (rt: DesktopRuntime) => Promise<void>,
  ): Promise<void> => {
    if (!runtime) return;
    setBusyAction(key);
    try {
      await fn(runtime);
      await refreshAll(runtime);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Storage operation failed'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleChooseDataFolder = (): Promise<void> =>
    runAction('data-dir', async (rt) => {
      const selected = await rt.pickDirectory(
        'Choose LogyxCode Data Folder',
        storageConfig?.dataDir,
      );
      if (!selected) return;
      const result = await rt.setDataDir(selected, true);
      if (result.openedExisting) {
        toast.success(`Opened existing LogyxCode database at ${result.dataDir}`);
      } else {
        toast.success(
          `Migrated ${result.migratedFiles} file(s) to ${result.dataDir}`,
        );
      }
    });

  const handleResetDataFolder = (): Promise<void> =>
    runAction('data-reset', async (rt) => {
      const result = await rt.setDataDir(null, true);
      toast.success(
        result.openedExisting
          ? `Switched back to default folder (${result.dataDir})`
          : `Moved ${result.migratedFiles} file(s) back to default folder`,
      );
    });

  const handleChooseVaultFolder = (): Promise<void> =>
    runAction('vault-pick', async (rt) => {
      const selected = await rt.pickDirectory(
        'Choose Markdown Vault Folder',
        vaultPathInput || undefined,
      );
      if (!selected) return;
      setVaultPathInput(selected);
      const status = await rt.vaultBridge.configure(selected);
      toast.success(
        status.watching
          ? 'Markdown vault mirror configured and watching'
          : 'Markdown vault mirror configured',
      );
    });

  const handleSaveVaultPath = (): Promise<void> =>
    runAction('vault-save', async (rt) => {
      const trimmed = vaultPathInput.trim();
      if (!trimmed) {
        throw new Error('Enter or pick a folder path for the Markdown vault');
      }
      const status = await rt.vaultBridge.configure(trimmed);
      toast.success(
        status.watching
          ? 'Markdown vault mirror configured and watching'
          : 'Markdown vault mirror configured',
      );
    });

  const handleDisableVault = (): Promise<void> =>
    runAction('vault-disable', async (rt) => {
      await rt.vaultBridge.configure(null);
      setVaultPathInput('');
      toast.success('Markdown vault mirror disabled');
    });

  const handleScanVault = (): Promise<void> =>
    runAction('vault-scan', async (rt) => {
      const notes = await rt.vaultBridge.scanNotes();
      setScannedNotes(notes);
      toast.success(`Scanned ${notes.length} markdown note(s)`);
    });

  const handleExportVault = (): Promise<void> =>
    runAction('vault-export', async (rt) => {
      const count = await rt.vaultBridge.exportAllDocuments(rt.workspaceId);
      toast.success(`Exported ${count} document(s) to vault mirror`);
    });

  const handleToggleWorkspaceMirror = (): Promise<void> =>
    runAction('workspace-mirror', async (rt) => {
      const nextEnabled = !(storageConfig?.workspaceMirrorEnabled === true);
      const { summary } = await rt.setWorkspaceMirrorEnabled(nextEnabled);
      setMirrorSummary(summary);
      if (nextEnabled && summary) {
        toast.success(
          `Readable workspace folder enabled (${summary.notesMirrored} note(s), ${summary.assetsMirrored} asset(s))`,
        );
      } else {
        toast.success('Readable workspace folder mirror disabled');
      }
    });

  const handleResyncWorkspaceMirror = (): Promise<void> =>
    runAction('workspace-mirror-sync', async (rt) => {
      const summary = await rt.syncWorkspaceMirrorNow();
      setMirrorSummary(summary);
      toast.success(
        `Synced ${summary.notesMirrored} note(s) and ${summary.assetsMirrored} asset(s)`,
      );
    });

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <HardDrive
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-semibold text-foreground">
              Local Unlimited · Free Forever
            </p>
            <p className="text-[11px] text-muted-foreground">
              All data lives directly on your device with no quotas or trial
              limits.
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
        >
          On-Device
        </Badge>
      </div>

      <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Database
                className="h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <span>Device Data Folder</span>
            </h3>
            <p className="text-xs text-muted-foreground">
              Stores your internal SQLite database and blobs under{' '}
              <code className="font-mono text-foreground">.logyx/</code> inside
              this folder.
            </p>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {storageConfig?.isCustomDataDir ? 'Custom Path' : 'Default Path'}
          </Badge>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/25 p-3 text-xs">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[11px] text-muted-foreground">
              Active Folder
            </div>
            <div className="flex items-center gap-1 min-w-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <p
                    data-testid="storage-data-dir"
                    className="min-w-0 truncate font-mono text-foreground"
                  >
                    {storageConfig?.dataDir ?? 'Loading…'}
                  </p>
                </TooltipTrigger>
                {storageConfig?.dataDir && (
                  <TooltipContent
                    side="bottom"
                    sideOffset={6}
                    className="max-w-sm break-all font-mono text-xs"
                  >
                    {storageConfig.dataDir}
                  </TooltipContent>
                )}
              </Tooltip>
              {storageConfig?.dataDir && (
                <CopyPathButton
                  label="Copy active folder path"
                  copied={copiedPathKey === 'data-dir'}
                  onCopy={() =>
                    void handleCopyPath(
                      'data-dir',
                      storageConfig.dataDir,
                      'active folder path',
                    )
                  }
                />
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            {storageConfig?.isCustomDataDir && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!runtime || busyAction !== null}
                onClick={() => void handleResetDataFolder()}
              >
                {busyAction === 'data-reset' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Reset to Default</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!runtime || busyAction !== null}
              onClick={() => void handleChooseDataFolder()}
            >
              {busyAction === 'data-dir' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Choose Folder…</span>
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border/60 bg-background/50 p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">SQLite Health</span>
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="font-mono text-[10px]">
                {sqliteInfo?.journalMode?.toUpperCase() || '—'}
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px]">
                FK: {sqliteInfo ? (sqliteInfo.foreignKeys ? 'ON' : 'OFF') : '—'}
              </Badge>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 min-w-0">
            <span className="text-muted-foreground shrink-0">Database</span>
            <div className="flex items-center justify-end gap-1 min-w-0 flex-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="min-w-0 truncate font-mono text-right text-foreground">
                    {sqliteInfo?.dbPath ?? 'Loading…'}
                  </span>
                </TooltipTrigger>
                {sqliteInfo?.dbPath && (
                  <TooltipContent
                    side="bottom"
                    sideOffset={6}
                    className="max-w-sm break-all font-mono text-xs"
                  >
                    {sqliteInfo.dbPath}
                  </TooltipContent>
                )}
              </Tooltip>
              {sqliteInfo?.dbPath && (
                <CopyPathButton
                  label="Copy database path"
                  copied={copiedPathKey === 'db-path'}
                  onCopy={() =>
                    void handleCopyPath(
                      'db-path',
                      sqliteInfo.dbPath,
                      'database path',
                    )
                  }
                />
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0 flex-1">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FolderSync
                className="h-4 w-4 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>Readable Workspace Folder (Obsidian-Style Mirror)</span>
            </h3>
            <p className="text-xs text-muted-foreground">
              Automatically mirror{' '}
              <code className="font-mono text-foreground">
                &lt;Project&gt;/&lt;Folder&gt;/&lt;Note&gt;.md
              </code>{' '}
              and <code className="font-mono text-foreground">assets/</code>{' '}
              with two-way editing from Finder, VS Code, or Obsidian.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Badge
              variant="outline"
              className={
                storageConfig?.workspaceMirrorEnabled
                  ? 'border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400'
                  : 'font-mono text-[10px] text-muted-foreground'
              }
            >
              {storageConfig?.workspaceMirrorEnabled
                ? 'Mirroring & Watching'
                : 'Off'}
            </Badge>
            <Switch
              checked={storageConfig?.workspaceMirrorEnabled === true}
              aria-label="Toggle readable workspace folder mirror"
              disabled={!runtime || busyAction !== null}
              onCheckedChange={() => void handleToggleWorkspaceMirror()}
            />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            Mirrored <code className="font-mono">.md</code> notes and{' '}
            <code className="font-mono">assets/</code> files are stored as{' '}
            <strong>plaintext</strong> on disk so external editors can read
            them. Internal structured records remain inside{' '}
            <code className="font-mono">.logyx/logyxcode.sqlite</code>.
          </span>
        </div>

        {storageConfig?.workspaceMirrorEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/25 px-3 py-2.5 text-xs">
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="font-medium text-foreground">
                Active Mirror Folder
              </div>
              <div className="flex items-center gap-1 min-w-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <p className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
                      {storageConfig.dataDir}
                    </p>
                  </TooltipTrigger>
                  <TooltipContent
                    side="bottom"
                    sideOffset={6}
                    className="max-w-sm break-all font-mono text-xs"
                  >
                    {storageConfig.dataDir}
                  </TooltipContent>
                </Tooltip>
                <CopyPathButton
                  label="Copy mirror folder path"
                  copied={copiedPathKey === 'mirror-dir'}
                  onCopy={() =>
                    void handleCopyPath(
                      'mirror-dir',
                      storageConfig.dataDir,
                      'mirror folder path',
                    )
                  }
                />
              </div>
              {mirrorSummary && (
                <p
                  data-testid="workspace-mirror-summary"
                  className="text-[11px] text-muted-foreground tabular-nums"
                >
                  {mirrorSummary.notesMirrored} note
                  {mirrorSummary.notesMirrored === 1 ? '' : 's'} ·{' '}
                  {mirrorSummary.assetsMirrored} asset
                  {mirrorSummary.assetsMirrored === 1 ? '' : 's'}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!runtime || busyAction !== null}
              onClick={() => void handleResyncWorkspaceMirror()}
            >
              {busyAction === 'workspace-mirror-sync' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Re-sync Folder Now</span>
            </Button>
          </div>
        )}

        <Collapsible
          open={advancedOpen}
          onOpenChange={setAdvancedOpen}
          className="rounded-lg border border-border/60 bg-background/40 p-3"
        >
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-1.5 rounded-sm text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <ChevronRight
                className={cn(
                  'h-3.5 w-3.5 shrink-0 transition-transform duration-150',
                  advancedOpen && 'rotate-90',
                )}
                aria-hidden="true"
              />
              <span>Advanced: Custom Vault Folder &amp; Live Event Log</span>
            </button>
          </CollapsibleTrigger>

          <CollapsibleContent className="pt-4 space-y-4">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="settings-vault-path" className="text-xs">
                  Vault Folder Path
                </Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    id="settings-vault-path"
                    value={vaultPathInput}
                    onChange={(e) => setVaultPathInput(e.target.value)}
                    placeholder="/path/to/markdown-vault"
                    className="font-mono text-xs h-9 flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 shrink-0"
                    disabled={!runtime || busyAction !== null}
                    onClick={() => void handleChooseVaultFolder()}
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Choose Vault Folder…</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!runtime || busyAction !== null}
                    onClick={() => void handleExportVault()}
                  >
                    Export All Notes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!runtime || busyAction !== null}
                    onClick={() => void handleScanVault()}
                  >
                    Scan Notes
                  </Button>
                  {scannedNotes && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Last scan: {scannedNotes.length} note
                      {scannedNotes.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {vaultStatus?.vaultDir && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      disabled={!runtime || busyAction !== null}
                      onClick={() => void handleDisableVault()}
                    >
                      Disable
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="solid"
                    size="sm"
                    disabled={
                      !runtime ||
                      busyAction !== null ||
                      !vaultPathInput.trim() ||
                      vaultPathInput.trim() === (vaultStatus?.vaultDir ?? '')
                    }
                    onClick={() => void handleSaveVaultPath()}
                  >
                    Save
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Live Vault Events
              </div>
              <div className="max-h-36 overflow-y-auto rounded-lg border border-border/80 bg-muted/25 p-2.5 text-xs font-mono space-y-1">
                {vaultFeed.length === 0 ? (
                  <p className="font-sans text-muted-foreground">
                    No vault file changes recorded yet.
                  </p>
                ) : (
                  vaultFeed.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        [{item.event.kind}] {item.event.relativePath}
                      </span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {item.receivedAt}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </section>

      <DesktopUpdaterCard />
    </div>
  );
}

export function StorageTab({ isDesktop }: StorageTabProps): React.ReactElement {
  return isDesktop ? <DesktopStorageView /> : <WebStorageView />;
}
