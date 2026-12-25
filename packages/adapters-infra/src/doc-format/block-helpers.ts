export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const CODE_BLOCK_LANGUAGE_ALIASES: Record<string, string> = {
  text: 'text',
  txt: 'text',
  plain: 'text',
  plaintext: 'text',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  css: 'css',
  glsl: 'glsl',
  graphql: 'graphql',
  gql: 'graphql',
  haml: 'haml',
  html: 'html',
  java: 'java',
  javascript: 'javascript',
  js: 'javascript',
  json: 'json',
  jsonc: 'jsonc',
  jsonl: 'jsonl',
  jsx: 'jsx',
  julia: 'julia',
  jl: 'julia',
  less: 'less',
  markdown: 'markdown',
  md: 'markdown',
  mdx: 'mdx',
  php: 'php',
  postcss: 'postcss',
  pug: 'pug',
  jade: 'pug',
  python: 'python',
  py: 'python',
  r: 'r',
  regexp: 'regexp',
  regex: 'regexp',
  sass: 'sass',
  scss: 'scss',
  shellscript: 'shellscript',
  bash: 'shellscript',
  sh: 'shellscript',
  shell: 'shellscript',
  zsh: 'shellscript',
  sql: 'sql',
  svelte: 'svelte',
  typescript: 'typescript',
  ts: 'typescript',
  vue: 'vue',
  'vue-html': 'vue-html',
  wasm: 'wasm',
  wgsl: 'wgsl',
  xml: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  tsx: 'tsx',
  typescriptreact: 'tsx',
  haskell: 'haskell',
  hs: 'haskell',
  'c#': 'csharp',
  csharp: 'csharp',
  cs: 'csharp',
  latex: 'latex',
  lua: 'lua',
  mermaid: 'mermaid',
  mmd: 'mermaid',
  ruby: 'ruby',
  rb: 'ruby',
  rust: 'rust',
  rs: 'rust',
  scala: 'scala',
  swift: 'swift',
  kotlin: 'kotlin',
  kt: 'kotlin',
  kts: 'kotlin',
  'objective-c': 'objective-c',
  objc: 'objective-c',
};

/**
 * Normalizes a Markdown fence or codeBlock language tag to a canonical
 * `@blocknote/code-block` key, falling back to `'text'` for empty or unknown tags.
 */
export function normalizeCodeBlockLanguage(raw: unknown): string {
  if (typeof raw !== 'string') {
    return 'text';
  }
  const key = raw.trim().toLowerCase();
  if (!key) {
    return 'text';
  }
  return CODE_BLOCK_LANGUAGE_ALIASES[key] ?? 'text';
}

/**
 * Recursively sanitizes JSON input data so it can be persisted cleanly.
 * Converts `undefined` values inside arrays to `null` and omits `undefined` object properties.
 */
export function sanitizeJson<T>(value: T): T {
  if (value === undefined || value === null) {
    return value;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

const MEDIA_BLOCK_TYPES = new Set(['image', 'video', 'file', 'audio']);

/**
 * Extracts all unique document IDs referenced via `documentMention` inline nodes.
 */
export function extractDocumentMentions(blocks: unknown[]): string[] {
  if (!Array.isArray(blocks)) {
    return [];
  }
  const mentions = new Set<string>();

  const traverse = (items: unknown[]): void => {
    for (const block of items) {
      if (!isRecord(block)) {
        continue;
      }
      collectMentionsFromContent(block.content, mentions);
      if (Array.isArray(block.children)) {
        traverse(block.children);
      }
    }
  };

  traverse(blocks);
  return Array.from(mentions);
}

function collectMentionsFromContent(
  content: unknown,
  mentions: Set<string>,
): void {
  if (!Array.isArray(content)) {
    return;
  }
  for (const item of content) {
    if (!isRecord(item) || item.type !== 'documentMention' || !isRecord(item.props)) {
      continue;
    }
    const documentId = item.props.documentId;
    if (typeof documentId === 'string' && documentId.length > 0) {
      mentions.add(documentId);
    }
  }
}

/**
 * Extracts all unique media URLs (`image`, `video`, `file`, `audio` blocks) recursively.
 */
export function extractImageUrls(content: unknown): string[] {
  const urls = new Set<string>();

  const walk = (blocks: unknown): void => {
    if (!Array.isArray(blocks)) {
      return;
    }
    for (const block of blocks) {
      if (!isRecord(block)) {
        continue;
      }
      const url = extractMediaBlockUrl(block);
      if (url) {
        urls.add(url);
      }
      if (Array.isArray(block.children)) {
        walk(block.children);
      }
    }
  };

  walk(content);
  return Array.from(urls);
}

function extractMediaBlockUrl(block: Record<string, unknown>): string | null {
  if (typeof block.type !== 'string' || !MEDIA_BLOCK_TYPES.has(block.type)) {
    return null;
  }
  if (!isRecord(block.props)) {
    return null;
  }
  const url = block.props.url;
  return typeof url === 'string' && url.length > 0 ? url : null;
}

export function splitInlineMentions(
  text: string,
  styles: Record<string, unknown> = {},
): Array<Record<string, unknown>> {
  const mentionRegex = /\[\[([^|\]]+)\|([^\]]+)\]\]/g;
  const result: Array<Record<string, unknown>> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mentionRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result.push({
        type: 'text',
        text: text.substring(lastIndex, match.index),
        styles,
      });
    }
    result.push({
      type: 'documentMention',
      props: {
        documentId: match[1] ?? '',
        documentName: match[2] ?? 'Untitled',
      },
    });
    lastIndex = mentionRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    result.push({
      type: 'text',
      text: text.substring(lastIndex),
      styles,
    });
  }

  return result;
}
