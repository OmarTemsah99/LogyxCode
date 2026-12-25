'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  PluginTrustStatus,
  PluginUiItem,
  PluginUiMetric,
} from '@logyx/plugin-sdk';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { useWorkspacePlugins } from './WorkspacePluginsProvider';

const METRIC_TONE_CLASSES: Record<
  NonNullable<PluginUiMetric['tone']>,
  { readonly card: string; readonly value: string }
> = {
  default: {
    card: 'border-border bg-muted/30',
    value: 'text-foreground',
  },
  success: {
    card: 'border-emerald-500/25 bg-emerald-500/5',
    value: 'text-emerald-700 dark:text-emerald-400',
  },
  warning: {
    card: 'border-amber-500/25 bg-amber-500/5',
    value: 'text-amber-700 dark:text-amber-400',
  },
  danger: {
    card: 'border-destructive/30 bg-destructive/5',
    value: 'text-destructive',
  },
};

function TrustBadge({
  status,
}: {
  readonly status: PluginTrustStatus;
}): React.ReactElement {
  if (status === 'verified') {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      >
        <ShieldCheck className="size-3" aria-hidden="true" />
        Verified Safe
      </Badge>
    );
  }
  if (status === 'unsafe') {
    return (
      <Badge variant="destructive">
        <ShieldX className="size-3" aria-hidden="true" />
        Unsafe
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
    >
      <ShieldAlert className="size-3" aria-hidden="true" />
      Unverified
    </Badge>
  );
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g);
  return tokens.filter(Boolean).map((token, index) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={index}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[12px] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (
      ((token.startsWith('*') && token.endsWith('*')) ||
        (token.startsWith('_') && token.endsWith('_'))) &&
      token.length >= 2
    ) {
      return (
        <em key={index} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={index}>{token}</React.Fragment>;
  });
}

function renderMarkdownBlock(
  block: string,
  index: number,
): React.ReactElement | null {
  const trimmed = block.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('```')) {
    const lines = trimmed.split('\n');
    const codeLines = lines.slice(1);
    if (codeLines.at(-1)?.trim() === '```') {
      codeLines.pop();
    }
    return (
      <pre
        key={index}
        className="overflow-x-auto rounded-md border bg-background p-2.5 font-mono text-xs text-foreground"
      >
        <code>{codeLines.join('\n')}</code>
      </pre>
    );
  }
  if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
    return <Separator key={index} className="my-2" />;
  }
  const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
  if (headingMatch) {
    const level = headingMatch[1]?.length ?? 2;
    const content = renderInlineMarkdown(headingMatch[2] ?? '');
    const headingClass =
      level === 1
        ? 'text-base font-semibold text-foreground'
        : level === 2
          ? 'text-sm font-semibold text-foreground'
          : 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';
    return (
      <p key={index} className={headingClass}>
        {content}
      </p>
    );
  }
  const lines = block.split('\n');
  if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
    return (
      <ul key={index} className="list-disc space-y-1 pl-5 text-sm">
        {lines.map((line, lineIdx) => (
          <li key={lineIdx}>
            {renderInlineMarkdown(line.replace(/^\s*[-*]\s+/, ''))}
          </li>
        ))}
      </ul>
    );
  }
  if (lines.every((line) => /^\s*\d+\.\s+/.test(line))) {
    return (
      <ol key={index} className="list-decimal space-y-1 pl-5 text-sm">
        {lines.map((line, lineIdx) => (
          <li key={lineIdx}>
            {renderInlineMarkdown(line.replace(/^\s*\d+\.\s+/, ''))}
          </li>
        ))}
      </ol>
    );
  }
  if (lines.every((line) => /^\s*>\s?/.test(line))) {
    return (
      <blockquote
        key={index}
        className="border-l-2 border-border pl-3 text-sm italic text-muted-foreground"
      >
        {renderInlineMarkdown(
          lines.map((line) => line.replace(/^\s*>\s?/, '')).join(' '),
        )}
      </blockquote>
    );
  }
  return (
    <p key={index} className="text-sm leading-relaxed text-foreground/90">
      {renderInlineMarkdown(lines.join(' '))}
    </p>
  );
}

