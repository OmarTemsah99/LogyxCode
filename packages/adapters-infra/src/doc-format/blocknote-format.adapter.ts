import { JSDOM } from 'jsdom';
import {
  BlockNoteEditor,
  BlockNoteSchema,
  createBlockSpec,
  createInlineContentSpec,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  defaultProps,
} from '@blocknote/core';
import type { DocumentFormatPort } from '@logyx/core';
import {
  extractDocumentMentions as extractMentionsHelper,
  extractImageUrls as extractImageUrlsHelper,
  isRecord,
  sanitizeJson as sanitizeJsonHelper,
  splitInlineMentions,
} from './block-helpers.js';

const DOM_GLOBALS = [
  'window',
  'document',
  'navigator',
  'Node',
  'Element',
  'HTMLElement',
] as const;

const INFO_BLOCK_RE = /^\s*\[!(info|tip|important|warning|danger)\]\s*(.*)/i;

function setupDom(): void {
  if (typeof globalThis.window !== 'undefined') {
    return;
  }
  const dom = new JSDOM('');
  const jsdomWindow = dom.window as unknown as Record<string, unknown>;
  const target = globalThis as unknown as Record<string, unknown>;

  for (const prop of DOM_GLOBALS) {
    if (!target[prop] || prop === 'window' || prop === 'document') {
      Object.defineProperty(globalThis, prop, {
        value: jsdomWindow[prop],
        writable: true,
        configurable: true,
      });
    }
  }
}

const InfoBlock = createBlockSpec(
  {
    type: 'info' as const,
    propSchema: {
      ...defaultProps,
      type: {
        default: 'info',
        values: ['info', 'tip', 'important', 'warning', 'danger'],
      },
      title: {
        default: '',
      },
    },
    content: 'inline',
  },
  {
    render: () => {
      const dom = document.createElement('div');
      return { dom, contentDOM: dom };
    },
  },
);

const DocumentMention = createInlineContentSpec(
  {
    type: 'documentMention' as const,
    propSchema: {
      documentId: { default: '' },
      documentName: { default: 'Untitled' },
    },
    content: 'none',
  },
  {
    render: () => {
      const dom = document.createElement('span');
      return { dom };
    },
  },
);

const unifiedSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    info: InfoBlock(),
  },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    documentMention: DocumentMention,
  },
});

function processInlineContent(content: unknown[]): unknown[] {
  const next: unknown[] = [];
  for (const item of content) {
    if (!isRecord(item) || item.type !== 'text' || typeof item.text !== 'string') {
      next.push(item);
      continue;
    }
    const styles = isRecord(item.styles) ? item.styles : {};
    next.push(...splitInlineMentions(item.text, styles));
  }
  return next;
}

function maybeConvertInfoBlock(block: Record<string, unknown>): Record<string, unknown> | null {
  if (block.type !== 'paragraph' && block.type !== 'quote') {
    return null;
  }
  if (!Array.isArray(block.content) || block.content.length === 0) {
    return null;
  }
  const first = block.content[0];
  if (!isRecord(first) || first.type !== 'text' || typeof first.text !== 'string') {
    return null;
  }
  const match = first.text.match(INFO_BLOCK_RE);
  if (!match) {
    return null;
  }
  const infoType = (match[1] ?? 'info').toLowerCase();
  const title = match[2] ?? '';
  const remaining = [...block.content];
  if (title) {
    remaining[0] = { ...first, text: title };
  } else {
    remaining.shift();
  }
  return {
    id: block.id,
    type: 'info',
    props: {
      type: infoType,
      title: '',
      textColor: 'default',
      textAlignment: 'left',
      backgroundColor: 'default',
    },
    content: processInlineContent(remaining),
    children: Array.isArray(block.children)
      ? postProcessBlocks(block.children)
      : undefined,
  };
}

