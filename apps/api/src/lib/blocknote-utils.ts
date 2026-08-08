import { JSDOM } from 'jsdom';
import { sanitizeJson } from './json-utils.js';
import {
  BlockNoteEditor,
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  createBlockSpec,
  createInlineContentSpec,
  defaultProps,
  type Block,
} from '@blocknote/core';

/**
 * Polyfill DOM for Node.js environment.
 * BlockNote expects a browser environment to parse Markdown/Blocks.
 */
function setupDom() {
  if (typeof window === 'undefined') {
    const dom = new JSDOM('');
    const { window: jsdomWindow } = dom;

    const props = [
      'window',
      'document',
      'navigator',
      'Node',
      'Element',
      'HTMLElement',
    ];

    props.forEach((prop) => {
      if (!global[prop] || prop === 'window' || prop === 'document') {
        Object.defineProperty(global, prop, {
          value: (jsdomWindow as any)[prop],
          writable: true,
          configurable: true,
        });
      }
    });
  }
}

// Define custom Info block schema to match frontend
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

// Define custom DocumentMention inline content to match frontend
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

/**
 * The unified schema used by both frontend and backend for consistent data conversion.
 */
const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    info: InfoBlock(),
  },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    documentMention: DocumentMention,
  },
});

export { sanitizeJson } from './json-utils.js';

/**
 * Converts Markdown string to BlockNote blocks.
 */
export async function markdownToBlocks(markdown: string): Promise<Block[]> {
  setupDom();
  const editor = BlockNoteEditor.create({ schema });

  const blocks = editor.tryParseMarkdownToBlocks(markdown);

  // Post-process blocks to identify custom patterns
  const processed = postProcessBlocks(blocks as unknown as any[]);
  return sanitizeJson(processed);
}

/**
 * Converts BlockNote blocks to Markdown string.
 */
export async function blocksToMarkdown(blocks: Block[]): Promise<string> {
  setupDom();
  const editor = BlockNoteEditor.create({ schema });

  // Pre-process blocks to handle custom blocks conversion to markdown
  const processedBlocks = preProcessBlocksForMarkdown(blocks);

  // Use a schema-compatible type for the conversion call
  return (editor as any).blocksToMarkdownLossy(processedBlocks);
}

/**
 * Identify patterns in text and convert them to custom blocks/inline content.
 */
function postProcessBlocks(blocks: any[]): any[] {
  if (!Array.isArray(blocks)) {
    return [];
  }
  return blocks.map((block) => {
    // 1. Handle Info Blocks (check if a paragraph or quote starts with [!type])
    if (
      (block.type === 'paragraph' || block.type === 'quote') &&
      Array.isArray(block.content) &&
      block.content.length > 0 &&
      block.content[0].type === 'text'
    ) {
      const firstText = (block.content[0] as { text: string }).text;
      const infoRegex = /^\s*\[!(info|tip|important|warning|danger)\]\s*(.*)/i;
      const match = firstText.match(infoRegex);

      if (match) {
        const type = match[1].toLowerCase();
        const title = match[2];

        // Create a new info block
        const remainingContent = [...(block.content as any[])];
        if (title) {
          remainingContent[0] = {
            ...(remainingContent[0] as any),
            text: title,
          };
        } else {
          remainingContent.shift();
        }

        return {
          id: block.id,
          type: 'info',
          props: {
            type,
            title: '',
            textColor: 'default',
            textAlignment: 'left',
            backgroundColor: 'default',
          },
          content: processInlineContent(remainingContent),
          children: block.children
            ? postProcessBlocks(block.children as any[])
            : undefined,
        };
      }
    }

    // 2. Handle Inline Mentions in any text content
    if ('content' in block && Array.isArray(block.content)) {
      block.content = processInlineContent(block.content as any[]);
    }

    if (block.children) {
      block.children = postProcessBlocks(block.children as any[]);
    }

    return block;
  });
}

function processInlineContent(content: any[]): any[] {
  const newContent: any[] = [];

  for (const item of content) {
    if (item.type === 'text') {
      const textContent = (item as { text: string }).text;
      const mentionRegex = /\[\[([^|\]]+)\|([^\]]+)\]\]/g;
      let lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = mentionRegex.exec(textContent)) !== null) {
        if (match.index > lastIndex) {
          newContent.push({
            type: 'text',
            text: textContent.substring(lastIndex, match.index),
            styles: (item as any).styles,
          });
        }

        newContent.push({
          type: 'documentMention',
          props: {
            documentId: match[1],
            documentName: match[2],
          },
        });

        lastIndex = mentionRegex.lastIndex;
      }

      if (lastIndex < textContent.length) {
        newContent.push({
          type: 'text',
          text: textContent.substring(lastIndex),
          styles: (item as any).styles,
        });
      }
    } else {
      newContent.push(item);
    }
  }

  return newContent;
}

/**
 * Prepare blocks for markdown conversion by injecting markdown-friendly text for custom blocks.
 */
function preProcessBlocksForMarkdown(blocks: Block[]): any[] {
  if (!Array.isArray(blocks)) {
    return [];
  }
  const cloned = JSON.parse(JSON.stringify(blocks));

  const transform = (bs: any[]): any[] => {
    if (!Array.isArray(bs)) return [];
    return bs.map((block) => {
      if (block.type === 'info') {
        const type = block.props.type || 'info';
        const title = block.props.title ? ` ${block.props.title}` : '';

        return {
          ...block,
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: `> [!${type}]${title}\n`,
              styles: { italic: true },
            },
            ...(block.content || []),
          ],
        };
      }

      if (block.content && Array.isArray(block.content)) {
        block.content = (block.content as any[]).map((item: any) => {
          if (item.type === 'documentMention') {
            return {
              type: 'text',
              text: `[[${item.props.documentId}|${item.props.documentName}]]`,
              styles: {},
            };
          }
          return item;
        });
      }

      if (block.children) {
        block.children = transform(block.children as any[]);
      }

      return block;
    });
  };

  return transform(cloned as any[]);
}

/**
 * Extract all unique document IDs mentioned in the blocks.
 */
export function extractDocumentMentions(blocks: any[]): string[] {
  if (!Array.isArray(blocks)) {
    return [];
  }
  const mentions = new Set<string>();

  const traverse = (bs: any[]) => {
    if (!Array.isArray(bs)) return;
    for (const block of bs) {
      if (block.content && Array.isArray(block.content)) {
        for (const item of block.content) {
          if (item.type === 'documentMention' && item.props?.documentId) {
            mentions.add(item.props.documentId as string);
          }
        }
      }
      if (block.children && Array.isArray(block.children)) {
        traverse(block.children as any[]);
      }
    }
  };

  traverse(blocks);
  return Array.from(mentions);
}
