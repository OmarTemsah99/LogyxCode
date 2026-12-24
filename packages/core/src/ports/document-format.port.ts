export interface DocumentFormatPort {
  markdownToBlocks(markdown: string): Promise<unknown[]>;
  blocksToMarkdown(blocks: unknown[]): Promise<string>;
  extractDocumentMentions(blocks: unknown[]): string[];
  extractImageUrls(blocks: unknown): string[];
  sanitizeJson<T>(value: T): T;
}
