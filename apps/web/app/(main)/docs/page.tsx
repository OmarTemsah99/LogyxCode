import React from 'react';
import Link from 'next/link';
import { ArrowRight, Code, Laptop, Puzzle, Shield } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DesktopDocsGuard } from './DesktopDocsGuard';

export const metadata = {
  title: 'Documentation | LogyxCode',
  description:
    'Learn how to use LogyxCode Desktop, local-first storage, Plugins & Marketplace, MCP server integration, and workspace security.',
  alternates: {
    canonical: '/docs',
  },
  openGraph: {
    title: 'Documentation | LogyxCode',
    description:
      'Learn how to use LogyxCode Desktop, local-first storage, Plugins & Marketplace, MCP server integration, and workspace security.',
    url: 'https://logyxcode.dev/docs',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode Documentation',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Documentation | LogyxCode',
    description:
      'Learn how to use LogyxCode Desktop, local-first storage, Plugins & Marketplace, MCP server integration, and workspace security.',
    images: ['/app_hero_image.png'],
  },
};

const DOC_SECTIONS = [
  {
    title: 'Desktop & Local-First',
    icon: <Laptop className="h-6 w-6 text-primary" aria-hidden="true" />,
    description:
      'Run offline with local SQLite storage, custom data directories, Markdown vault mirroring, and LAN sync.',
    links: [
      { label: 'Desktop App & .logyx/ Storage Guide', href: '/docs/desktop' },
      { label: 'Obsidian-Style Markdown Mirror', href: '/docs/desktop' },
      { label: 'Cloud, Self-Hosted & LAN Sync', href: '/docs/desktop' },
      { label: 'Explore Core Features', href: '/features' },
    ],
  },
  {
    title: 'Plugins & Marketplace',
    icon: <Puzzle className="h-6 w-6 text-primary" aria-hidden="true" />,
    description:
      'Author capability-guarded ESM plugins with native UI slots, structured PluginUiView results, and Marketplace review.',
    links: [
      { label: 'Plugin Authoring & SDK Guide', href: '/docs/plugins' },
      {
        label: 'Submit to the Marketplace',
        href: '/docs/plugins#submit-marketplace',
      },
      {
        label: '3-Tier Verification & Unsafe Policy',
        href: '/docs/plugins#verification-policy',
      },
    ],
  },
  {
    title: 'MCP & Developer Tools',
    icon: <Code className="h-6 w-6 text-primary" aria-hidden="true" />,
    description:
      'Connect Claude Desktop, Claude Code, Cursor, Antigravity, and Codex to your cloud or local desktop workspace.',
    links: [
      { label: 'MCP Server Integration (34 Tools)', href: '/docs/mcp' },
      { label: 'Built-in Local MCP (127.0.0.1:47321)', href: '/docs/desktop' },
      { label: 'Editor Cheat Sheet', href: '#cheat-sheet' },
    ],
  },
  {
    title: 'Security & Privacy',
    icon: <Shield className="h-6 w-6 text-primary" aria-hidden="true" />,
    description:
      'Understand capability isolation, plugin trust tiers, data handling, and platform policies.',
    links: [
      {
        label: 'Plugin Verification & Review Checklist',
        href: '/docs/plugins#verification-policy',
      },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Cookie Policy', href: '/cookies' },
    ],
  },
] as const;

const CHEAT_SHEET_ITEMS = [
  {
    shortcut: '[[',
    label: 'Internal Link',
    desc: 'Search and link another document',
  },
  {
    shortcut: '>[!',
    label: 'Tip Block',
    desc: 'Create a highlighted callout or tip',
  },
  {
    shortcut: '/',
    label: 'Slash Menu',
    desc: 'Browse all available block types',
  },
  {
    shortcut: ':',
    label: 'Emoji Picker',
    desc: 'Quickly find and insert emojis',
  },
  {
    shortcut: '###',
    label: 'Heading 3',
    desc: 'Markdown-style header formatting',
  },
  {
    shortcut: '```',
    label: 'Code Block',
    desc: 'Insert a syntax-highlighted code block',
  },
] as const;

const DocsPage = () => {
  return (
    <>
      <DesktopDocsGuard />
      <div className="container mx-auto max-w-5xl px-6 py-20">
        <div className="mb-14">
          <h1 className="mb-4 text-4xl font-bold md:text-5xl">Documentation</h1>
          <p className="text-xl text-muted-foreground">
            Everything you need to know about running LogyxCode locally,
            building plugins, and connecting AI coding agents.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {DOC_SECTIONS.map((section) => (
            <Card
              key={section.title}
              className="border-primary/10 bg-card/50 backdrop-blur-sm"
            >
              <CardHeader className="flex flex-row items-center gap-4">
                <div className="rounded-lg bg-primary/10 p-2">
                  {section.icon}
                </div>
                <div>
                  <CardTitle>{section.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <CardDescription className="mb-6 text-sm leading-relaxed">
                  {section.description}
                </CardDescription>
                <ul className="space-y-2.5">
                  {section.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="group flex items-center gap-2 text-sm text-foreground/90 transition-colors hover:text-primary"
                      >
                        <div className="h-1 w-1 rounded-full bg-primary/40 transition-colors group-hover:bg-primary" />
                        <span>{link.label}</span>
                        <ArrowRight
                          className="ml-auto h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Cheat Sheet Section */}
        <section id="cheat-sheet" className="mt-20 scroll-mt-24">
          <h2 className="mb-8 text-center text-3xl font-bold">
            Editor Cheat Sheet
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {CHEAT_SHEET_ITEMS.map((item) => (
              <div
                key={item.label}
                className="flex flex-col gap-3 rounded-xl border border-primary/10 bg-card/30 p-6"
              >
                <code className="w-fit rounded bg-primary/10 px-2 py-1 font-mono font-bold text-primary">
                  {item.shortcut}
                </code>
                <div>
                  <p className="mb-1 text-sm font-bold">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-20 rounded-2xl border border-primary/10 bg-primary/5 p-8 text-center">
          <h2 className="mb-4 text-2xl font-bold">
            Can&apos;t find what you&apos;re looking for?
          </h2>
          <p className="mb-6 text-muted-foreground">
            Reach out to our support team or explore the interactive playground.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <Link
              href="mailto:logyxcode@gmail.com"
              className="font-medium text-primary hover:underline"
            >
              Contact Support →
            </Link>
            <Link
              href="/canvas-playground"
              className="font-medium text-foreground/80 hover:text-primary hover:underline"
            >
              Canvas Playground →
            </Link>
          </div>
        </div>
      </div>
    </>
  );
};

export default DocsPage;
