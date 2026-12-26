import type { PartialBlock } from '@blocknote/core';

jest.mock('@blocknote/code-block', () => ({
  codeBlockOptions: {
    defaultLanguage: 'javascript',
    supportedLanguages: {
      text: { name: 'Plain Text', aliases: ['text', 'txt', 'plain'] },
      graphql: { name: 'GraphQL', aliases: ['graphql', 'gql'] },
      javascript: { name: 'JavaScript', aliases: ['javascript', 'js'] },
      markdown: { name: 'Markdown', aliases: ['markdown', 'md'] },
      python: { name: 'Python', aliases: ['python', 'py'] },
      shellscript: {
        name: 'Shell',
        aliases: ['shellscript', 'bash', 'sh', 'shell', 'zsh'],
      },
      typescript: { name: 'TypeScript', aliases: ['typescript', 'ts'] },
      yaml: { name: 'YAML', aliases: ['yaml', 'yml'] },
    },
  },
}));

import {
  normalizeCodeBlockLanguage,
  parseInitialEditorContent,
  sanitizeCodeBlockLanguages,
} from './code-block-languages';

describe('code-block-languages', () => {
  it('maps shell, language aliases, and case variants to canonical BlockNote keys', () => {
    expect(normalizeCodeBlockLanguage('bash')).toBe('shellscript');
    expect(normalizeCodeBlockLanguage('BASH')).toBe('shellscript');
    expect(normalizeCodeBlockLanguage('sh')).toBe('shellscript');
    expect(normalizeCodeBlockLanguage('zsh')).toBe('shellscript');
    expect(normalizeCodeBlockLanguage('ts')).toBe('typescript');
    expect(normalizeCodeBlockLanguage('js')).toBe('javascript');
    expect(normalizeCodeBlockLanguage('py')).toBe('python');
    expect(normalizeCodeBlockLanguage('md')).toBe('markdown');
    expect(normalizeCodeBlockLanguage('yml')).toBe('yaml');
    expect(normalizeCodeBlockLanguage('graphql')).toBe('graphql');
  });

  it('falls back empty, non-string, and unsupported languages to text', () => {
    expect(normalizeCodeBlockLanguage('')).toBe('text');
    expect(normalizeCodeBlockLanguage('   ')).toBe('text');
    expect(normalizeCodeBlockLanguage(undefined)).toBe('text');
    expect(normalizeCodeBlockLanguage('plaintext')).toBe('text');
    expect(normalizeCodeBlockLanguage('nonexistent-lang')).toBe('text');
  });

  it('recursively sanitizes nested codeBlocks without mutating the input array or objects', () => {
    const childCodeBlock: PartialBlock = {
      type: 'codeBlock',
      props: { language: 'bash' },
      content: [],
      children: [],
    };
    const rootParagraph: PartialBlock = {
      type: 'paragraph',
      content: [],
      children: [childCodeBlock],
    };
    const unknownCodeBlock: PartialBlock = {
      type: 'codeBlock',
      props: { language: 'unknownlang' },
      content: [],
      children: [],
    };
    const input = Object.freeze([
      Object.freeze(rootParagraph),
      Object.freeze(unknownCodeBlock),
    ]) as PartialBlock[];

    const sanitized = sanitizeCodeBlockLanguages(input);

    expect(
      (sanitized[0]?.children?.[0] as { props: { language: string } }).props
        .language,
    ).toBe('shellscript');
    expect(
      (sanitized[1] as { props: { language: string } }).props.language,
    ).toBe('text');
    // Original frozen blocks remain untouched
    expect(
      (childCodeBlock.props as { language: string }).language,
    ).toBe('bash');
    expect(
      (unknownCodeBlock.props as { language: string }).language,
    ).toBe('unknownlang');
  });

  it('returns an empty array for non-array inputs and drops null/non-object items', () => {
    expect(sanitizeCodeBlockLanguages('# Markdown string')).toEqual([]);
    expect(sanitizeCodeBlockLanguages(null)).toEqual([]);
    expect(sanitizeCodeBlockLanguages(undefined)).toEqual([]);
    expect(sanitizeCodeBlockLanguages({ type: 'paragraph' })).toEqual([]);

    const mixed = [
      null,
      'str',
      {
        type: 'paragraph',
        content: [],
        children: [null, { type: 'codeBlock', props: { language: 'ts' } }],
      },
    ];
    const sanitized = sanitizeCodeBlockLanguages(mixed);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0]?.children).toHaveLength(1);
    expect(
      (sanitized[0]?.children?.[0] as { props: { language: string } }).props
        .language,
    ).toBe('typescript');
  });

  describe('parseInitialEditorContent', () => {
    it('sanitizes non-empty block arrays and ignores rawContent', () => {
      const result = parseInitialEditorContent(
        [{ type: 'codeBlock', props: { language: 'bash' }, content: [] }],
        '# Fallback',
      );
      expect(result.fallbackMarkdown).toBeUndefined();
      expect(
        (result.blocks?.[0] as { props: { language: string } }).props.language,
      ).toBe('shellscript');
    });

    it('falls back to rawContent for empty arrays and non-string/non-array content', () => {
      expect(parseInitialEditorContent([], '# Hello')).toEqual({
        blocks: undefined,
        fallbackMarkdown: '# Hello',
      });
      expect(parseInitialEditorContent({}, '# From raw')).toEqual({
        blocks: undefined,
        fallbackMarkdown: '# From raw',
      });
      expect(parseInitialEditorContent(null, '# Null fallback')).toEqual({
        blocks: undefined,
        fallbackMarkdown: '# Null fallback',
      });
      expect(parseInitialEditorContent(undefined, '   ')).toEqual({
        blocks: undefined,
        fallbackMarkdown: undefined,
      });
    });

    it('parses JSON array string content and sanitizes code blocks', () => {
      const json = JSON.stringify([
        { type: 'codeBlock', props: { language: 'py' }, content: [] },
      ]);
      const result = parseInitialEditorContent(json, '# Unused');
      expect(result.fallbackMarkdown).toBeUndefined();
      expect(
        (result.blocks?.[0] as { props: { language: string } }).props.language,
      ).toBe('python');
    });

    it('treats markdown string and invalid bracket-prefixed JSON as fallbackMarkdown', () => {
      expect(parseInitialEditorContent('# Title\n\nBody', null)).toEqual({
        blocks: undefined,
        fallbackMarkdown: '# Title\n\nBody',
      });
      expect(parseInitialEditorContent('[not valid json', null)).toEqual({
        blocks: undefined,
        fallbackMarkdown: '[not valid json',
      });
      expect(parseInitialEditorContent('[]', '# Raw fallback')).toEqual({
        blocks: undefined,
        fallbackMarkdown: '# Raw fallback',
      });
      expect(parseInitialEditorContent('   ', '# Raw fallback')).toEqual({
        blocks: undefined,
        fallbackMarkdown: '# Raw fallback',
      });
    });
  });
});
