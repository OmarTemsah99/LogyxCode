import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { PlainMarkdownFormatAdapter } from '../doc-format/plain-markdown.js';

describe('PlainMarkdownFormatAdapter', () => {
  const adapter = new PlainMarkdownFormatAdapter();

  it('parses headings, callouts, code blocks, images, and mentions without JSDOM or BlockNote', async () => {
    const markdown = [
      '# Architecture Notes',
      '',
      'See [[doc-1|Core Spec]] and [[doc-2|Sync Plan]].',
      '',
      '> [!warning] Keep contracts stable',
      '',
      '```ts',
      'export const answer = 42;',
      '```',
      '',
      '![Diagram](https://cdn.example.test/arch.png)',
    ].join('\n');

    const blocks = await adapter.markdownToBlocks(markdown);
    expect(blocks).toHaveLength(5);
    expect(adapter.extractDocumentMentions(blocks)).toEqual(['doc-1', 'doc-2']);
    expect(adapter.extractImageUrls(blocks)).toEqual(['https://cdn.example.test/arch.png']);

    const roundTrip = await adapter.blocksToMarkdown(blocks);
    expect(roundTrip).toContain('# Architecture Notes');
    expect(roundTrip).toContain('[[doc-1|Core Spec]]');
    expect(roundTrip).toContain('> [!warning] Keep contracts stable');
    expect(roundTrip).toContain('```typescript\nexport const answer = 42;\n```');
    expect(roundTrip).toContain('![Diagram](https://cdn.example.test/arch.png)');
  });

  it('normalizes code fence language aliases and falls back unknown or empty tags to text', async () => {
    const markdown = [
      '```bash',
      'pnpm test',
      '```',
      '',
      '```ts',
      'const x = 1;',
      '```',
      '',
      '```',
      'plain',
      '```',
      '',
      '```unknownlang',
      'mystery',
      '```',
    ].join('\n');

    const blocks = (await adapter.markdownToBlocks(markdown)) as Array<{
      type: string;
      props: { language: string };
    }>;
    expect(blocks.map((b) => b.props.language)).toEqual([
      'shellscript',
      'typescript',
      'text',
      'text',
    ]);
  });

  it('extracts mentions and media URLs recursively and sanitizes JSON values', () => {
    const nested = [
      {
        type: 'paragraph',
        content: [
          { type: 'documentMention', props: { documentId: 'root-doc', documentName: 'Root' } },
        ],
        children: [
          {
            type: 'video',
            props: { url: 'https://cdn.example.test/demo.mp4' },
            children: [
              {
                type: 'paragraph',
                content: [
                  { type: 'documentMention', props: { documentId: 'child-doc', documentName: 'Child' } },
                  { type: 'documentMention', props: { documentId: 'root-doc', documentName: 'Root' } },
                ],
              },
            ],
          },
        ],
      },
    ];

    expect(adapter.extractDocumentMentions(nested)).toEqual(['root-doc', 'child-doc']);
    expect(adapter.extractImageUrls(nested)).toEqual(['https://cdn.example.test/demo.mp4']);
    expect(adapter.sanitizeJson({ a: 1, b: undefined, arr: [1, undefined, 3] })).toEqual({
      a: 1,
      arr: [1, null, 3],
    });
    expect(adapter.sanitizeJson(undefined)).toBeUndefined();
    expect(adapter.sanitizeJson(null)).toBeNull();
  });

  it('has zero dependency on jsdom or @blocknote/core', async () => {
    const sourcePath = path.resolve(
      process.cwd(),
      'src/doc-format/plain-markdown-format.adapter.ts',
    );
    const source = await readFile(sourcePath, 'utf8');
    expect(source).not.toContain('jsdom');
    expect(source).not.toContain('@blocknote/core');
  });
});
