'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Terminal,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DEFAULT_LOCAL_MCP_PORT,
  acquireSharedDesktopRuntime,
  type DesktopMcpStatus,
  type DesktopRuntime,
} from '@/lib/desktop-runtime';
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';
import { cn } from '@/lib/utils';
import { getErrorMessage } from './shared';

type McpClientId = 'claude-code' | 'cursor' | 'antigravity';

const CLIENT_OPTIONS: ReadonlyArray<{
  readonly id: McpClientId;
  readonly label: string;
  readonly filename: string;
}> = [
  { id: 'claude-code', label: 'Claude Code', filename: '.mcp.json' },
  { id: 'cursor', label: 'Cursor', filename: '~/.cursor/mcp.json' },
  { id: 'antigravity', label: 'Antigravity', filename: 'mcp_config.json' },
];

const MASKED_TOKEN_PLACEHOLDER = 'lyx_local_••••••••••••••••';
const COPY_FEEDBACK_MS = 2000;

let lastAnnouncement = '';

function makeDistinctAnnouncement(message: string): string {
  const next = message === lastAnnouncement ? `${message}\u00A0` : message;
  lastAnnouncement = next;
  return next;
}

function buildClientConfigJson(
  client: McpClientId,
  endpoint: string,
  token: string,
): string {
  const authHeader = `Bearer ${token}`;
  if (client === 'claude-code') {
    return JSON.stringify(
      {
        mcpServers: {
          'logyxcode-desktop': {
            type: 'http',
            url: endpoint,
            headers: { Authorization: authHeader },
          },
        },
      },
      null,
      2,
    );
  }
  if (client === 'cursor') {
    return JSON.stringify(
      {
        mcpServers: {
          'logyxcode-desktop': {
            url: endpoint,
            headers: { Authorization: authHeader },
          },
        },
      },
      null,
      2,
    );
  }
  return JSON.stringify(
    {
      mcpServers: {
        'logyxcode-desktop': {
          serverUrl: endpoint,
          headers: { Authorization: authHeader },
        },
      },
    },
    null,
    2,
  );
}

interface CopyFeedbackState {
  readonly target: 'endpoint' | 'token' | 'snippet' | null;
  readonly ok: boolean;
  readonly announcement: string;
}

