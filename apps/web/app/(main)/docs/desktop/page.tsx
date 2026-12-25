import type { Metadata } from 'next';
import { DesktopDocsGuard } from '../DesktopDocsGuard';
import { DesktopDocsContent } from './DesktopDocsContent';

export const metadata: Metadata = {
  title: 'Desktop App & Local-First Guide | LogyxCode',
  description:
    'Learn how LogyxCode Desktop stores data in .logyx/ (SQLite, blobs, plugins), mirrors an Obsidian-style Markdown vault, syncs with Cloud/Self-Hosted/LAN hosts, and runs a local MCP server on 127.0.0.1:47321.',
  alternates: {
    canonical: '/docs/desktop',
  },
  openGraph: {
    title: 'LogyxCode Desktop App & Local-First Guide',
    description:
      'Local SQLite storage, custom data directory selection, two-way Markdown vault mirroring, Cloud/Self-Hosted/LAN sync, and built-in local MCP on 127.0.0.1:47321/mcp.',
    url: 'https://logyxcode.dev/docs/desktop',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode Desktop App & Local-First Guide',
      },
    ],
    type: 'article',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LogyxCode Desktop App & Local-First Guide',
    description:
      'Local SQLite storage, custom data directory selection, two-way Markdown vault mirroring, Cloud/Self-Hosted/LAN sync, and built-in local MCP on 127.0.0.1:47321/mcp.',
    images: ['/app_hero_image.png'],
  },
};

export default function DesktopDocsPage() {
  return (
    <>
      <DesktopDocsGuard />
      <DesktopDocsContent />
    </>
  );
}
