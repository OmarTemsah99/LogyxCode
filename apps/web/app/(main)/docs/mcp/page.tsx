import type { Metadata } from 'next';
import { DesktopDocsGuard } from '../DesktopDocsGuard';
import { McpDocsContent } from './McpDocsContent';

export const metadata: Metadata = {
  title: 'MCP Server Integration — 34 AI Coding Tools',
  description:
    'Connect Claude Desktop, Cursor, Claude Code, Antigravity, and Codex directly to LogyxCode with our 34-tool Model Context Protocol (MCP) server over SSE and stdio.',
  alternates: {
    canonical: '/docs/mcp',
  },
  openGraph: {
    title: 'LogyxCode MCP Server Integration — 34 AI Coding Tools',
    description:
      'Connect Claude Desktop, Cursor, Claude Code, Antigravity, and Codex directly to LogyxCode with our 34-tool Model Context Protocol (MCP) server over SSE and stdio.',
    url: 'https://logyxcode.dev/docs/mcp',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode MCP Server Integration',
      },
    ],
    type: 'article',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LogyxCode MCP Server Integration — 34 AI Coding Tools',
    description:
      'Connect Claude Desktop, Cursor, Claude Code, Antigravity, and Codex directly to LogyxCode with our 34-tool Model Context Protocol (MCP) server over SSE and stdio.',
    images: ['/app_hero_image.png'],
  },
};

export default function McpDocsPage() {
  return (
    <>
      <DesktopDocsGuard />
      <McpDocsContent />
    </>
  );
}