export function LocalMcpCard(): React.ReactElement {
  const [runtime, setRuntime] = useState<DesktopRuntime | null>(null);
  const [status, setStatus] = useState<DesktopMcpStatus | null>(null);
  const [portInput, setPortInput] = useState(String(DEFAULT_LOCAL_MCP_PORT));
  const [token, setToken] = useState<string | null>(null);
  const [revealToken, setRevealToken] = useState(false);
  const [selectedClient, setSelectedClient] =
    useState<McpClientId>('claude-code');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState>({
    target: null,
    ok: true,
    announcement: '',
  });
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadState = useCallback(async (rt: DesktopRuntime): Promise<void> => {
    const [mcpStatus, localToken] = await Promise.all([
      rt.getMcpStatus(),
      rt.getLocalMcpToken(),
    ]);
    setStatus(mcpStatus);
    setPortInput(String(mcpStatus.port));
    setToken(localToken);
  }, []);

  useEffect(() => {
    let active = true;
    acquireSharedDesktopRuntime()
      .then(async (rt) => {
        if (!active) return;
        setRuntime(rt);
        await loadState(rt);
      })
      .catch((error: unknown) => {
        toast.error(getErrorMessage(error, 'Failed to load Local MCP status'));
      });
    return () => {
      active = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, [loadState]);

  const copyValue = async (
    target: 'endpoint' | 'token' | 'snippet',
    text: string,
    successToast: string,
  ): Promise<void> => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback({
        target,
        ok: true,
        announcement: makeDistinctAnnouncement('Copied'),
      });
      toast.success(successToast);
    } catch {
      setCopyFeedback({
        target,
        ok: false,
        announcement: makeDistinctAnnouncement('Copy failed'),
      });
      toast.error('Unable to access clipboard');
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback({ target: null, ok: true, announcement: '' });
    }, COPY_FEEDBACK_MS);
  };

  const handleToggleEnabled = async (): Promise<void> => {
    if (!runtime || busyAction !== null) return;
    setBusyAction('toggle');
    try {
      const parsedPort = Number.parseInt(portInput, 10);
      const validPort =
        Number.isFinite(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535
          ? parsedPort
          : (status?.port ?? DEFAULT_LOCAL_MCP_PORT);
      const nextEnabled = !(status?.enabled === true);
      const updated = await runtime.configureMcp({
        enabled: nextEnabled,
        port: validPort,
      });
      setStatus(updated);
      setPortInput(String(updated.port));
      if (updated.lastError) {
        toast.error(updated.lastError);
      } else {
        toast.success(
          nextEnabled
            ? `Local MCP server running on 127.0.0.1:${updated.port}`
            : 'Local MCP server stopped',
        );
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to update Local MCP server'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplyPort = async (): Promise<void> => {
    if (!runtime || busyAction !== null) return;
    const parsedPort = Number.parseInt(portInput, 10);
    if (
      !Number.isFinite(parsedPort) ||
      parsedPort < 1024 ||
      parsedPort > 65535
    ) {
      toast.error('Port must be between 1024 and 65535');
      return;
    }
    setBusyAction('port');
    try {
      const updated = await runtime.configureMcp({
        enabled: status?.enabled === true,
        port: parsedPort,
      });
      setStatus(updated);
      setPortInput(String(updated.port));
      if (updated.lastError) {
        toast.error(updated.lastError);
      } else {
        toast.success(`Local MCP port updated to ${updated.port}`);
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to update port'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmRegenerate = async (): Promise<void> => {
    if (!runtime) return;
    setBusyAction('regen');
    try {
      const nextToken = await runtime.regenerateLocalMcpToken();
      setToken(nextToken);
      setConfirmRegenerateOpen(false);
      toast.success('Local MCP token regenerated — previous sessions closed');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to regenerate token'));
    } finally {
      setBusyAction(null);
    }
  };

  const effectivePort = status?.port ?? DEFAULT_LOCAL_MCP_PORT;
  const endpoint = status?.endpoint ?? `http://127.0.0.1:${effectivePort}/mcp`;
  const parsedPortInput = Number.parseInt(portInput, 10);
  const portValid =
    Number.isFinite(parsedPortInput) &&
    parsedPortInput >= 1024 &&
    parsedPortInput <= 65535;
  const portChanged = portValid && parsedPortInput !== effectivePort;

  const displayedToken = revealToken && token ? token : MASKED_TOKEN_PLACEHOLDER;
  const activeClientMeta =
    CLIENT_OPTIONS.find((c) => c.id === selectedClient) ?? CLIENT_OPTIONS[0]!;

  const displayedSnippet = useMemo(
    () => buildClientConfigJson(selectedClient, endpoint, displayedToken),
    [selectedClient, endpoint, displayedToken],
  );
  const realSnippet = useMemo(
    () =>
      buildClientConfigJson(
        selectedClient,
        endpoint,
        token ?? MASKED_TOKEN_PLACEHOLDER,
      ),
    [selectedClient, endpoint, token],
  );

  const statusLabel = status?.lastError
    ? 'Error'
    : status?.running
      ? `Running · 127.0.0.1:${effectivePort}`
      : 'Off';

  return (
    <section
      data-testid="local-mcp-card"
      className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Terminal
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Local MCP Server</span>
          </h3>
          <p className="text-xs text-muted-foreground">
            Let Claude Code, Cursor, or Antigravity connect directly to{' '}
            <code className="font-mono text-foreground">127.0.0.1</code> —
            works offline or while synced to Cloud.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Badge
            variant="outline"
            data-testid="local-mcp-status-badge"
            className={cn(
              'font-mono text-[10px]',
              status?.lastError
                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                : status?.running
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'text-muted-foreground',
            )}
          >
            {statusLabel}
          </Badge>
          <button
            type="button"
            role="switch"
            aria-checked={status?.enabled === true}
            aria-label="Enable local MCP server"
            disabled={!runtime || busyAction !== null}
            onClick={() => void handleToggleEnabled()}
            className={cn(
              'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              status?.enabled
                ? 'border-primary bg-primary'
                : 'border-border bg-muted',
            )}
          >
            <span
              className={cn(
                'inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform',
                status?.enabled ? 'translate-x-4.5' : 'translate-x-0.5',
              )}
            />
          </button>
        </div>
      </div>

      {status?.lastError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{status.lastError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
        <div className="space-y-1.5 min-w-0">
          <Label className="text-[11px] text-muted-foreground">Endpoint</Label>
          <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5">
            <code
              data-testid="local-mcp-endpoint"
              className="flex-1 min-w-0 truncate font-mono text-xs text-foreground"
            >
              {endpoint}
            </code>
            <span className="relative inline-flex shrink-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="h-6 w-6 min-w-6 min-h-6"
                    aria-label="Copy Local MCP endpoint URL"
                    onClick={() =>
                      void copyValue(
                        'endpoint',
                        endpoint,
                        'Local MCP endpoint copied',
                      )
                    }
                  >
                    {copyFeedback.target === 'endpoint' && copyFeedback.ok ? (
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
                  Copy endpoint URL
                </TooltipContent>
              </Tooltip>
            </span>
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div className="space-y-1.5 w-28">
            <Label
              htmlFor="local-mcp-port"
              className="text-[11px] text-muted-foreground"
            >
              Port
            </Label>
            <Input
              id="local-mcp-port"
              type="number"
              min={1024}
              max={65535}
              value={portInput}
              onChange={(e) => setPortInput(e.target.value)}
              className="h-9 font-mono text-xs tabular-nums"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9"
            disabled={!runtime || !portChanged || busyAction !== null}
            onClick={() => void handleApplyPort()}
          >
            {busyAction === 'port' && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
            )}
            <span>Apply Port</span>
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-[11px] text-muted-foreground">
          Local MCP Bearer Token
        </Label>
        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5">
          <code
            data-testid="local-mcp-token"
            className="flex-1 min-w-0 truncate font-mono text-xs text-foreground"
          >
            {displayedToken}
          </code>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="h-6 w-6 min-w-6 min-h-6"
                aria-label={
                  revealToken
                    ? 'Hide Local MCP token'
                    : 'Reveal Local MCP token'
                }
                disabled={!token}
                onClick={() => setRevealToken((prev) => !prev)}
              >
                {revealToken ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {revealToken ? 'Hide token' : 'Reveal token'}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="h-6 w-6 min-w-6 min-h-6"
                aria-label="Copy Local MCP token"
                onClick={() => {
                  if (!token) return;
                  void copyValue('token', token, 'Local MCP token copied');
                }}
              >
                {copyFeedback.target === 'token' && copyFeedback.ok ? (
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
              Copy token
            </TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
            disabled={!runtime || busyAction !== null}
            onClick={() => setConfirmRegenerateOpen(true)}
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Regenerate</span>
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Any <code className="font-mono">lyx_live_…</code> key created below
          also works here (<code className="font-mono">lyx_live_ro_…</code>{' '}
          blocks write mutations).
        </p>
      </div>

      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Select MCP client configuration"
            className="inline-flex rounded-lg border border-border/60 bg-muted/40 p-0.5"
          >
            {CLIENT_OPTIONS.map((client) => {
              const active = client.id === selectedClient;
              return (
                <button
                  key={client.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedClient(client.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {client.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            {activeClientMeta.filename}
          </span>
        </div>

        <div className="relative rounded-lg border border-border/60 bg-background/80">
          <pre
            data-testid="local-mcp-snippet"
            className="overflow-x-auto p-3 pr-12 font-mono text-[11px] leading-relaxed text-foreground"
          >
            <code>{displayedSnippet}</code>
          </pre>
          <span className="absolute top-2 right-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="h-7 w-7 min-w-7 min-h-7 bg-background"
                  aria-label={`Copy ${activeClientMeta.label} MCP config`}
                  onClick={() =>
                    void copyValue(
                      'snippet',
                      realSnippet,
                      `Copied ${activeClientMeta.label} MCP config`,
                    )
                  }
                >
                  {copyFeedback.target === 'snippet' && copyFeedback.ok ? (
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
                Copy {activeClientMeta.label} config
              </TooltipContent>
            </Tooltip>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
        <span className="text-[11px] text-muted-foreground">
          Client setup instructions live online at{' '}
          <code className="font-mono text-foreground">logyxcode.dev/docs/mcp</code>.
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-xs"
          onClick={() => {
            void openDocumentationLink(DOCS_PATHS.mcp, true).catch(
              (error: unknown) => {
                toast.error(
                  getErrorMessage(error, 'Failed to open MCP Setup Guide'),
                );
              },
            );
          }}
        >
          <span>MCP Setup Guide</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      <span
        role="status"
        aria-live="polite"
        className="sr-only"
        data-testid="local-mcp-copy-status"
      >
        {copyFeedback.announcement}
      </span>

      <AlertDialog
        open={confirmRegenerateOpen}
        onOpenChange={setConfirmRegenerateOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate local MCP token?</AlertDialogTitle>
            <AlertDialogDescription>
              This immediately invalidates your current{' '}
              <code className="font-mono">lyx_local_…</code> token and closes
              any active local MCP sessions. Update Claude Code, Cursor, or
              Antigravity with the new snippet afterward.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyAction === 'regen'}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busyAction === 'regen'}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmRegenerate();
              }}
            >
              {busyAction === 'regen' && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              <span>Regenerate Token</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
