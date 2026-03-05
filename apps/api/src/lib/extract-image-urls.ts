export function extractImageUrls(content: any): string[] {
  const urls = new Set<string>();

  function walk(blocks: any) {
    if (!blocks || !Array.isArray(blocks)) return;

    for (const block of blocks) {
      if (!block || typeof block !== 'object') continue;

      if (
        (block.type === 'image' ||
          block.type === 'video' ||
          block.type === 'file' ||
          block.type === 'audio') &&
        block.props &&
        block.props.url &&
        typeof block.props.url === 'string'
      ) {
        urls.add(block.props.url as string);
      }

      if (Array.isArray(block.children)) {
        walk(block.children);
      }
    }
  }

  walk(content);
  return Array.from(urls);
}
