'use client';

import * as React from 'react';
import {
  BlockNoteSchema,
  createCodeBlockSpec,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  type PartialBlock,
} from '@blocknote/core';
import { en } from '@blocknote/core/locales';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import { codeBlockOptions } from '@blocknote/code-block';
import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  type LucideIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { sanitizeCodeBlockLanguages } from '@/lib/code-block-languages';
import { resolveDesktopAssetUrl } from '@/lib/desktop-asset-url';
import { cn } from '@/lib/utils';
import {
  TICKET_DESCRIPTION_MAX_CHARS,
  normalizeTicketMarkdown,
} from './ticket-rich-editor.utils';

import '@blocknote/shadcn/style.css';

export interface TicketRichEditorProps {
  editorKey: string;
  value: string;
  onChange: (markdown: string) => void;
  onBlur?: (markdown: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  maxLength?: number;
  uploadImage?: (file: File) => Promise<string>;
}

type BlockActionType =
  | 'heading-1'
  | 'heading-2'
  | 'heading-3'
  | 'checkListItem'
  | 'bulletListItem'
  | 'numberedListItem'
  | 'quote'
  | 'codeBlock';

interface ToolbarButtonDef {
  id: BlockActionType;
  label: string;
  icon: LucideIcon;
}

const TOOLBAR_GROUPS: readonly (readonly ToolbarButtonDef[])[] = [
  [
    { id: 'heading-1', label: 'Heading 1', icon: Heading1 },
    { id: 'heading-2', label: 'Heading 2', icon: Heading2 },
    { id: 'heading-3', label: 'Heading 3', icon: Heading3 },
  ],
  [
    { id: 'checkListItem', label: 'Checklist', icon: ListTodo },
    { id: 'bulletListItem', label: 'Bullet List', icon: List },
    { id: 'numberedListItem', label: 'Numbered List', icon: ListOrdered },
  ],
  [
    { id: 'quote', label: 'Quote', icon: Quote },
    { id: 'codeBlock', label: 'Code Block', icon: Code2 },
  ],
];

export default function TicketRichEditor({
  editorKey,
  value,
  onChange,
  onBlur,
  readOnly = false,
  placeholder = 'Add details, headers, checklists, or type / for commands…',
  maxLength = TICKET_DESCRIPTION_MAX_CHARS,
  uploadImage,
}: TicketRichEditorProps): React.ReactElement {
  const { resolvedTheme } = useTheme();
  const isHydratingRef = React.useRef(false);
  const hydratedKeyRef = React.useRef<string | null>(null);
  const lastMarkdownRef = React.useRef<string>(normalizeTicketMarkdown(value));
  const [charCount, setCharCount] = React.useState(
    () => normalizeTicketMarkdown(value).length,
  );

  const schema = React.useMemo(
    () =>
      BlockNoteSchema.create({
        blockSpecs: {
          ...defaultBlockSpecs,
          codeBlock: createCodeBlockSpec(codeBlockOptions),
        },
        inlineContentSpecs: {
          ...defaultInlineContentSpecs,
        },
      }),
    [],
  );

  const editor = useCreateBlockNote({
    schema,
    resolveFileUrl: async (url: string) => resolveDesktopAssetUrl(url),
    ...(uploadImage ? { uploadFile: uploadImage } : {}),
    dictionary: {
      ...en,
      placeholders: {
        ...en.placeholders,
        emptyDocument: placeholder,
        default: 'Type / for commands…',
        heading: 'Heading',
      },
    },
    editorProps: {
      attributes: {
        'aria-label': 'Ticket description editor',
        'data-testid': 'ticket-rich-editor-surface',
        role: 'textbox',
      },
    },
  });

  // Hydrate markdown whenever editorKey changes (initial mount or ticket switch)
  React.useEffect(() => {
    if (hydratedKeyRef.current === editorKey) return;
    let cancelled = false;
    hydratedKeyRef.current = editorKey;
    const nextMarkdown = normalizeTicketMarkdown(value);
    lastMarkdownRef.current = nextMarkdown;
    setCharCount(nextMarkdown.length);
    isHydratingRef.current = true;

    const hydrate = async () => {
      try {
        if (!nextMarkdown) {
          if (!cancelled) {
            editor.replaceBlocks(editor.document, [
              { type: 'paragraph', content: [] },
            ]);
          }
          return;
        }
        const parsed = await editor.tryParseMarkdownToBlocks(nextMarkdown);
        if (cancelled) return;
        const sanitized = sanitizeCodeBlockLanguages(parsed as PartialBlock[]);
        if (sanitized.length > 0) {
          editor.replaceBlocks(
            editor.document,
            sanitized as typeof parsed,
          );
        }
      } catch {
        // Fallback to plain paragraph if malformed markdown is encountered
        if (!cancelled) {
          editor.replaceBlocks(editor.document, [
            { type: 'paragraph', content: nextMarkdown },
          ]);
        }
      } finally {
        window.queueMicrotask(() => {
          if (!cancelled) {
            isHydratingRef.current = false;
          }
        });
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [editor, editorKey, value]);

  const applyBlockFormat = (action: BlockActionType) => {
    if (readOnly) return;
    const cursor = editor.getTextCursorPosition();
    const block = cursor.block;
    if (action === 'heading-1') {
      editor.updateBlock(block, { type: 'heading', props: { level: 1 } });
    } else if (action === 'heading-2') {
      editor.updateBlock(block, { type: 'heading', props: { level: 2 } });
    } else if (action === 'heading-3') {
      editor.updateBlock(block, { type: 'heading', props: { level: 3 } });
    } else if (action === 'codeBlock') {
      editor.updateBlock(block, {
        type: 'codeBlock',
        props: { language: 'typescript' },
      });
    } else {
      editor.updateBlock(block, { type: action });
    }
    editor.focus();
  };

  const handleWrapperBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (readOnly || !onBlur) return;
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    onBlur(lastMarkdownRef.current);
  };

  const isEmptyReadOnly = readOnly && !normalizeTicketMarkdown(value);

  if (isEmptyReadOnly) {
    return (
      <div
        data-testid="ticket-description-readonly-empty"
        className="rounded-md border border-border bg-card/30 px-3.5 py-3 text-sm italic text-muted-foreground"
      >
        No description provided.
      </div>
    );
  }

  const nearLimit = charCount >= Math.floor(maxLength * 0.8);
  const overLimit = charCount > maxLength;

  return (
    <div
      data-testid="ticket-rich-editor"
      data-readonly={readOnly ? 'true' : 'false'}
      onBlur={handleWrapperBlur}
      className={cn(
        'ticket-rich-editor overflow-hidden rounded-md border transition-[color,background-color,border-color,box-shadow]',
        readOnly
          ? 'border-border bg-card/45'
          : 'border-input bg-input-bg hover:border-foreground/45 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
      )}
    >
      {!readOnly && (
        <div
          role="toolbar"
          aria-label="Ticket description formatting"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/35 px-2 py-1"
        >
          <div className="flex flex-wrap items-center gap-0.5">
            {TOOLBAR_GROUPS.map((group, groupIndex) => (
              <React.Fragment key={groupIndex}>
                {groupIndex > 0 && (
                  <Separator
                    orientation="vertical"
                    decorative={false}
                    className="mx-1 h-4"
                  />
                )}
                {group.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Tooltip key={item.id}>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          data-testid={`ticket-format-${item.id}`}
                          aria-label={item.label}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => applyBlockFormat(item.id)}
                          className="size-7 text-muted-foreground hover:text-foreground"
                        >
                          <Icon className="size-3.5" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        {item.label}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
          <div className="flex items-center gap-2 pr-1 text-[11px] text-muted-foreground">
            <span className="hidden sm:inline">Type / for commands</span>
            {nearLimit && (
              <span
                className={cn(
                  'tabular-nums font-medium',
                  overLimit ? 'text-destructive' : 'text-warning',
                )}
              >
                {charCount}/{maxLength}
              </span>
            )}
          </div>
        </div>
      )}

      <BlockNoteView
        editor={editor}
        editable={!readOnly}
        theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
        onChange={() => {
          if (isHydratingRef.current || readOnly) return;
          const md = editor.blocksToMarkdownLossy(editor.document);
          const clean = normalizeTicketMarkdown(md);
          lastMarkdownRef.current = clean;
          setCharCount(clean.length);
          onChange(clean);
        }}
      />
    </div>
  );
}
