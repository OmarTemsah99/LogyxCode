export interface DocsNavItem {
  readonly title: string;
  readonly href: string;
}

export interface DocsNavGroup {
  readonly id: string;
  readonly title: string;
  readonly items: readonly DocsNavItem[];
}

export interface DocsPageMeta {
  readonly href: string;
  readonly title: string;
  readonly description: string;
}

export interface DocsSearchItem {
  readonly id: string;
  readonly title: string;
  readonly group: string;
  readonly href: string;
  readonly description: string;
  readonly keywords: readonly string[];
}

export const DOCS_NAV_GROUPS: readonly DocsNavGroup[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    items: [
      { title: 'Introduction', href: '/docs' },
      { title: 'Desktop App & Local-First', href: '/docs/desktop' },
      { title: 'Editor Cheat Sheet', href: '/docs#cheat-sheet' },
    ],
  },
  {
    id: 'guides',
    title: 'Guides',
    items: [
      { title: 'Plugins & Marketplace', href: '/docs/plugins' },
      { title: 'MCP Server Integration', href: '/docs/mcp' },
    ],
  },
  {
    id: 'security-trust',
    title: 'Security & Trust',
    items: [
      {
        title: '3-Tier Verification Policy',
        href: '/docs/plugins#verification-policy',
      },
      {
        title: 'Submit to Marketplace',
        href: '/docs/plugins#submit-marketplace',
      },
    ],
  },
] as const;

export const DOCS_PAGES: readonly DocsPageMeta[] = [
  {
    href: '/docs',
    title: 'Introduction',
    description:
      'Overview of LogyxCode Web & Desktop, editor shortcuts, and next steps.',
  },
  {
    href: '/docs/desktop',
    title: 'Desktop App & Local-First',
    description:
      'SQLite .logyx/ storage, custom directory, Markdown vault mirror, sync modes, and local MCP.',
  },
  {
    href: '/docs/plugins',
    title: 'Plugins & Marketplace',
    description:
      'Manifest and SDK templates, UI slots, PluginUiView, 30 capabilities, and trust tiers.',
  },
  {
    href: '/docs/mcp',
    title: 'MCP Server Integration',
    description:
      'Connect Claude Desktop, Cursor, Claude Code, Antigravity, and Codex over SSE or stdio.',
  },
] as const;

