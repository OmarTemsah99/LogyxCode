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
});