function splitMarkdownBlocks(markdown: string): string[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let buffer: string[] = [];
  let inCodeFence = false;

  const flush = (): void => {
    if (buffer.length > 0) {
      blocks.push(buffer.join('\n'));
      buffer = [];
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      buffer.push(line);
      if (inCodeFence) {
        flush();
      }
      inCodeFence = !inCodeFence;
      continue;
    }
    if (!inCodeFence && line.trim() === '') {
      flush();
      continue;
    }
    if (!inCodeFence && /^(#{1,4}\s+|-{3,}$|\*{3,}$)/.test(line.trim())) {
      flush();
      blocks.push(line);
      continue;
    }
    buffer.push(line);
  }
  flush();
  return blocks;
}

function PluginMarkdownSection({
  markdown,
}: {
  readonly markdown: string;
}): React.ReactElement {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const blocks = useMemo(() => splitMarkdownBlocks(markdown), [markdown]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      toast.success('Copied markdown to clipboard');
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy markdown');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          Output Preview
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2.5 text-xs"
          onClick={() => {
            void handleCopy();
          }}
        >
          {copied ? (
            <>
              <Check className="size-3.5" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden="true" />
              Copy
            </>
          )}
        </Button>
      </div>
      <ScrollArea
        data-testid="plugin-preview-scroll-area"
        className="max-h-72 w-full rounded-md border bg-muted/20 [&>[data-slot=scroll-area-viewport]]:max-h-72"
      >
        <div className="space-y-2.5 p-3.5 pr-4">
          {blocks.map((block, index) => renderMarkdownBlock(block, index))}
        </div>
      </ScrollArea>
    </div>
  );
}

function PluginItemRow({
  item,
  onOpenDocument,
}: {
  readonly item: PluginUiItem;
  readonly onOpenDocument: (documentId: string) => void;
}): React.ReactElement {
  const inner = (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {item.documentId && (
          <FileText
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {item.title}
          </p>
          {item.subtitle && (
            <p className="truncate text-xs text-muted-foreground">
              {item.subtitle}
            </p>
          )}
        </div>
      </div>
      {item.badge && (
        <Badge variant="secondary" className="shrink-0">
          {item.badge}
        </Badge>
      )}
    </div>
  );

  if (item.documentId) {
    const docId = item.documentId;
    return (
      <button
        type="button"
        onClick={() => onOpenDocument(docId)}
        className="w-full rounded-md border border-border/70 bg-card px-3 py-2 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {inner}
      </button>
    );
  }

  return (
    <div className="rounded-md border border-border/70 bg-card px-3 py-2">
      {inner}
    </div>
  );
}

function buildWorkspaceDocumentUrl(
  projectId: string | null,
  documentId: string,
): string {
  const params = new URLSearchParams();
  if (projectId) {
    params.set('projectId', projectId);
  }
  params.set('documentId', documentId);
  return `/workspace?${params.toString()}`;
}

export function PluginViewDialog(): React.ReactElement | null {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeViewState, closeActiveView, runFollowUpAction } =
    useWorkspacePlugins();

  if (!activeViewState) {
    return null;
  }

  const { pluginId, pluginName, trustStatus, view, rawJson, loading, error } =
    activeViewState;
  const activeProjectId =
    activeViewState.context.projectId || searchParams.get('projectId');

  const handleOpenDocument = (documentId: string): void => {
    const url = buildWorkspaceDocumentUrl(activeProjectId, documentId);
    closeActiveView();
    router.push(url);
  };

  const hasContent = Boolean(
    view &&
      ((view.metrics && view.metrics.length > 0) ||
        (view.items && view.items.length > 0) ||
        view.markdown),
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          closeActiveView();
        }
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader className="pr-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {pluginName}
            </span>
            <TrustBadge status={trustStatus} />
          </div>
          <DialogTitle>{view?.title ?? pluginName}</DialogTitle>
          <DialogDescription>
            {view?.subtitle ??
              (loading
                ? 'Running plugin action...'
                : 'Plugin output returned from workspace context.')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {loading && !view && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Running plugin action...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          {view?.metrics && view.metrics.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {view.metrics.map((metric) => {
                const toneClasses =
                  METRIC_TONE_CLASSES[metric.tone ?? 'default'];
                return (
                  <Card
                    key={metric.label}
                    className={cn('gap-0 py-3 shadow-none', toneClasses.card)}
                  >
                    <CardContent className="px-3.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {metric.label}
                      </p>
                      <p
                        className={cn(
                          'mt-1 text-xl font-semibold tracking-tight tabular-nums',
                          toneClasses.value,
                        )}
                      >
                        {metric.value}
                      </p>
                      {metric.hint && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {metric.hint}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {view?.items && view.items.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">
                Items
              </span>
              <div className="space-y-1.5">
                {view.items.map((item) => (
                  <PluginItemRow
                    key={item.id}
                    item={item}
                    onOpenDocument={handleOpenDocument}
                  />
                ))}
              </div>
            </div>
          )}

          {view?.markdown && <PluginMarkdownSection markdown={view.markdown} />}

          {view && !hasContent && view.emptyMessage && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {view.emptyMessage}
            </p>
          )}

          {!view && rawJson && (
            <ScrollArea className="max-h-72 w-full rounded-md border bg-muted/20 [&>[data-slot=scroll-area-viewport]]:max-h-72">
              <pre className="p-3 pr-4 font-mono text-xs text-foreground">
                {rawJson}
              </pre>
            </ScrollArea>
          )}
        </div>

        <Separator />

        <DialogFooter className="flex-wrap items-center gap-2 pt-0 sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {view?.actions?.map((action) => (
              <Button
                key={action.id}
                type="button"
                size="sm"
                variant={action.variant ?? 'outline'}
                disabled={loading}
                onClick={() => {
                  void runFollowUpAction(pluginId, action);
                }}
              >
                {loading && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                {action.label}
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {view?.openDocumentId && (
              <Button
                type="button"
                size="sm"
                variant="solid"
                onClick={() => handleOpenDocument(view.openDocumentId!)}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Open Document
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={closeActiveView}
            >
              Close
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