export const DOCS_SEARCH_ITEMS: readonly DocsSearchItem[] = [
  {
    id: 'page-docs',
    title: 'Introduction',
    group: 'Pages',
    href: '/docs',
    description: 'Overview of LogyxCode Web and Desktop documentation.',
    keywords: ['home', 'overview', 'getting started', 'logyxcode', 'intro'],
  },
  {
    id: 'page-desktop',
    title: 'Desktop App & Local-First',
    group: 'Pages',
    href: '/docs/desktop',
    description:
      'Local SQLite storage, custom directory, Markdown vault mirror, and LAN sync.',
    keywords: ['desktop', 'offline', 'tauri', 'local-first', 'sqlite', 'vault'],
  },
  {
    id: 'page-plugins',
    title: 'Plugins & Marketplace',
    group: 'Pages',
    href: '/docs/plugins',
    description:
      'Build capability-guarded ESM plugins with native UI slots and PluginUiView.',
    keywords: ['plugins', 'sdk', 'marketplace', 'extensions', 'esm', 'manifest'],
  },
  {
    id: 'page-mcp',
    title: 'MCP Server Integration',
    group: 'Pages',
    href: '/docs/mcp',
    description:
      'Connect AI coding agents using the 51-tool Model Context Protocol server.',
    keywords: ['mcp', 'ai', 'agents', 'sse', 'stdio', 'api key', 'lyx_live'],
  },
  {
    id: 'page-download',
    title: 'Download Desktop App',
    group: 'Pages',
    href: '/download',
    description:
      'Download LogyxCode Desktop for macOS (Apple Silicon & Intel), Windows, and Linux.',
    keywords: ['download', 'installer', 'dmg', 'exe', 'msi', 'appimage', 'deb', 'linux', 'windows', 'macos'],
  },
  {
    id: 'sec-what-is-logyxcode',
    title: 'What is LogyxCode?',
    group: 'Getting Started',
    href: '/docs#what-is-logyxcode',
    description:
      'Connected engineering workspace uniting RFCs, canvases, Kanban, and MCP.',
    keywords: ['blocknote', 'thoughts board', 'kanban', 'knowledge graph'],
  },
  {
    id: 'sec-web-vs-desktop',
    title: 'Web App vs. Desktop App',
    group: 'Getting Started',
    href: '/docs#web-vs-desktop',
    description: 'Compare cloud collaboration and offline local-first storage.',
    keywords: ['comparison', 'cloud', 'offline', 'sync', 'sqlite'],
  },
  {
    id: 'sec-cheat-sheet',
    title: 'Editor, Command Palette & Ticket Shortcuts',
    group: 'Getting Started',
    href: '/docs#cheat-sheet',
    description: 'Shortcuts for BlockNote, Command Palette filters (>, #, @, *, !), and tickets.',
    keywords: ['shortcuts', 'markdown', 'slash', 'wiki link', 'command palette', 'kanban', 'ticket'],
  },
  {
    id: 'sec-storage-layout',
    title: 'Internal .logyx/ Storage Layout',
    group: 'Desktop',
    href: '/docs/desktop#storage-layout',
    description: 'SQLite WAL database, blobs/, and plugins/ directory layout.',
    keywords: ['sqlite', 'wal', 'blobs', 'directory', 'storage', '.logyx'],
  },
  {
    id: 'sec-custom-directory',
    title: 'Custom Storage Directory',
    group: 'Desktop',
    href: '/docs/desktop#custom-directory',
    description: 'Move your workspace folder atomically to any local drive.',
    keywords: ['folder', 'location', 'reset', 'external drive', 'move'],
  },
  {
    id: 'sec-markdown-mirror',
    title: 'Obsidian-Style Markdown Vault Mirror',
    group: 'Desktop',
    href: '/docs/desktop#markdown-mirror',
    description: 'Opt-in two-way mirror for Obsidian, VS Code, and Finder.',
    keywords: ['obsidian', 'markdown', 'mirror', 'assets', 'plaintext', 'sync'],
  },
  {
    id: 'sec-sync-modes',
    title: 'Cloud, Self-Hosted & LAN Sync',
    group: 'Desktop',
    href: '/docs/desktop#sync-modes',
    description: 'Link workspaces with OAuth API keys stored in OS Keychain.',
    keywords: ['cloud', 'self-hosted', 'lan', 'oauth', 'keychain', 'lyx_live'],
  },
  {
    id: 'sec-local-mcp',
    title: 'Built-in Local MCP Server',
    group: 'Desktop',
    href: '/docs/desktop#local-mcp',
    description: 'Loopback MCP on http://127.0.0.1:47321/mcp with lyx_local_.',
    keywords: ['47321', '127.0.0.1', 'loopback', 'lyx_local', 'desktop mcp'],
  },
  {
    id: 'sec-desktop-auto-updates',
    title: 'Signed In-App Auto-Updates',
    group: 'Desktop',
    href: '/docs/desktop#auto-updates',
    description: 'Minisign-verified GitHub Releases updates and startup checks.',
    keywords: ['update', 'updater', 'auto-update', 'latest.json', 'minisign', 'release'],
  },
  {
    id: 'sec-desktop-attachments',
    title: 'App-Wide Attachments & Sandboxed Previewer',
    group: 'Desktop',
    href: '/docs/desktop#attachments',
    description: 'Images, video, audio, PDF, sandboxed HTML, text/JSON, and .url links.',
    keywords: ['attachment', 'preview', 'pdf', 'video', 'html', 'sandbox', 'drag and drop'],
  },
  {
    id: 'sec-plugin-quickstart',
    title: 'Plugin Quick-Start Templates',
    group: 'Guides',
    href: '/docs/plugins#quickstart',
    description: 'Copyable manifest.json and defineLogyxPlugin entry.js templates.',
    keywords: ['manifest.json', 'entry.js', 'defineLogyxPlugin', 'template'],
  },
  {
    id: 'sec-ui-slots',
    title: 'Workspace UI Slots',
    group: 'Guides',
    href: '/docs/plugins#ui-slots',
    description: 'kanban-header, workspace-header, document-toolbar, command-palette.',
    keywords: ['slots', 'uiContributions', 'toolbar', 'command palette'],
  },
  {
    id: 'sec-plugin-ui-view',
    title: 'PluginUiView Payload Schema',
    group: 'Guides',
    href: '/docs/plugins#plugin-ui-view',
    description: 'Structured logyx.ui.view.v1 metrics, markdown, items, and actions.',
    keywords: ['logyx.ui.view.v1', 'metrics', 'items', 'actions', 'openDocumentId'],
  },
  {
    id: 'sec-capabilities',
    title: 'Capability Risk Overview (30 Total)',
    group: 'Guides',
    href: '/docs/plugins#capabilities',
    description: 'Low, Medium, and High risk CapabilityGuard permissions.',
    keywords: ['permissions', 'CapabilityGuard', 'risk', 'security', 'storage'],
  },
  {
    id: 'sec-local-sideloading',
    title: 'Local Folder Sideloading',
    group: 'Guides',
    href: '/docs/plugins#local-sideloading',
    description: 'Load local ESM plugin bundles directly in Desktop Settings.',
    keywords: ['sideload', 'folder', 'symlink', 'size limit', 'install'],
  },
  {
    id: 'sec-submit-marketplace',
    title: 'Submit to the Marketplace',
    group: 'Security & Trust',
    href: '/docs/plugins#submit-marketplace',
    description: 'Three-step release checklist for Marketplace review.',
    keywords: ['submit', 'publish', 'release', 'sha-256', 'review'],
  },
  {
    id: 'sec-verification-policy',
    title: '3-Tier Trust & Verification Policy',
    group: 'Security & Trust',
    href: '/docs/plugins#verification-policy',
    description: 'verified, unverified, and unsafe enforcement and review checklist.',
    keywords: ['verified', 'unverified', 'unsafe', 'advisory', 'sha-256', 'audit'],
  },
  {
    id: 'sec-mcp-prerequisites',
    title: 'MCP Prerequisites & API Key',
    group: 'Guides',
    href: '/docs/mcp#prerequisites',
    description: 'Generate a Bearer lyx_live_ API key before connecting clients.',
    keywords: ['bearer', 'token', 'profile', 'authorization', 'lyx_live'],
  },
  {
    id: 'sec-mcp-clients',
    title: 'Connect AI Clients (Claude, Cursor, Antigravity, Codex)',
    group: 'Guides',
    href: '/docs/mcp#client-setup',
    description: 'Copyable JSON and CLI snippets for five MCP clients.',
    keywords: ['claude desktop', 'claude code', 'cursor', 'antigravity', 'codex'],
  },
  {
    id: 'sec-mcp-local-dev',
    title: 'MCP Local Development & Self-Hosting',
    group: 'Guides',
    href: '/docs/mcp#local-development',
    description: 'Run apps/mcp/dist/index.js over stdio against localhost:8000.',
    keywords: ['stdio', 'localhost', 'windows', 'macos', 'linux', 'self-host'],
  },
  {
    id: 'sec-mcp-troubleshooting',
    title: 'MCP Common Issues & Troubleshooting',
    group: 'Guides',
    href: '/docs/mcp#troubleshooting',
    description: 'Fix Unauthorized errors and Windows JSON backslash escaping.',
    keywords: ['unauthorized', 'no active session', 'json', 'backslash', 'error'],
  },
] as const;

export function normalizeDocsPath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function isDocsNavItemActive(href: string, pathname: string): boolean {
  if (href.includes('#')) return false;
  return normalizeDocsPath(pathname) === normalizeDocsPath(href);
}

export function getDocsPageMeta(pathname: string): {
  currentPage: DocsPageMeta;
  prevPage: DocsPageMeta | null;
  nextPage: DocsPageMeta | null;
} {
  const normalized = normalizeDocsPath(pathname);
  const index = DOCS_PAGES.findIndex((page) => page.href === normalized);
  const safeIndex = index >= 0 ? index : 0;
  const fallbackPage: DocsPageMeta = {
    href: '/docs',
    title: 'Introduction',
    description:
      'Overview of LogyxCode Web & Desktop, editor shortcuts, and next steps.',
  };

  return {
    currentPage: DOCS_PAGES[safeIndex] ?? DOCS_PAGES[0] ?? fallbackPage,
    prevPage: safeIndex > 0 ? (DOCS_PAGES[safeIndex - 1] ?? null) : null,
    nextPage:
      safeIndex < DOCS_PAGES.length - 1
        ? (DOCS_PAGES[safeIndex + 1] ?? null)
        : null,
  };
}
