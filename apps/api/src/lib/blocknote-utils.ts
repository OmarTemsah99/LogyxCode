import { JSDOM } from 'jsdom';
import { BlockNoteEditor, type Block } from '@blocknote/core';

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

/**
 * Converts Markdown string to BlockNote blocks.
 */
export async function markdownToBlocks(markdown: string): Promise<Block[]> {
  setupDom();
  const editor = BlockNoteEditor.create();
  return editor.tryParseMarkdownToBlocks(markdown);
}

/**
 * Converts BlockNote blocks to Markdown string.
 */
export async function blocksToMarkdown(blocks: Block[]): Promise<string> {
  setupDom();
  const editor = BlockNoteEditor.create();
  return editor.blocksToMarkdownLossy(blocks);
}
