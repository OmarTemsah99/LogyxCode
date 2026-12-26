'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { format } from 'date-fns';
import { Check, Clock, Copy, KeyRound, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CreateApiKeyDocument,
  ListApiKeysDocument,
  RevokeApiKeyDocument,
} from '@/src/gql/graphql';
import { LocalMcpCard } from './LocalMcpCard';

export interface ApiKeysTabProps {
  readonly isDesktop?: boolean;
}

export function ApiKeysTab({
  isDesktop = false,
}: ApiKeysTabProps): React.ReactElement {
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyReadOnly, setNewKeyReadOnly] = useState(false);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  const {
    data: keysData,
    loading: keysLoading,
    error: keysError,
    refetch,
  } = useQuery(ListApiKeysDocument);

  const [createKey, { loading: creatingKey }] = useMutation(
    CreateApiKeyDocument,
    {
      onCompleted: (data) => {
        setGeneratedKey(data.createApiKey.key);
        setNewKeyName('');
        setNewKeyReadOnly(false);
        void refetch();
        toast.success('API key generated');
      },
      onError: (err) => {
        toast.error(err.message || 'Failed to create API key');
      },
    },
  );

  const [revokeKey, { loading: revokingKey }] = useMutation(
    RevokeApiKeyDocument,
    {
      onCompleted: () => {
        setConfirmRevokeId(null);
        toast.success('API key revoked');
        void refetch();
      },
      onError: (err) => {
        toast.error(err.message || 'Failed to revoke API key');
      },
    },
  );

  const handleCreate = (event: React.FormEvent): void => {
    event.preventDefault();
    const trimmed = newKeyName.trim();
    if (!trimmed) return;
    void createKey({
      variables: {
        input: { name: trimmed, readOnly: newKeyReadOnly },
      },
    });
  };

  const handleCopy = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Copied key to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to access clipboard');
    }
  };

  const apiKeys = keysData?.apiKeys ?? [];

  return (
    <div className="space-y-6 max-w-2xl">
      {isDesktop && <LocalMcpCard />}
      <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Generate MCP API Key
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Connect Claude Code, Cursor, or external MCP clients using a scoped{' '}
            <code className="font-mono">lyx_live_…</code> bearer key.
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="settings-api-key-name" className="text-xs">
              Key Name
            </Label>
            <Input
              id="settings-api-key-name"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="e.g. Claude Code Desktop"
              className="h-9 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2">
              <Checkbox
                id="settings-api-key-readonly"
                checked={newKeyReadOnly}
                onCheckedChange={(checked) =>
                  setNewKeyReadOnly(checked === true)
                }
              />
              <Label
                htmlFor="settings-api-key-readonly"
                className="text-xs font-normal text-muted-foreground cursor-pointer select-none"
              >
                Read-only key (safe mode — blocks write mutations)
              </Label>
            </div>
            <Button
              type="submit"
              variant="solid"
              size="sm"
              className="h-8"
              disabled={creatingKey || !newKeyName.trim()}
            >
              {creatingKey && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              <span>Generate</span>
            </Button>
          </div>
        </form>

        {generatedKey && (
          <div className="rounded-lg border border-border/70 bg-muted/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Copy your new key now — it won&apos;t be shown again
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setGeneratedKey(null)}
              >
                Dismiss
              </Button>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2">
              <code className="flex-1 break-all font-mono text-xs select-all text-foreground">
                {generatedKey}
              </code>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Copy generated API key"
                onClick={() => void handleCopy(generatedKey)}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Active Keys
        </h3>

        <div className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 divide-y divide-border/60 overflow-hidden">
          {keysLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : keysError ? (
            <div className="p-5 text-xs text-muted-foreground">
              Unable to load API keys right now. Sign in or retry when online.
            </div>
          ) : apiKeys.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-8 text-center">
              <KeyRound className="h-5 w-5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                No API keys yet. Generate one above to connect an MCP client.
              </p>
            </div>
          ) : (
            apiKeys.map((key) => {
              const isReadOnly = key.prefix.startsWith('lyx_live_ro_');
              const isConfirming = confirmRevokeId === key.id;
              return (
                <div
                  key={key.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground truncate">
                        {key.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] px-1.5 py-0"
                      >
                        {isReadOnly ? 'Read-Only' : 'Read & Write'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                        {key.prefix}…
                      </code>
                      <span>
                        Created {format(new Date(key.createdAt), 'MMM d, yyyy')}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {key.lastUsedAt
                          ? `Used ${format(new Date(key.lastUsedAt), 'MMM d, HH:mm')}`
                          : 'Never used'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isConfirming ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setConfirmRevokeId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={revokingKey}
                          onClick={() =>
                            void revokeKey({ variables: { id: key.id } })
                          }
                        >
                          Revoke
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Revoke ${key.name}`}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setConfirmRevokeId(key.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