function postProcessBlocks(blocks: unknown[]): unknown[] {
  if (!Array.isArray(blocks)) {
    return [];
  }
  return blocks.map((raw) => {
    if (!isRecord(raw)) {
      return raw;
    }
    const infoBlock = maybeConvertInfoBlock(raw);
    if (infoBlock) {
      return infoBlock;
    }
    const block: Record<string, unknown> = { ...raw };
    if (Array.isArray(block.content)) {
      block.content = processInlineContent(block.content);
    }
    if (Array.isArray(block.children)) {
      block.children = postProcessBlocks(block.children);
    }
    return block;
  });
}

function preProcessInlineForMarkdown(content: unknown[]): unknown[] {
  return content.map((item) => {
    if (!isRecord(item) || item.type !== 'documentMention' || !isRecord(item.props)) {
      return item;
    }
    const documentId = typeof item.props.documentId === 'string' ? item.props.documentId : '';
    const documentName = typeof item.props.documentName === 'string' ? item.props.documentName : 'Untitled';
    return {
      type: 'text',
      text: `[[${documentId}|${documentName}]]`,
      styles: {},
    };
  });
}

function preProcessBlocksForMarkdown(blocks: unknown[]): unknown[] {
  if (!Array.isArray(blocks)) {
    return [];
  }
  const cloned: unknown = JSON.parse(JSON.stringify(blocks));
  if (!Array.isArray(cloned)) {
    return [];
  }
  return transformBlocksForMarkdown(cloned);
}

function transformBlocksForMarkdown(blocks: unknown[]): unknown[] {
  return blocks.map((raw) => {
    if (!isRecord(raw)) {
      return raw;
    }
    if (raw.type === 'info') {
      const props = isRecord(raw.props) ? raw.props : {};
      const infoType = typeof props.type === 'string' && props.type ? props.type : 'info';
      const title = typeof props.title === 'string' && props.title ? ` ${props.title}` : '';
      const existingContent = Array.isArray(raw.content)
        ? preProcessInlineForMarkdown(raw.content)
        : [];
      return {
        ...raw,
        type: 'paragraph',
        content: [
          { type: 'text', text: `> [!${infoType}]${title}\n`, styles: { italic: true } },
          ...existingContent,
        ],
        children: Array.isArray(raw.children)
          ? transformBlocksForMarkdown(raw.children)
          : undefined,
      };
    }

    const next: Record<string, unknown> = { ...raw };
    if (Array.isArray(next.content)) {
      next.content = preProcessInlineForMarkdown(next.content);
    }
    if (Array.isArray(next.children)) {
      next.children = transformBlocksForMarkdown(next.children);
    }
    return next;
  });
}

export class BlockNoteFormatAdapter implements DocumentFormatPort {
  public async markdownToBlocks(markdown: string): Promise<unknown[]> {
    setupDom();
    const editor = BlockNoteEditor.create({ schema: unifiedSchema });
    const blocks = editor.tryParseMarkdownToBlocks(markdown);
    return sanitizeJsonHelper(postProcessBlocks(blocks as unknown[]));
  }

  public async blocksToMarkdown(blocks: unknown[]): Promise<string> {
    setupDom();
    const editor = BlockNoteEditor.create({ schema: unifiedSchema });
    const processed = preProcessBlocksForMarkdown(blocks);
    type BlocksArg = Parameters<typeof editor.blocksToMarkdownLossy>[0];
    return editor.blocksToMarkdownLossy(processed as BlocksArg);
  }

  public extractDocumentMentions(blocks: unknown[]): string[] {
    return extractMentionsHelper(blocks);
  }

  public extractImageUrls(blocks: unknown): string[] {
    return extractImageUrlsHelper(blocks);
  }

  public sanitizeJson<T>(value: T): T {
    return sanitizeJsonHelper(value);
  }
}

export {
  extractMentionsHelper as extractDocumentMentions,
  extractImageUrlsHelper as extractImageUrls,
  sanitizeJsonHelper as sanitizeJson,
};
