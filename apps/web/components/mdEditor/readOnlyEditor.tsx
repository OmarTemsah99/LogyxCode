'use client';

/**
 * Standalone read-only BlockNote editor for the public share page.
 *
 * Intentionally does NOT reuse Editor.tsx because that component:
 * - Calls onChange (triggers flushSync inside lifecycle → crash)
 * - Uses DocumentMention which requires ActiveDocumentProvider (context crash)
 * - Has wiki-link suggestion menu not needed for read-only viewing
 *
 * This component uses only the base BlockNote schema with no custom
 * inline content specs. Any unknown inline content (e.g. documentMention)
 * is sanitized into plain text before being passed to the editor.
 */

import { useEffect, useMemo, useRef } from 'react';
import {
  BlockNoteSchema,
  createCodeBlockSpec,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  defaultStyleSpecs,
  type PartialBlock,
  type InlineContent,
  type DefaultInlineContentSchema,
  type DefaultStyleSchema,
} from '@blocknote/core';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import { codeBlockOptions } from '@blocknote/code-block';
import { useTheme } from 'next-themes';

import '@blocknote/shadcn/style.css';

import { InfoBlock } from './customBlocks/InfoBlock';
import {
  normalizeCodeBlockLanguage,
  parseInitialEditorContent,
} from '@/lib/code-block-languages';

// Fully-qualified InlineContent type using the two required generics
type TypedInlineContent = InlineContent<
  DefaultInlineContentSchema,
  DefaultStyleSchema
>;

// Object with a `type` string field — used for narrowing unknown inline nodes
type InlineNode = { type: string; props?: Record<string, string> };

// ─── Known inline content types in the base schema ───────────────────────────
const KNOWN_INLINE_TYPES = new Set(Object.keys(defaultInlineContentSpecs));

// ─── Known block types in the READ-ONLY schema ────────────────────────────
// Must be kept in sync with the schema used in useCreateBlockNote below
const KNOWN_BLOCK_TYPES = new Set([...Object.keys(defaultBlockSpecs), 'info']);

// Suppress unused-import warning — defaultStyleSpecs is imported to confirm
// DefaultStyleSchema is available from this package version
void defaultStyleSpecs;

/**
 * Recursively walks every block and replaces any unknown inline content
 * (e.g. `documentMention`) with a plain text node showing the mention's name.
 * This prevents `useCreateBlockNote` from crashing on unrecognised specs.
 */
function sanitizeBlocks(blocks: unknown): PartialBlock[] {
  if (!Array.isArray(blocks)) {
    return [];
  }

  return blocks
    .filter(
      (block): block is PartialBlock =>
        block !== null && typeof block === 'object',
    )
    .map((block) => {
      const sanitized: PartialBlock = { ...block };

      // 1. Sanitize block type and codeBlock language prop
      if (sanitized.type && !KNOWN_BLOCK_TYPES.has(sanitized.type)) {
        // Unknown block type -> convert to paragraph to avoid editor crash
        sanitized.type = 'paragraph';
      }
      if (sanitized.type === 'codeBlock') {
        const rawProps =
          sanitized.props && typeof sanitized.props === 'object'
            ? (sanitized.props as Record<string, unknown>)
            : {};
        (sanitized as { props?: Record<string, unknown> }).props = {
          ...rawProps,
          language: normalizeCodeBlockLanguage(rawProps.language),
        };
      }

      // 2. Sanitize inline content
      if (Array.isArray(sanitized.content)) {
        sanitized.content = (sanitized.content as TypedInlineContent[]).flatMap(
          (inline): TypedInlineContent[] => {
            if (typeof inline !== 'object' || inline === null) return [inline];

            const node = inline as unknown as InlineNode;

            // Known type — keep as-is
            if (KNOWN_INLINE_TYPES.has(node.type)) {
              return [inline];
            }

            // Unknown type (e.g. documentMention) — convert to bold text
            const props = node.props ?? {};
            const label: string =
              props['documentName'] ??
              props['name'] ??
              props['label'] ??
              props['id'] ??
              '[[link]]';

            return [
              {
                type: 'text',
                text: label,
                styles: { bold: true },
              } as TypedInlineContent,
            ];
          },
        );
      }

      // 3. Recurse into children
      if (Array.isArray(sanitized.children) && sanitized.children.length > 0) {
        sanitized.children = sanitizeBlocks(
          sanitized.children as PartialBlock[],
        );
      }

      return sanitized;
    });
}

// ─── Component ────────────────────────────────────────────────────────────────

interface ReadonlyEditorProps {
  content: PartialBlock[] | unknown;
  rawContent?: string | null;
}

export function ReadonlyEditor({ content, rawContent }: ReadonlyEditorProps) {
  const { resolvedTheme } = useTheme();
  const hydratedMarkdownRef = useRef<string | null>(null);

  const schema = useMemo(
    () =>
      BlockNoteSchema.create({
        blockSpecs: {
          ...defaultBlockSpecs,
          codeBlock: createCodeBlockSpec(codeBlockOptions),
          info: InfoBlock(),
        },
        // No inlineContentSpecs — documentMention is sanitized out above
      }),
    [],
  );

  const { blocks: parsedBlocks, fallbackMarkdown } = useMemo(
    () => parseInitialEditorContent(content, rawContent),
    [content, rawContent],
  );

  const safeContent = useMemo(
    () =>
      parsedBlocks && parsedBlocks.length > 0
        ? sanitizeBlocks(parsedBlocks)
        : undefined,
    [parsedBlocks],
  );

  const editor = useCreateBlockNote({
    schema,
    initialContent: safeContent,
    editorProps: {
      attributes: {
        'aria-label': 'Document Editor',
        role: 'textbox',
      },
    },
  });

  useEffect(() => {
    if (!fallbackMarkdown || safeContent) return;
    if (hydratedMarkdownRef.current === fallbackMarkdown) return;
    let cancelled = false;
    let completed = false;
    hydratedMarkdownRef.current = fallbackMarkdown;

    const hydrateMarkdown = async () => {
      try {
        const parsed = await editor.tryParseMarkdownToBlocks(fallbackMarkdown);
        if (cancelled) return;
        const blocks = sanitizeBlocks(parsed);
        if (blocks.length > 0) {
          editor.replaceBlocks(editor.document, blocks as typeof parsed);
        }
        completed = true;
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to hydrate markdown content:', err);
        }
      }
    };

    void hydrateMarkdown();
    return () => {
      cancelled = true;
      if (!completed) {
        hydratedMarkdownRef.current = null;
      }
    };
  }, [editor, fallbackMarkdown, safeContent]);

  // Set non-editable immediately — no useEffect needed, avoids
  // the flushSync-inside-lifecycle warning
  editor.isEditable = false;

  const theme = resolvedTheme === 'dark' ? 'dark' : 'light';

  return (
    <BlockNoteView
      editor={editor}
      editable={false}
      theme={theme}
      // No onChange — avoids flushSync / elementRenderer crash
    />
  );
}
