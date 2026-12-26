'use client';

import { useCallback, useEffect, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Cloud,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  Server,
  Unplug,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  DesktopSyncConfig,
  RemoteWorkspaceSummary,
} from '@logyx/desktop-runtime';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  acquireSharedDesktopRuntime,
  type DesktopRuntime,
  type DesktopSyncState,
} from '@/lib/desktop-runtime';
import { cn } from '@/lib/utils';
import { refreshLocalSession } from '@/lib/auth-client';
import { useWorkspace } from '@/components/workspace-context';
import { notifySyncConfigChanged } from '@/hooks/use-workspace-mode';
import {
  CLOUD_SERVER_ORIGIN,
  LOCAL_SERVER_ORIGIN,
  getErrorMessage,
  getSyncBadgeVariant,
  getSyncPillLabel,
  stripGraphqlSuffix,
} from './shared';

type ServerPreset = 'local' | 'cloud' | 'custom';
type ConnectMode = 'api-key' | 'password';

function detectServerPreset(serverUrl: string): ServerPreset {
  const origin = stripGraphqlSuffix(serverUrl);
  if (origin === LOCAL_SERVER_ORIGIN) return 'local';
  if (origin === CLOUD_SERVER_ORIGIN) return 'cloud';
  return 'custom';
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { readonly name?: unknown; readonly message?: unknown };
  if (err.name === 'AbortError') {
    return true;
  }
  return (
    typeof err.message === 'string' &&
    err.message.toLowerCase().includes('abort')
  );
}

async function refreshApolloCache(
  apolloClient: ReturnType<typeof useApolloClient>,
): Promise<void> {
  try {
    await apolloClient.resetStore();
  } catch (error) {
    if (!isAbortError(error)) {
      throw error;
    }
  }
}

interface ServerSelectorProps {
  readonly preset: ServerPreset;
  readonly customUrl: string;
  readonly onSelectPreset: (preset: ServerPreset) => void;
  readonly onCustomUrlChange: (url: string) => void;
}

