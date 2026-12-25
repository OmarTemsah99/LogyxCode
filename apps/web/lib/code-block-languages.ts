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
  blocks: readonly T[],
): T[] {
  return blocks.map((block) => {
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
      nextChildren.some((child, idx) => child !== rawChildren[idx]);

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
