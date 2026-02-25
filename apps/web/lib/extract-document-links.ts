import { Block } from '@blocknote/core';

export function extractDocumentLinks(blocks: unknown[]): string[] {
  const links = new Set<string>();

  function walk(blocksToWalk: unknown[]) {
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