function ServerSelector({
  preset,
  customUrl,
  onSelectPreset,
  onCustomUrlChange,
}: ServerSelectorProps): React.ReactElement {
  return (
    <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-3">
      <div className="space-y-0.5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Server className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span>1. Server</span>
        </h3>
        <p className="text-xs text-muted-foreground">
          Sync with LogyxCode Cloud, your own self-hosted server, or a local
          network (LAN) host.
        </p>
      </div>

      <div className="inline-flex flex-wrap rounded-lg border border-border/60 bg-muted/40 p-1 gap-1">
        {(
          [
            { id: 'local', label: 'Local API' },
            { id: 'cloud', label: 'LogyxCode Cloud' },
            { id: 'custom', label: 'Self-Hosted / LAN' },
          ] as const
        ).map((item) => {
          const isActive = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPreset(item.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs transition-colors cursor-pointer',
                isActive
                  ? 'bg-background text-foreground shadow-xs font-medium'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {preset === 'custom' ? (
        <div className="space-y-1.5">
          <Label htmlFor="sync-custom-url" className="text-xs">
            Server Origin URL
          </Label>
          <Input
            id="sync-custom-url"
            value={customUrl}
            onChange={(e) => onCustomUrlChange(e.target.value)}
            placeholder="http://192.168.1.42:8000 or https://notes.example.com"
            className="font-mono text-xs h-9"
          />
          <p className="text-[11px] text-muted-foreground">
            Connect to your own VPS/Docker server or a teammate&apos;s host on
            your local network (LAN).
          </p>
        </div>
      ) : (
        <p className="font-mono text-[11px] text-muted-foreground">
          Target:{' '}
          {preset === 'local' ? LOCAL_SERVER_ORIGIN : CLOUD_SERVER_ORIGIN}
        </p>
      )}
    </section>
  );
}

interface SyncStatusCardProps {
  readonly syncState: DesktopSyncState | null;
  readonly syncConfig: DesktopSyncConfig | null;
  readonly pendingOutbox: number;
  readonly failedOutbox: number;
  readonly busyAction: string | null;
  readonly onToggleAutoSync: () => void;
  readonly onSyncNow: () => void;
  readonly onRetryFailed: () => void;
  readonly onDisconnect: () => void;
}

function SyncStatusCard({
  syncState,
  syncConfig,
  pendingOutbox,
  failedOutbox,
  busyAction,
  onToggleAutoSync,
  onSyncNow,
  onRetryFailed,
  onDisconnect,
}: SyncStatusCardProps): React.ReactElement {
  const isLinked = Boolean(syncConfig?.cloudWorkspaceId);
  const autoSync = syncConfig?.autoSyncEnabled === true;

  return (
    <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">
            Sync Controls
          </h3>
          <Badge variant={getSyncBadgeVariant(syncState)}>
            {syncState?.status === 'syncing' && syncState.syncProgress
              ? `Syncing (${syncState.syncProgress.pushedCount} pushed)...`
              : getSyncPillLabel(syncState, isLinked)}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                disabled={busyAction !== null}
              >
                <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Disconnect</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Disconnect from Server &amp; Sync?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {pendingOutbox > 0 || failedOutbox > 0 ? (
                    <>
                      You currently have{' '}
                      <strong className="font-medium text-foreground tabular-nums">
                        {pendingOutbox} pending
                      </strong>{' '}
                      and{' '}
                      <strong className="font-medium text-foreground tabular-nums">
                        {failedOutbox} failed
                      </strong>{' '}
                      outbox mutation{pendingOutbox + failedOutbox === 1 ? '' : 's'}.
                      Disconnecting clears the saved credential and pauses sync;
                      your local data stays intact, but unsynced changes will
                      not be pushed until you reconnect.
                    </>
                  ) : (
                    <>
                      There are currently{' '}
                      <span className="tabular-nums">0 pending</span> and{' '}
                      <span className="tabular-nums">0 failed</span> outbox
                      mutations. Disconnecting clears your saved sync credential
                      while keeping all local workspace data on this device.
                    </>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={onDisconnect}>
                  Disconnect
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button
            type="button"
            variant="solid"
            size="sm"
            disabled={busyAction !== null || !isLinked}
            onClick={onSyncNow}
          >
            {busyAction === 'sync' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Sync Now</span>
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border/60 bg-muted/25 divide-y divide-border/60 text-xs">
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <span className="text-muted-foreground">Linked Workspace</span>
          <span className="font-mono text-foreground truncate">
            {syncConfig?.cloudWorkspaceId || 'Not linked'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <span className="text-muted-foreground">Pending Outbox</span>
          <div className="flex items-center gap-2">
            <Badge variant="outline">
              {pendingOutbox} mutation{pendingOutbox === 1 ? '' : 's'}
            </Badge>
            {failedOutbox > 0 && (
              <>
                <Badge variant="destructive">
                  {failedOutbox} failed
                </Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  disabled={busyAction !== null || !isLinked}
                  onClick={onRetryFailed}
                >
                  {busyAction === 'retry-failed' && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  <span>Retry Failed</span>
                </Button>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <span className="text-muted-foreground">Last Synced</span>
          <span className="font-mono text-foreground">
            {syncState?.lastSyncedAt
              ? syncState.lastSyncedAt.toLocaleString()
              : 'Never'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <div>
            <div className="font-medium text-foreground">Auto-Sync</div>
            <div className="text-[11px] text-muted-foreground">
              Push and pull changes automatically in the background.
            </div>
          </div>
          <Switch
            checked={autoSync}
            aria-label="Toggle auto-sync"
            disabled={busyAction !== null || !isLinked}
            onCheckedChange={onToggleAutoSync}
          />
        </div>
      </div>

      {syncState?.lastError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p className="break-words">{syncState.lastError}</p>
        </div>
      )}
    </section>
  );
}

interface ApiKeyConnectFormProps {
  readonly apiKey: string;
  readonly disabled: boolean;
  readonly loading: boolean;
  readonly onChange: (value: string) => void;
  readonly onSubmit: (event: React.FormEvent) => void;
}

function ApiKeyConnectForm({
  apiKey,
  disabled,
  loading,
  onChange,
  onSubmit,
}: ApiKeyConnectFormProps): React.ReactElement {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="sync-api-key" className="text-xs">
          API Key
        </Label>
        <Input
          id="sync-api-key"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => onChange(e.target.value)}
          placeholder="lyx_live_..."
          className="h-9 font-mono text-xs"
          required
        />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Use this if you sign in with GitHub or Google. Create a Read &amp;
          Write key in Settings → API Keys on logyxcode.dev or your server.
        </p>
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="solid" size="sm" disabled={disabled}>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Connect &amp; Load Workspaces</span>
        </Button>
      </div>
    </form>
  );
}

interface EmailPasswordSignInFormProps {
  readonly email: string;
  readonly password: string;
  readonly disabled: boolean;
  readonly loading: boolean;
  readonly onEmailChange: (value: string) => void;
  readonly onPasswordChange: (value: string) => void;
  readonly onSubmit: (event: React.FormEvent) => void;
}

function EmailPasswordSignInForm({
  email,
  password,
  disabled,
  loading,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: EmailPasswordSignInFormProps): React.ReactElement {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="sync-email" className="text-xs">
            Email
          </Label>
          <Input
            id="sync-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="you@company.com"
            className="h-9 text-sm"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sync-password" className="text-xs">
            Password
          </Label>
          <Input
            id="sync-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="••••••••"
            className="h-9 text-sm"
            required
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="solid" size="sm" disabled={disabled}>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Sign In &amp; Load Workspaces</span>
        </Button>
      </div>
    </form>
  );
}

export function CloudSyncTab(): React.ReactElement {
  const apolloClient = useApolloClient();
  const router = useRouter();
  const { refreshOrganizations } = useWorkspace();
  const [runtime, setRuntime] = useState<DesktopRuntime | null>(null);
  const [syncConfig, setSyncConfig] = useState<DesktopSyncConfig | null>(null);
  const [syncState, setSyncState] = useState<DesktopSyncState | null>(null);
  const [pendingOutbox, setPendingOutbox] = useState(0);
  const [failedOutbox, setFailedOutbox] = useState(0);
  const [hasSavedToken, setHasSavedToken] = useState(false);

  const [preset, setPreset] = useState<ServerPreset>('local');
  const [customUrl, setCustomUrl] = useState('');
  const [connectMode, setConnectMode] = useState<ConnectMode>('api-key');
  const [apiKey, setApiKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workspaces, setWorkspaces] = useState<RemoteWorkspaceSummary[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [autoSyncOnLink, setAutoSyncOnLink] = useState(true);

  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [manualWorkspaceId, setManualWorkspaceId] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const refreshState = useCallback(async (rt: DesktopRuntime): Promise<void> => {
    const [config, pending, failed, token] = await Promise.all([
      rt.getSyncConfig(),
      rt.persistence.outbox.countPending(rt.workspaceId),
      rt.persistence.outbox.countFailed?.(rt.workspaceId) ?? Promise.resolve(0),
      rt.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
    ]);
    setSyncConfig(config);
    setPendingOutbox(pending);
    setFailedOutbox(failed);
    setHasSavedToken(Boolean(token && token.trim().length > 0));
    setAutoSyncOnLink(config.autoSyncEnabled || !config.cloudWorkspaceId);
    const detected = detectServerPreset(config.serverUrl);
    setPreset(detected);
    if (detected === 'custom') {
      setCustomUrl(stripGraphqlSuffix(config.serverUrl));
    }
    if (config.cloudWorkspaceId) {
      setSelectedWorkspaceId(config.cloudWorkspaceId);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    acquireSharedDesktopRuntime()
      .then(async (rt) => {
        if (!active) return;
        setRuntime(rt);
        unsubscribe = rt.syncController.subscribe((next) => {
          if (active) setSyncState(next);
        });
        await refreshState(rt);
      })
      .catch((error: unknown) => {
        toast.error(getErrorMessage(error, 'Failed to initialize Cloud Sync'));
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [refreshState]);

  useEffect(() => {
    if (!runtime || !syncState) {
      return;
    }
    let active = true;
    Promise.all([
      runtime.persistence.outbox.countPending(runtime.workspaceId),
      runtime.persistence.outbox.countFailed?.(runtime.workspaceId) ??
        Promise.resolve(0),
    ])
      .then(([pending, failed]) => {
        if (!active) return;
        setPendingOutbox(pending);
        setFailedOutbox(failed);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [runtime, syncState]);

  const resolvedServerUrl =
    preset === 'local'
      ? LOCAL_SERVER_ORIGIN
      : preset === 'cloud'
        ? CLOUD_SERVER_ORIGIN
        : customUrl.trim();

  const runAction = async (
    key: string,
    fn: (rt: DesktopRuntime) => Promise<void>,
  ): Promise<void> => {
    if (!runtime) return;
    setBusyAction(key);
    try {
      await fn(runtime);
      await refreshState(runtime);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Cloud sync action failed'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectWithApiKey = async (
    event: React.FormEvent,
  ): Promise<void> => {
    event.preventDefault();
    await runAction('api-key-connect', async (rt) => {
      if (!resolvedServerUrl) {
        throw new Error('Enter a valid server URL first.');
      }
      const result = await rt.connectWithApiKeyAndLoadWorkspaces({
        serverUrl: resolvedServerUrl,
        apiKey,
      });
      setApiKey('');
      setWorkspaces(result.workspaces);
      setSelectedWorkspaceId(result.workspaces[0]?.id ?? '');
      toast.success(
        `Connected as ${result.user.email} (${result.workspaces.length} workspace(s))`,
      );
    });
  };

  const handleLoadWorkspaces = (): Promise<void> =>
    runAction('load-workspaces', async (rt) => {
      const items = await rt.loadCloudWorkspaces();
      setWorkspaces(items);
      if (items.length > 0 && !selectedWorkspaceId) {
        setSelectedWorkspaceId(items[0]!.id);
      }
      toast.success(`Loaded ${items.length} workspace(s)`);
    });

  const handleSignIn = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    await runAction('sign-in', async (rt) => {
      if (!resolvedServerUrl) {
        throw new Error('Enter a valid server URL first.');
      }
      const result = await rt.signInAndLoadCloudWorkspaces({
        serverUrl: resolvedServerUrl,
        email,
        password,
      });
      setPassword('');
      setWorkspaces(result.workspaces);
      setSelectedWorkspaceId(result.workspaces[0]?.id ?? '');
      toast.success(
        `Signed in as ${result.user.email} (${result.workspaces.length} workspace(s))`,
      );
    });
  };

  const handleLinkWorkspace = (): Promise<void> =>
    runAction('link', async (rt) => {
      const targetId = selectedWorkspaceId.trim() || manualWorkspaceId.trim();
      if (!targetId) {
        throw new Error('Select a workspace to link and sync.');
      }
      const matchedWorkspace = workspaces.find((ws) => ws.id === targetId);
      const result = await rt.linkCloudWorkspace(targetId, {
        autoSync: autoSyncOnLink,
        workspace: matchedWorkspace,
      });
      notifySyncConfigChanged();
      await refreshLocalSession();
      await refreshOrganizations();
      await refreshApolloCache(apolloClient);
      router.replace('/workspace');
      toast.success(
        `Linked workspace (imported ${result.importedCount}, pushed ${result.sync.pushedCount}, pulled ${result.sync.pulledCount})`,
      );
    });

  const handleToggleAutoSync = (): Promise<void> =>
    runAction('toggle-auto', async (rt) => {
      const next = !(syncConfig?.autoSyncEnabled === true);
      await rt.saveSyncConfig({ autoSyncEnabled: next });
      toast.success(next ? 'Auto-sync enabled' : 'Auto-sync paused');
    });

  const handleSyncNow = (): Promise<void> =>
    runAction('sync', async (rt) => {
      const result = await rt.syncController.syncNow();
      let backfilledCount = 0;
      let rewrittenDocs = 0;
      const activeCloudWsId = syncConfig?.cloudWorkspaceId;
      const alreadyBackfilled =
        Boolean(activeCloudWsId) &&
        Boolean(
          syncConfig?.uploadsBackfilledForWorkspaceId?.startsWith(
            `${activeCloudWsId}:`,
          ),
        );
      if (activeCloudWsId && !alreadyBackfilled) {
        const backfill =
          await rt.syncController.backfillRemoteUploads(activeCloudWsId);
        backfilledCount = backfill.importedCount;
        rewrittenDocs = backfill.rewrittenDocs;
      }
      if (result.appliedCount > 0 || backfilledCount > 0 || rewrittenDocs > 0) {
        await refreshApolloCache(apolloClient);
      }
      const suffix =
        backfilledCount > 0 ? `, synced ${backfilledCount} file(s)` : '';
      toast.success(
        `Sync complete (pushed ${result.pushedCount}, pulled ${result.pulledCount}${suffix})`,
      );
    });

  const handleRetryFailed = (): Promise<void> =>
    runAction('retry-failed', async (rt) => {
      const requeued =
        (await rt.persistence.outbox.requeueFailed?.(rt.workspaceId)) ?? 0;
      if (requeued === 0) {
        toast.info('No failed mutations left to retry.');
        return;
      }
      const result = await rt.syncController.syncNow();
      if (result.appliedCount > 0) {
        await refreshApolloCache(apolloClient);
      }
      if (result.failedCount > 0) {
        toast.error(
          result.errorMessage ??
            `Retried ${requeued} mutation(s), ${result.failedCount} still pending.`,
        );
        return;
      }
      toast.success(
        `Requeued ${requeued} mutation(s) (pushed ${result.pushedCount}, pulled ${result.pulledCount})`,
      );
    });

  const handleDisconnect = (): Promise<void> =>
    runAction('disconnect', async (rt) => {
      await rt.disconnectCloudSync();
      notifySyncConfigChanged();
      await refreshLocalSession();
      await refreshOrganizations();
      await refreshApolloCache(apolloClient);
      setWorkspaces([]);
      setSelectedWorkspaceId('');
      toast.success('Disconnected from Server & Sync');
    });

  const handleSaveManualToken = (): Promise<void> =>
    runAction('manual-token', async (rt) => {
      if (!resolvedServerUrl) {
        throw new Error('Enter a valid server URL first.');
      }
      const trimmed = manualToken.trim();
      if (!trimmed) {
        throw new Error('Enter a bearer token to save.');
      }
      const result = await rt.connectWithBearerTokenAndLoadWorkspaces({
        serverUrl: resolvedServerUrl,
        token: trimmed,
      });
      setManualToken('');
      setWorkspaces(result.workspaces);
      setSelectedWorkspaceId(result.workspaces[0]?.id ?? '');
      notifySyncConfigChanged();
      toast.success(
        `Connected as ${result.user.email} (${result.workspaces.length} workspace(s))`,
      );
    });

  const isSignedIn = hasSavedToken;
  const isLinked = Boolean(syncConfig?.cloudWorkspaceId);

  return (
    <div className="space-y-5 max-w-2xl">
      <ServerSelector
        preset={preset}
        customUrl={customUrl}
        onSelectPreset={setPreset}
        onCustomUrlChange={setCustomUrl}
      />

      {!isSignedIn ? (
        <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-foreground">
              2. Connect Account
            </h3>
            <p className="text-xs text-muted-foreground">
              Your credential is stored securely in your local keystore.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-lg border border-border/60 bg-muted/40 p-1 gap-1">
            {(
              [
                { id: 'api-key', label: 'API Key (GitHub / Google)' },
                { id: 'password', label: 'Email & Password' },
              ] as const
            ).map((item) => {
              const isActive = connectMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setConnectMode(item.id)}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs transition-colors cursor-pointer',
                    isActive
                      ? 'bg-background text-foreground shadow-xs font-medium'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {connectMode === 'api-key' ? (
            <ApiKeyConnectForm
              apiKey={apiKey}
              disabled={!runtime || busyAction !== null}
              loading={busyAction === 'api-key-connect'}
              onChange={setApiKey}
              onSubmit={(e) => void handleConnectWithApiKey(e)}
            />
          ) : (
            <EmailPasswordSignInForm
              email={email}
              password={password}
              disabled={!runtime || busyAction !== null}
              loading={busyAction === 'sign-in'}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onSubmit={(e) => void handleSignIn(e)}
            />
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-foreground">
                3. Link &amp; Sync Workspace
              </h3>
              <p className="text-xs text-muted-foreground">
                Signed in as{' '}
                <strong className="font-medium text-foreground">
                  {syncConfig?.accountEmail || 'Bearer Session'}
                </strong>
                .
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            >
              Connected
            </Badge>
          </div>

          {workspaces.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="sync-workspace-select" className="text-xs">
                Remote Workspace
              </Label>
              <Select
                value={selectedWorkspaceId}
                onValueChange={setSelectedWorkspaceId}
              >
                <SelectTrigger
                  id="sync-workspace-select"
                  className="w-full bg-background"
                >
                  <SelectValue placeholder="Select a remote workspace" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {workspaces.map((ws) => (
                    <SelectItem key={ws.id} value={ws.id}>
                      {ws.name} ({ws.slug})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {workspaces.length === 0 && !isLinked && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="sync-manual-workspace" className="text-xs">
                  Cloud Workspace ID
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!runtime || busyAction !== null}
                  onClick={() => void handleLoadWorkspaces()}
                >
                  {busyAction === 'load-workspaces' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Load Workspaces</span>
                </Button>
              </div>
              <Input
                id="sync-manual-workspace"
                value={manualWorkspaceId}
                onChange={(e) => setManualWorkspaceId(e.target.value)}
                placeholder="Enter workspace ID"
                className="font-mono text-xs h-9"
              />
            </div>
          )}

          <p className="rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Offline-authored work in your local workspace is cloned cleanly into
            the selected cloud workspace without deleting your local copy.
          </p>

          {(workspaces.length > 0 || !isLinked) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2">
                <Checkbox
                  id="sync-auto-sync-on-link"
                  checked={autoSyncOnLink}
                  onCheckedChange={(checked) =>
                    setAutoSyncOnLink(checked === true)
                  }
                />
                <Label
                  htmlFor="sync-auto-sync-on-link"
                  className="text-xs font-normal text-muted-foreground cursor-pointer select-none"
                >
                  Enable Auto-Sync
                </Label>
              </div>
              <Button
                type="button"
                variant="solid"
                size="sm"
                disabled={
                  !runtime ||
                  busyAction !== null ||
                  (!selectedWorkspaceId && !manualWorkspaceId.trim())
                }
                onClick={() => void handleLinkWorkspace()}
              >
                {busyAction === 'link' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Link &amp; Sync Workspace</span>
              </Button>
            </div>
          )}
        </section>
      )}

      {(isLinked || isSignedIn) && (
        <SyncStatusCard
          syncState={syncState}
          syncConfig={syncConfig}
          pendingOutbox={pendingOutbox}
          failedOutbox={failedOutbox}
          busyAction={busyAction}
          onToggleAutoSync={() => void handleToggleAutoSync()}
          onSyncNow={() => void handleSyncNow()}
          onRetryFailed={() => void handleRetryFailed()}
          onDisconnect={() => void handleDisconnect()}
        />
      )}

      <div className="rounded-xl border border-border/70 bg-muted/20 overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((prev) => !prev)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Advanced: Manual Bearer Token</span>
          </span>
          {advancedOpen ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>

        {advancedOpen && (
          <div className="border-t border-border/60 p-4 space-y-3">
            <p className="text-[11px] text-muted-foreground">
              Power users can paste a Better Auth bearer token directly into the
              local keystore instead of signing in with email and password.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <Input
                type="password"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste bearer token"
                autoComplete="off"
                className="h-9 flex-1 text-xs font-mono"
              />
              <div className="flex justify-end shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9"
                  disabled={!runtime || busyAction !== null}
                  onClick={() => void handleSaveManualToken()}
                >
                  Save Token
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
