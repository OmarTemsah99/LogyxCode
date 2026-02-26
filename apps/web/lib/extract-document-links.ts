import { Block } from '@blocknote/core';

/**
 * @function extractDocumentLinks
 * @description Recursively scans a BlockNote block tree for `documentMention` nodes.
 * This is used to automatically identify outbound links from a document without
 * requiring separate manual input.
 *
 * @param {unknown[]} blocks - An array of Block objects to scan.
 * @returns {string[]} An array of unique document IDs extracted from mentions in the content.
 */
export function extractDocumentLinks(blocks: unknown[]): string[] {
  const links = new Set<string>();

  if (!Array.isArray(blocks)) {
    return [];
  }

  function walk(blocksToWalk: unknown[]) {
    if (!Array.isArray(blocksToWalk)) {
      return;
    }

    for (const b of blocksToWalk as Block[]) {
      if (typeof b !== 'object' || b === null) continue;
      const block = b as Record<string, unknown>;

      if (Array.isArray(block.content)) {
        for (const inlineNode of block.content) {
          if (
            inlineNode &&
            typeof inlineNode === 'object' &&
            'type' in inlineNode &&
            inlineNode.type === 'documentMention' &&
            'props' in inlineNode &&
            inlineNode.props &&
            typeof inlineNode.props === 'object' &&
            'documentId' in inlineNode.props
          ) {
            links.add(
              (inlineNode.props as Record<string, unknown>)
                .documentId as string,
            );
          }
        }
      }
      if (Array.isArray(block.children) && block.children.length > 0) {
        walk(block.children);
      }
    }
  }

  walk(blocks);
  return Array.from(links);
}
