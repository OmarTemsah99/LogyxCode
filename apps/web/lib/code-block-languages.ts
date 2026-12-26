import { codeBlockOptions } from '@blocknote/code-block';
import type { PartialBlock } from '@blocknote/core';

type SupportedLanguageConfig = {
  readonly name: string;
  readonly aliases?: readonly string[];
};

const FALLBACK_CODE_LANGUAGE =
  'text' in (codeBlockOptions.supportedLanguages ?? {})
    ? 'text'
    : (codeBlockOptions.defaultLanguage ?? 'text');

const SUPPORTED_LANGUAGE_LOOKUP: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  const supported = (codeBlockOptions.supportedLanguages ?? {}) as Record<
    string,
    SupportedLanguageConfig
  >;

  for (const [canonical, config] of Object.entries(supported)) {
    map.set(canonical.toLowerCase(), canonical);
    if (Array.isArray(config.aliases)) {
      for (const alias of config.aliases) {
        map.set(alias.toLowerCase(), canonical);
      }
    }
  }

  // Common extra plain-text aliases so fenced plain blocks stay readable.
  if (map.has('text')) {
    map.set('plaintext', 'text');
    map.set('plain', 'text');
    map.set('txt', 'text');
  }

  return map;
})();

/**
 * Resolves a code block's `language` prop to a canonical key accepted by
 * `@blocknote/code-block`'s `supportedLanguages` map. Unknown or empty values
 * safely fall back to `'text'` so BlockNote never throws during render.
 */
export function normalizeCodeBlockLanguage(language: unknown): string {
  if (typeof language !== 'string') {
    return FALLBACK_CODE_LANGUAGE;
  }
  const normalized = language.trim().toLowerCase();
  if (!normalized) {
    return FALLBACK_CODE_LANGUAGE;
  }
  return SUPPORTED_LANGUAGE_LOOKUP.get(normalized) ?? FALLBACK_CODE_LANGUAGE;
}

/**
 * Recursively clones and normalizes `codeBlock.props.language` across a
 * BlockNote block tree without mutating frozen Apollo cache objects.
 */
export function sanitizeCodeBlockLanguages<T extends PartialBlock>(
  blocks: readonly T[] | unknown,
): T[] {
  if (!Array.isArray(blocks)) {
    return [];
  }

  return blocks
    .filter((block): block is T => block !== null && typeof block === 'object')
    .map((block) => {
      const rawProps =
        block.props && typeof block.props === 'object'
          ? (block.props as Record<string, unknown>)
          : undefined;
      const isCodeBlock = block.type === 'codeBlock';
      const nextLanguage = isCodeBlock
        ? normalizeCodeBlockLanguage(rawProps?.language)
        : undefined;
      const needsPropUpdate =
        isCodeBlock && rawProps?.language !== nextLanguage;

      const rawChildren = Array.isArray(block.children)
        ? (block.children as PartialBlock[])
        : undefined;
      const nextChildren =
        rawChildren && rawChildren.length > 0
          ? sanitizeCodeBlockLanguages(rawChildren)
          : undefined;
      const childrenChanged =
        nextChildren !== undefined &&
        rawChildren !== undefined &&
        (nextChildren.length !== rawChildren.length ||
          nextChildren.some((child, idx) => child !== rawChildren[idx]));

      if (!needsPropUpdate && !childrenChanged) {
        return block;
      }

      return {
        ...block,
        ...(needsPropUpdate
          ? {
              props: {
                ...rawProps,
                language: nextLanguage,
              },
            }
          : {}),
        ...(childrenChanged ? { children: nextChildren } : {}),
      } as T;
    });
}

export interface ParsedInitialEditorContent {
  blocks: PartialBlock[] | undefined;
  fallbackMarkdown: string | undefined;
}

/**
 * Safely normalizes persisted editor `content` (BlockNote JSON array, JSON
 * string, markdown string, or non-array value) with optional `rawContent`
 * markdown fallback so editors never throw on `blocks.map`.
 */
export function parseInitialEditorContent(
  content: unknown,
  rawContent?: string | null,
): ParsedInitialEditorContent {
  const normalizedRaw =
    typeof rawContent === 'string' && rawContent.trim().length > 0
      ? rawContent
      : undefined;

  if (Array.isArray(content)) {
    const sanitized = sanitizeCodeBlockLanguages(content as PartialBlock[]);
    if (sanitized.length > 0) {
      return { blocks: sanitized, fallbackMarkdown: undefined };
    }
    return { blocks: undefined, fallbackMarkdown: normalizedRaw };
  }

  if (typeof content === 'string') {
    const trimmed = content.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          const sanitized = sanitizeCodeBlockLanguages(
            parsed as PartialBlock[],
          );
          if (sanitized.length > 0) {
            return { blocks: sanitized, fallbackMarkdown: undefined };
          }
          return { blocks: undefined, fallbackMarkdown: normalizedRaw };
        }
      } catch {
        // Invalid JSON falls through to markdown fallback below.
      }
    }
    if (trimmed.length > 0) {
      return { blocks: undefined, fallbackMarkdown: content };
    }
    return { blocks: undefined, fallbackMarkdown: normalizedRaw };
  }

  return { blocks: undefined, fallbackMarkdown: normalizedRaw };
}
