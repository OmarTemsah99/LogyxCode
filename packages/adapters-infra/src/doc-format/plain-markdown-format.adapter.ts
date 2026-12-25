import type { DocumentFormatPort } from '@logyx/core';
import {
  extractDocumentMentions as extractMentionsHelper,
  extractImageUrls as extractImageUrlsHelper,
  isRecord,
  normalizeCodeBlockLanguage,
  sanitizeJson as sanitizeJsonHelper,
  splitInlineMentions,
} from './block-helpers.js';

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const IMAGE_RE = /^!\[([^\]]*)\]\(([^)]+)\)$/;
const INFO_RE = /^(?:>\s*)?\[!(info|tip|important|warning|danger)\]\s*(.*)$/i;
const FENCE_RE = /^```(.*)$/;

interface ParsedBlock {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content?: Array<Record<string, unknown>>;
  children: ParsedBlock[];
}

function parseMarkdownLine(
  line: string,
  id: string,
): ParsedBlock {
  const heading = line.match(HEADING_RE);
  if (heading) {
    return {
      id,
      type: 'heading',
      props: { level: (heading[1] ?? '#').length },
      content: splitInlineMentions(heading[2] ?? ''),
      children: [],
    };
  }

  const image = line.match(IMAGE_RE);
  if (image) {
    return {
      id,
      type: 'image',
      props: { caption: image[1] ?? '', url: image[2] ?? '' },
      children: [],
    };
  }

  const info = line.match(INFO_RE);
  if (info) {
    return {
      id,
      type: 'info',
      props: { type: (info[1] ?? 'info').toLowerCase(), title: '' },
      content: splitInlineMentions(info[2] ?? ''),
      children: [],
    };
  }

  return {
    id,
    type: 'paragraph',
    props: {},
    content: splitInlineMentions(line),
    children: [],
  };
}

function inlineToMarkdown(content: unknown): string {
  if (!Array.isArray(content)) {
    return '';
  }
  const parts: string[] = [];
  for (const item of content) {
    if (!isRecord(item)) {
      continue;
    }
    if (item.type === 'text' && typeof item.text === 'string') {
      parts.push(item.text);
    } else if (item.type === 'documentMention' && isRecord(item.props)) {
      const documentId = typeof item.props.documentId === 'string' ? item.props.documentId : '';
      const documentName = typeof item.props.documentName === 'string' ? item.props.documentName : 'Untitled';
      parts.push(`[[${documentId}|${documentName}]]`);
    }
  }
  return parts.join('');
}

function serializeBlock(block: unknown): string | null {
  if (!isRecord(block) || typeof block.type !== 'string') {
    return null;
  }
  const props = isRecord(block.props) ? block.props : {};
  const text = inlineToMarkdown(block.content);

  if (block.type === 'heading') {
    const rawLevel = typeof props.level === 'number' ? props.level : 1;
    const level = Math.min(6, Math.max(1, Math.trunc(rawLevel)));
    return `${'#'.repeat(level)} ${text}`;
  }
  if (block.type === 'codeBlock') {
    const language = typeof props.language === 'string' ? props.language : '';
    return `\`\`\`${language}\n${text}\n\`\`\``;
  }
  if (block.type === 'info') {
    const infoType = typeof props.type === 'string' && props.type ? props.type : 'info';
    const title = typeof props.title === 'string' && props.title ? `${props.title} ` : '';
    return `> [!${infoType}] ${title}${text}`.trimEnd();
  }
  if (block.type === 'image') {
    const caption = typeof props.caption === 'string' ? props.caption : '';
    const url = typeof props.url === 'string' ? props.url : '';
    return `![${caption}](${url})`;
  }
  return text;
}

function serializeBlocksRecursive(blocks: unknown[], depth: number): string[] {
  const indent = '  '.repeat(depth);
  const lines: string[] = [];

  for (const block of blocks) {
    const serialized = serializeBlock(block);
    if (serialized !== null) {
      lines.push(
        serialized
          .split('\n')
          .map((line) => `${indent}${line}`)
          .join('\n'),
      );
    }
    if (isRecord(block) && Array.isArray(block.children) && block.children.length > 0) {
      lines.push(...serializeBlocksRecursive(block.children, depth + 1));
    }
  }
  return lines;
}

export class PlainMarkdownFormatAdapter implements DocumentFormatPort {
  public async markdownToBlocks(markdown: string): Promise<unknown[]> {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const blocks: ParsedBlock[] = [];
    let index = 0;

    while (index < lines.length) {
      const line = lines[index] ?? '';
      const fence = line.match(FENCE_RE);
      if (fence) {
        const language = normalizeCodeBlockLanguage(fence[1] ?? '');
        const codeLines: string[] = [];
        index += 1;
        while (index < lines.length && !(lines[index] ?? '').match(FENCE_RE)) {
          codeLines.push(lines[index] ?? '');
          index += 1;
        }
        index += 1;
        blocks.push({
          id: `blk-${blocks.length + 1}`,
          type: 'codeBlock',
          props: { language },
          content: [{ type: 'text', text: codeLines.join('\n'), styles: {} }],
          children: [],
        });
        continue;
      }

      if (line.trim().length > 0) {
        blocks.push(parseMarkdownLine(line.trim(), `blk-${blocks.length + 1}`));
      }
      index += 1;
    }

    return sanitizeJsonHelper(blocks);
  }

  public async blocksToMarkdown(blocks: unknown[]): Promise<string> {
    if (!Array.isArray(blocks)) {
      return '';
    }
    return serializeBlocksRecursive(blocks, 0).join('\n\n');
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
