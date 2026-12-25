'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  Database,
  FolderSync,
  HardDrive,
  KeyRound,
  Loader2,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  CLOUD_GRAPHQL_ENDPOINT,
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  LOCAL_GRAPHQL_ENDPOINT,
  acquireSharedDesktopRuntime,
  type DesktopRuntime,
  type DesktopSyncState,
  type SqliteInfo,
  type VaultFileChangedEvent,
  type VaultScannedNote,
  type VaultStatus,
} from '@/lib/desktop-runtime';

const VAULT_FEED_LIMIT = 20;

interface VaultEventEntry {
  readonly id: string;
  readonly event: VaultFileChangedEvent;
  readonly receivedAt: string;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function statusBadgeVariant(
  state: DesktopSyncState | null,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (!state) return 'outline';
  if (state.status === 'error') return 'destructive';
  if (state.status === 'syncing') return 'default';
  if (state.status === 'offline') return 'secondary';
  return 'outline';
}

function statusDotClass(state: DesktopSyncState | null): string {
  if (!state || state.status === 'offline') return 'bg-muted-foreground';
  if (state.status === 'error') return 'bg-destructive';
  if (state.status === 'syncing') return 'bg-amber-500 animate-pulse';
  return 'bg-emerald-500';
}

function statusLabel(state: DesktopSyncState | null): string {
  if (!state) return 'Local';
  switch (state.status) {
    case 'syncing':
      return 'Syncing';
    case 'error':
      return 'Sync Error';
    case 'offline':
      return 'Offline';
    default:
      return state.running ? 'Sync Ready' : 'Local';
  }
}

export function DesktopSyncDialog() {
  const [open, setOpen] = useState(false);
  const [runtime, setRuntime] = useState<DesktopRuntime | null>(null);
  const [sqliteInfo, setSqliteInfo] = useState<SqliteInfo | null>(null);
  const [pendingOutbox, setPendingOutbox] = useState<number>(0);
  const [syncState, setSyncState] = useState<DesktopSyncState | null>(null);
  const [endpointInput, setEndpointInput] = useState<string>(
    LOCAL_GRAPHQL_ENDPOINT,
  );
  const [hasSavedToken, setHasSavedToken] = useState<boolean>(false);
  const [tokenInput, setTokenInput] = useState<string>('');
  const [cloudWorkspaceId, setCloudWorkspaceId] = useState<string>('');
  const [vaultPathInput, setVaultPathInput] = useState<string>('');
  const [vaultStatus, setVaultStatus] = useState<VaultStatus | null>(null);
  const [scannedNotes, setScannedNotes] = useState<VaultScannedNote[] | null>(
    null,
  );
  const [vaultFeed, setVaultFeed] = useState<VaultEventEntry[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const refreshTelemetry = useCallback(async (rt: DesktopRuntime) => {
    const [info, pending, vault, savedToken] = await Promise.all([
      rt.sqliteInfo(),
      rt.persistence.outbox.countPending(rt.workspaceId),
      rt.vaultBridge.status(),
      rt.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
    ]);
    setSqliteInfo(info);
    setPendingOutbox(pending);
    setVaultStatus(vault);
    setVaultPathInput((prev) => prev || vault.vaultDir || '');
    setHasSavedToken(Boolean(savedToken && savedToken.trim().length > 0));
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribeSync: (() => void) | null = null;
    let unlistenVault: (() => void) | null = null;

    acquireSharedDesktopRuntime()
      .then(async (rt) => {
        if (!active) return;
        setRuntime(rt);
        setEndpointInput(rt.syncTransport.endpoint);
        unsubscribeSync = rt.syncController.subscribe((next) => {
          if (active) setSyncState(next);
        });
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
        await refreshTelemetry(rt);
      })
      .catch((error: unknown) => {
        console.error('Failed to initialize desktop telemetry', error);
      });

    return () => {
      active = false;
      unsubscribeSync?.();
      unlistenVault?.();
    };
  }, [refreshTelemetry]);

  useEffect(() => {
    if (!open || !runtime) return;
    void refreshTelemetry(runtime).catch((error: unknown) => {
      toast.error(getErrorMessage(error, 'Failed to refresh local status'));
    });
  }, [open, runtime, refreshTelemetry]);

  const runAction = async (
    actionKey: string,
    fn: (rt: DesktopRuntime) => Promise<void>,
  ) => {
    if (!runtime) return;
    setBusyAction(actionKey);
    try {
      await fn(runtime);
      await refreshTelemetry(runtime);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Desktop action failed'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveEndpoint = () =>
    runAction('endpoint', async (rt) => {
      const trimmed = endpointInput.trim();
      if (!trimmed) {
        throw new Error('Sync endpoint URL cannot be empty');
      }
      rt.updateSyncEndpoint(trimmed);
      toast.success('Sync endpoint updated');
    });

  const handleSaveToken = () =>
    runAction('token-save', async (rt) => {
      const trimmed = tokenInput.trim();
      if (!trimmed) {
        throw new Error('Enter a Better Auth bearer token to save');
      }
      await rt.keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, trimmed);
      setTokenInput('');
      toast.success('Bearer token saved to OS Keychain');
    });

  const handleClearToken = () =>
    runAction('token-clear', async (rt) => {
      await rt.keychain.delete(DEFAULT_SYNC_TOKEN_ACCOUNT);
      setTokenInput('');
      toast.success('Bearer token removed from OS Keychain');
    });

  const handleSyncNow = () =>
    runAction('sync', async (rt) => {
      const result = await rt.syncController.syncNow();
      toast.success(
        `Sync complete (pushed ${result.pushedCount}, pulled ${result.pulledCount})`,
      );
    });

  const handleTogglePolling = () => {
    if (!runtime || !syncState) return;
    if (syncState.running) {
      runtime.syncController.stop();
      toast.success('Background sync polling paused');
    } else {
      runtime.syncController.start();
      toast.success('Background sync polling enabled');
    }
  };

  const handleClaimWorkspace = () =>
    runAction('claim', async (rt) => {
      const targetId = cloudWorkspaceId.trim();
      if (!targetId) {
        throw new Error('Enter a cloud workspace ID to claim');
      }
      const result = await rt.syncController.claimWorkspace({
        cloudWorkspaceId: targetId,
      });
      toast.success(
        `Claimed workspace into ${result.cloudWorkspaceId} (cursor ${result.cursorSeq})`,
      );
    });

  const handleConfigureVault = () =>
    runAction('vault-config', async (rt) => {
      const trimmed = vaultPathInput.trim();
      if (!trimmed) {
        throw new Error('Enter a folder path for the Markdown vault mirror');
      }
      const status = await rt.vaultBridge.configure(trimmed);
      toast.success(
        status.watching
          ? 'Markdown vault mirror configured and watching'
          : 'Markdown vault mirror configured',
      );
    });

  const handleDisableVault = () =>
    runAction('vault-disable', async (rt) => {
      await rt.vaultBridge.configure(null);
      setVaultPathInput('');
      toast.success('Markdown vault mirror disabled');
    });

  const handleScanVault = () =>
    runAction('vault-scan', async (rt) => {
      const notes = await rt.vaultBridge.scanNotes();
      setScannedNotes(notes);
      toast.success(`Scanned ${notes.length} markdown note(s)`);
    });

  const handleExportVault = () =>
    runAction('vault-export', async (rt) => {
      const count = await rt.vaultBridge.exportAllDocuments(rt.workspaceId);
      toast.success(`Exported ${count} document(s) to vault mirror`);
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          data-testid="desktop-sync-trigger"
          className="h-8 gap-1.5 px-2.5 text-xs font-medium"
          aria-label="Open local storage and sync controls"
        >
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${statusDotClass(syncState)}`}
          />
          <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="hidden md:inline">{statusLabel(syncState)}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HardDrive className="h-4 w-4" />
            <span>Desktop Local Storage &amp; Sync</span>
            <Badge variant={statusBadgeVariant(syncState)}>
              {statusLabel(syncState)}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            Local-first SQLite status, cloud sync configuration, OS Keychain
            token storage, and Markdown vault mirroring.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5 pr-2">
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Database className="h-4 w-4 text-muted-foreground" />
              <span>SQLite Database</span>
            </div>
            <div className="rounded-md border bg-muted/30 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Database path</span>
                <span className="font-mono text-right break-all">
                  {sqliteInfo?.dbPath ?? 'Loading...'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Journal &amp; FK</span>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {sqliteInfo?.journalMode ?? '—'}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    FK: {sqliteInfo ? (sqliteInfo.foreignKeys ? 'ON' : 'OFF') : '—'}
                  </Badge>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Pending outbox</span>
                <Badge variant={pendingOutbox > 0 ? 'secondary' : 'outline'}>
                  {pendingOutbox} mutation{pendingOutbox === 1 ? '' : 's'}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Last synced</span>
                <span className="font-mono">
                  {syncState?.lastSyncedAt
                    ? syncState.lastSyncedAt.toLocaleString()
                    : 'Never'}
                </span>
              </div>
              {syncState?.lastError && (
                <p className="rounded border border-destructive/30 bg-destructive/10 px-2 py-1 text-destructive">
                  {syncState.lastError}
                </p>
              )}
            </div>
          </section>

          <Separator />

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Cloud className="h-4 w-4 text-muted-foreground" />
                <span>Cloud Sync</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTogglePolling}
                  disabled={!runtime || !syncState}
                >
                  {syncState?.running ? 'Pause Polling' : 'Enable Polling'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSyncNow}
                  disabled={!runtime || busyAction !== null}
                >
                  {busyAction === 'sync' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>Sync Now</span>
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="desktop-sync-endpoint">GraphQL endpoint</Label>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  variant={
                    endpointInput === LOCAL_GRAPHQL_ENDPOINT
                      ? 'secondary'
                      : 'outline'
                  }
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setEndpointInput(LOCAL_GRAPHQL_ENDPOINT)}
                >
                  Local API
                </Button>
                <Button
                  type="button"
                  variant={
                    endpointInput === CLOUD_GRAPHQL_ENDPOINT
                      ? 'secondary'
                      : 'outline'
                  }
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setEndpointInput(CLOUD_GRAPHQL_ENDPOINT)}
                >
                  LogyxCode Cloud
                </Button>
              </div>
              <div className="flex gap-2">
                <Input
                  id="desktop-sync-endpoint"
                  value={endpointInput}
                  onChange={(e) => setEndpointInput(e.target.value)}
                  placeholder="https://api.logyxcode.dev/graphql"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSaveEndpoint}
                  disabled={!runtime || busyAction !== null}
                >
                  Save
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="desktop-sync-token"
                  className="flex items-center gap-1.5"
                >
                  <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Better Auth Bearer Token (OS Keychain)</span>
                </Label>
                <Badge variant={hasSavedToken ? 'default' : 'outline'}>
                  {hasSavedToken ? 'Stored in Keychain' : 'Not set'}
                </Badge>
              </div>
              <div className="flex gap-2">
                <Input
                  id="desktop-sync-token"
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste Better Auth bearer token"
                  autoComplete="off"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSaveToken}
                  disabled={!runtime || busyAction !== null}
                >
                  Save Token
                </Button>
                {hasSavedToken && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleClearToken}
                    disabled={!runtime || busyAction !== null}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="desktop-claim-workspace">
                Claim Local Workspace
              </Label>
              <div className="flex gap-2">
                <Input
                  id="desktop-claim-workspace"
                  value={cloudWorkspaceId}
                  onChange={(e) => setCloudWorkspaceId(e.target.value)}
                  placeholder="Cloud workspace ID"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClaimWorkspace}
                  disabled={!runtime || busyAction !== null}
                >
                  {busyAction === 'claim' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5" />
                  )}
                  <span>Claim</span>
                </Button>
              </div>
            </div>
          </section>

          <Separator />

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <FolderSync className="h-4 w-4 text-muted-foreground" />
                <span>Markdown Vault Mirror</span>
              </div>
              <Badge variant={vaultStatus?.watching ? 'default' : 'outline'}>
                {vaultStatus?.watching ? 'Watching' : 'Inactive'}
              </Badge>
            </div>

            <div className="space-y-2">
              <Label htmlFor="desktop-vault-path">Vault folder path</Label>
              <div className="flex gap-2">
                <Input
                  id="desktop-vault-path"
                  value={vaultPathInput}
                  onChange={(e) => setVaultPathInput(e.target.value)}
                  placeholder="/path/to/your/markdown-vault"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleConfigureVault}
                  disabled={!runtime || busyAction !== null}
                >
                  Configure
                </Button>
                {vaultStatus?.vaultDir && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleDisableVault}
                    disabled={!runtime || busyAction !== null}
                  >
                    Disable
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleScanVault}
                  disabled={!runtime || busyAction !== null}
                >
                  Scan Notes
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportVault}
                  disabled={!runtime || busyAction !== null}
                >
                  Export All Notes
                </Button>
                {scannedNotes && (
                  <span className="text-xs text-muted-foreground">
                    Last scan: {scannedNotes.length} note
                    {scannedNotes.length === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                Live vault events
              </div>
              <div className="max-h-36 overflow-y-auto rounded-md border bg-muted/20 p-2 text-xs font-mono space-y-1">
                {vaultFeed.length === 0 ? (
                  <p className="text-muted-foreground font-sans">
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
                      <span className="shrink-0 text-muted-foreground">
                        {item.receivedAt}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
