'use client';

import * as React from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Helpers (exported for tests & reuse)
// ---------------------------------------------------------------------------

const CHECKLIST_LINE_RE = /^(\s*[-*]\s+)\[([ xX])\](\s+.*)?$/;
const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const BULLET_RE = /^\s*[-*]\s+(.+)$/;
const ORDERED_RE = /^\s*(\d+)\.\s+(.+)$/;
const BLOCKQUOTE_RE = /^>\s?(.*)$/;
const CODE_FENCE_RE = /^```([a-zA-Z0-9_-]*)\s*$/;
const INLINE_TOKEN_RE =
  /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;

export function isSafeMarkdownHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toggleMarkdownChecklistLine(
  markdown: string,
  lineIndex: number,
): string {
  const lines = markdown.split('\n');
  const line = lines[lineIndex];
  if (line === undefined) return markdown;
  const match = CHECKLIST_LINE_RE.exec(line);
  if (!match) return markdown;
  const prefix = match[1] ?? '- ';
  const state = match[2] ?? ' ';
  const rest = match[3] ?? '';
  const nextState = state.toLowerCase() === 'x' ? ' ' : 'x';
  lines[lineIndex] = `${prefix}[${nextState}]${rest}`;
  return lines.join('\n');
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.filter(Boolean).map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[12px] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    }

    if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 4) {
      return (
        <del key={idx} className="line-through text-muted-foreground">
          {token.slice(2, -2)}
        </del>
      );
    }

    if (
      ((token.startsWith('*') && token.endsWith('*')) ||
        (token.startsWith('_') && token.endsWith('_'))) &&
      token.length >= 2
    ) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
    if (linkMatch) {
      const label = linkMatch[1] ?? '';
      const rawHref = linkMatch[2] ?? '';
      if (isSafeMarkdownHref(rawHref)) {
        const isExternal =
          rawHref.startsWith('http://') || rawHref.startsWith('https://');
        return (
          <a
            key={idx}
            href={rawHref}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-primary underline underline-offset-2 hover:text-primary/80"
          >
            {label}
          </a>
        );
      }
      return <span key={idx}>{label}</span>;
    }

    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

// ---------------------------------------------------------------------------
// Block renderer
// ---------------------------------------------------------------------------

function renderMarkdownBlocks(
  markdown: string,
  options: {
    readonly readOnly: boolean;
    readonly onToggleLine: (lineIndex: number) => void;
  },
): React.ReactNode[] {
  const lines = markdown.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? '';
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const fenceMatch = CODE_FENCE_RE.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? '';
      const startIndex = i;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const current = lines[i] ?? '';
        if (current.trim().startsWith('```')) {
          i += 1;
          break;
        }
        codeLines.push(current);
        i += 1;
      }
      nodes.push(
        <div
          key={`code-${startIndex}`}
          className="overflow-hidden rounded-md border border-border bg-muted/60"
        >
          {lang && (
            <div className="border-b border-border/70 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-foreground">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }

    const headingMatch = HEADING_RE.exec(rawLine);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const text = headingMatch[2] ?? '';
      const headingClass =
        level === 1
          ? 'text-base font-bold tracking-tight text-foreground'
          : level === 2
            ? 'text-sm font-semibold text-foreground'
            : 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';
      nodes.push(
        level === 1 ? (
          <h3 key={`h-${i}`} className={headingClass}>
            {renderInlineMarkdown(text)}
          </h3>
        ) : level === 2 ? (
          <h4 key={`h-${i}`} className={headingClass}>
            {renderInlineMarkdown(text)}
          </h4>
        ) : (
          <h5 key={`h-${i}`} className={headingClass}>
            {renderInlineMarkdown(text)}
          </h5>
        ),
      );
      i += 1;
      continue;
    }

    if (CHECKLIST_LINE_RE.test(rawLine)) {
      const startIndex = i;
      const items: Array<{ lineIndex: number; checked: boolean; text: string }> =
        [];
      while (i < lines.length) {
        const match = CHECKLIST_LINE_RE.exec(lines[i] ?? '');
        if (!match) break;
        items.push({
          lineIndex: i,
          checked: (match[2] ?? ' ').toLowerCase() === 'x',
          text: (match[3] ?? '').trim(),
        });
        i += 1;
      }
      nodes.push(
        <ul key={`todo-${startIndex}`} className="space-y-1.5">
          {items.map((item) => (
            <li key={item.lineIndex} className="flex items-start gap-2.5">
              <Checkbox
                checked={item.checked}
                disabled={options.readOnly}
                aria-label={item.text || `Checklist item ${item.lineIndex + 1}`}
                onCheckedChange={() => {
                  if (!options.readOnly) {
                    options.onToggleLine(item.lineIndex);
                  }
                }}
                className="mt-0.5"
              />
              <span
                className={cn(
                  'min-w-0 flex-1 text-sm leading-relaxed break-words',
                  item.checked
                    ? 'line-through text-muted-foreground'
                    : 'text-foreground',
                )}
              >
                {renderInlineMarkdown(item.text)}
              </span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (BLOCKQUOTE_RE.test(rawLine)) {
      const startIndex = i;
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const match = BLOCKQUOTE_RE.exec(lines[i] ?? '');
        if (!match) break;
        quoteLines.push(match[1] ?? '');
        i += 1;
      }
      nodes.push(
        <blockquote
          key={`quote-${startIndex}`}
          className="border-l-2 border-primary/50 pl-3 text-sm italic text-muted-foreground space-y-1"
        >
          {quoteLines.map((qLine, qIdx) => (
            <p key={qIdx}>{renderInlineMarkdown(qLine)}</p>
          ))}
        </blockquote>,
      );
      continue;
    }

    if (BULLET_RE.test(rawLine)) {
      const startIndex = i;
      const items: string[] = [];
      while (i < lines.length) {
        const current = lines[i] ?? '';
        if (CHECKLIST_LINE_RE.test(current)) break;
        const match = BULLET_RE.exec(current);
        if (!match) break;
        items.push(match[1] ?? '');
        i += 1;
      }
      nodes.push(
        <ul
          key={`ul-${startIndex}`}
          className="list-disc space-y-1 pl-5 text-sm text-foreground"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed break-words">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (ORDERED_RE.test(rawLine)) {
      const startIndex = i;
      const items: string[] = [];
      while (i < lines.length) {
        const match = ORDERED_RE.exec(lines[i] ?? '');
        if (!match) break;
        items.push(match[2] ?? '');
        i += 1;
      }
      nodes.push(
        <ol
          key={`ol-${startIndex}`}
          className="list-decimal space-y-1 pl-5 text-sm text-foreground"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed break-words">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    const startIndex = i;
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? '';
      if (
        !current.trim() ||
        CODE_FENCE_RE.test(current.trim()) ||
        HEADING_RE.test(current) ||
        CHECKLIST_LINE_RE.test(current) ||
        BLOCKQUOTE_RE.test(current) ||
        BULLET_RE.test(current) ||
        ORDERED_RE.test(current)
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }

    nodes.push(
      <p
        key={`p-${startIndex}`}
        className="text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words"
      >
        {renderInlineMarkdown(paraLines.join('\n'))}
      </p>,
    );
  }

  return nodes;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface TicketMarkdownDescriptionProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  defaultMode?: 'write' | 'preview';
  minRows?: number;
  testId?: string;
  onBlur?: () => void;
}

export function TicketMarkdownDescription({
  id,
  value,
  onChange,
  placeholder = 'Add details, acceptance criteria, or - [ ] checklists…',
  readOnly = false,
  defaultMode,
  minRows = 5,
  testId = 'ticket-description-input',
  onBlur,
}: TicketMarkdownDescriptionProps): React.ReactElement {
  const [mode, setMode] = React.useState<'write' | 'preview'>(() => {
    if (readOnly) return 'preview';
    return defaultMode ?? (value.trim() ? 'preview' : 'write');
  });

  React.useEffect(() => {
    if (readOnly) {
      setMode('preview');
    }
  }, [readOnly]);

  const effectiveMode: 'write' | 'preview' = readOnly ? 'preview' : mode;

  const handleToggleChecklistLine = React.useCallback(
    (lineIndex: number) => {
      if (readOnly) return;
      const updated = toggleMarkdownChecklistLine(value, lineIndex);
      if (updated !== value) {
        onChange(updated);
      }
    },
    [readOnly, value, onChange],
  );

  const renderedBlocks = React.useMemo(() => {
    if (!value.trim()) return [];
    return renderMarkdownBlocks(value, {
      readOnly,
      onToggleLine: handleToggleChecklistLine,
    });
  }, [value, readOnly, handleToggleChecklistLine]);

  return (
    <div className="space-y-2">
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Description mode"
            className="inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5"
          >
            <button
              type="button"
              data-testid="ticket-description-mode-write"
              aria-pressed={effectiveMode === 'write'}
              onClick={() => setMode('write')}
              className={cn(
                'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                effectiveMode === 'write'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Write
            </button>
            <button
              type="button"
              data-testid="ticket-description-mode-preview"
              aria-pressed={effectiveMode === 'preview'}
              onClick={() => setMode('preview')}
              className={cn(
                'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                effectiveMode === 'preview'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Preview
            </button>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Markdown &amp; checklists supported
          </span>
        </div>
      )}

      {effectiveMode === 'write' ? (
        <Textarea
          id={id}
          data-testid={testId}
          value={value}
          rows={minRows}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="min-h-[120px] resize-y font-sans text-sm leading-relaxed"
        />
      ) : renderedBlocks.length > 0 ? (
        <div
          data-testid="ticket-description-preview"
          className="min-h-[100px] space-y-3 rounded-md border border-border bg-card/45 px-3.5 py-3 text-sm leading-relaxed"
        >
          {renderedBlocks}
        </div>
      ) : readOnly ? (
        <div
          data-testid="ticket-description-preview"
          className="rounded-md border border-border bg-card/30 px-3.5 py-3 text-sm italic text-muted-foreground"
        >
          No description provided.
        </div>
      ) : (
        <button
          type="button"
          data-testid="ticket-description-empty-trigger"
          onClick={() => setMode('write')}
          className="flex min-h-[100px] w-full items-start rounded-md border border-dashed border-input bg-input-bg/60 px-3.5 py-3 text-left text-sm italic text-muted-foreground transition-colors hover:border-foreground/45 hover:text-foreground"
        >
          Add a description…
        </button>
      )}
    </div>
  );
}
