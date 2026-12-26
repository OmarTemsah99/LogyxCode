import React from 'react';
import Link from 'next/link';
import { ArrowRight, Code, Laptop, Puzzle, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Kbd } from '@/components/ui/kbd';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const metadata = {
  title: 'Documentation',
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

const NEXT_STEPS = [
  {
    title: 'Download Desktop App',
    href: '/download',
    icon: Laptop,
    description:
      'Auto-detects macOS (Apple Silicon & Intel), Windows, and Linux installers.',
  },
  {
    title: 'Desktop App & Local-First',
    href: '/docs/desktop',
    icon: Laptop,
    description:
      'Set up local SQLite storage, custom folders, Markdown mirroring, auto-updates, and loopback MCP.',
  },
  {
    title: 'Plugins & Marketplace',
    href: '/docs/plugins',
    icon: Puzzle,
    description:
      'Build capability-guarded ESM plugins with native UI slots and PluginUiView responses.',
  },
  {
    title: 'MCP Server Integration',
    href: '/docs/mcp',
    icon: Code,
    description:
      'Connect Claude Desktop, Claude Code, Cursor, Antigravity, and Codex across all 51 MCP tools.',
  },
  {
    title: 'Trust & Verification Policy',
    href: '/docs/plugins#verification-policy',
    icon: Shield,
    description:
      'Review how verified, unverified, and unsafe plugins are audited and enforced.',
  },
] as const;

const DocsPage = () => {
  return (
    <div className="space-y-12">
      <header className="space-y-4 border-b border-border/60 pb-8">
        <Badge variant="outline" className="font-mono text-xs">
          Documentation · v1.0
        </Badge>
        <h1 className="text-4xl font-bold tracking-tight text-foreground">
          LogyxCode Docs
        </h1>
        <p className="max-w-[68ch] text-lg leading-relaxed text-muted-foreground">
          Welcome to the LogyxCode documentation. Learn how to run the workspace
          locally on Desktop, collaborate on the Web, build capability-guarded
          plugins, and connect AI coding agents over MCP.
        </p>
      </header>

      <section className="space-y-4">
        <h2
          id="what-is-logyxcode"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
        >
          What is LogyxCode?
        </h2>
        <p className="max-w-[68ch] leading-7 text-muted-foreground">
          LogyxCode is a connected engineering and AI-agent workspace. It brings
          BlockNote RFCs, the Thoughts Board spatial canvas, bidirectional
          knowledge graphs, and agile Kanban boards into a single linked graph.
        </p>
        <p className="max-w-[68ch] leading-7 text-muted-foreground">
          Every document, idea node, and ticket can reference one another and be
          queried directly from coding agents through the 51-tool Model Context
          Protocol (MCP) server. Explore the full capability overview on the{' '}
          <Link
            href="/features"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Features page
          </Link>{' '}
          or try the interactive{' '}
          <Link
            href="/canvas-playground"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Canvas Playground
          </Link>
          .
        </p>
      </section>

      <section className="space-y-4">
        <h2
          id="how-to-use"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
        >
          How to use the docs
        </h2>
        <p className="max-w-[68ch] leading-7 text-muted-foreground">
          The sidebar groups guides by workflow, starting with{' '}
          <strong className="font-medium text-foreground">
            Getting Started
          </strong>{' '}
          and moving through{' '}
          <strong className="font-medium text-foreground">Guides</strong> and{' '}
          <strong className="font-medium text-foreground">
            Security &amp; Trust
          </strong>
          . On smaller screens, open the menu bar above this page to browse the
          same navigation tree.
        </p>
        <ul className="max-w-[68ch] list-disc space-y-2 pl-6 text-sm leading-7 text-muted-foreground">
          <li>
            Press <Kbd>⌘K</Kbd> (or <Kbd>Ctrl+K</Kbd>) anytime to search across
            pages, anchors, and keywords.
          </li>
          <li>
            Use the <strong className="font-medium text-foreground">On this page</strong>{' '}
            outline on the right to jump straight to subsections.
          </li>
          <li>
            Click the <strong className="font-medium text-foreground">Copy page</strong>{' '}
            icon next to the breadcrumb to copy the current article as plain
            text for sharing or AI prompts.
          </li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2
          id="web-vs-desktop"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
        >
          Web App vs. Desktop App
        </h2>
        <p className="max-w-[68ch] leading-7 text-muted-foreground">
          LogyxCode runs identically as a browser workspace or a local-first
          Desktop application. Choose the mode that fits your privacy and
          collaboration requirements—or link them together.
        </p>
        <div className="overflow-hidden rounded-xl border border-border/70">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-auto px-4 py-3 whitespace-normal">
                  Capability
                </TableHead>
                <TableHead className="h-auto px-4 py-3 whitespace-normal">
                  Web App
                </TableHead>
                <TableHead className="h-auto px-4 py-3 whitespace-normal">
                  Desktop App
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-muted-foreground">
              <TableRow>
                <TableCell className="px-4 py-3 font-medium text-foreground whitespace-normal">
                  Storage
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Cloud PostgreSQL &amp; object storage
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Local SQLite WAL inside{' '}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">
                    .logyx/
                  </code>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="px-4 py-3 font-medium text-foreground whitespace-normal">
                  Offline Mode
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Requires network connection
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Full offline editing &amp; outbox sync
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="px-4 py-3 font-medium text-foreground whitespace-normal">
                  Markdown Mirror
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Export on demand
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Opt-in two-way vault mirroring
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="px-4 py-3 font-medium text-foreground whitespace-normal">
                  MCP Endpoint
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Remote SSE with{' '}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">
                    lyx_live_
                  </code>{' '}
                  key
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Loopback{' '}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">
                    127.0.0.1:47321/mcp
                  </code>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="px-4 py-3 font-medium text-foreground whitespace-normal">
                  Sync Options
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Always synced in real time
                </TableCell>
                <TableCell className="px-4 py-3 whitespace-normal">
                  Local-only, Cloud, Self-Hosted, or LAN
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="space-y-5">
        <h2
          id="cheat-sheet"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
        >
          Editor &amp; Workspace Cheat Sheet
        </h2>
        <p className="max-w-[68ch] leading-7 text-muted-foreground">
          Use these triggers inside the BlockNote editor to link specs, insert
          callouts, and format code without leaving the keyboard.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {CHEAT_SHEET_ITEMS.map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-2.5 rounded-xl border border-border/70 bg-muted/20 p-4"
            >
              <code className="w-fit rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                {item.shortcut}
              </code>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-2">
            <p className="text-sm font-semibold text-foreground">
              Command Palette Prefixes (<Kbd>⌘K</Kbd> / <Kbd>Ctrl+K</Kbd>)
            </p>
            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <li><code className="font-mono font-semibold text-primary">&gt;</code> — Run workspace &amp; plugin commands</li>
              <li><code className="font-mono font-semibold text-primary">#</code> — Filter and jump directly to Kanban tickets</li>
              <li><code className="font-mono font-semibold text-primary">@</code> — Switch workspace views (Graph, Thoughts, Kanban, Trash)</li>
              <li><code className="font-mono font-semibold text-primary">*</code> — Filter bookmarked documents</li>
              <li><code className="font-mono font-semibold text-primary">!</code> — Search documents only</li>
            </ul>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-2">
            <p className="text-sm font-semibold text-foreground">
              Ticket Detail Shortcuts
            </p>
            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <li><Kbd>s</Kbd> — Open Status picker</li>
              <li><Kbd>p</Kbd> — Open Priority picker</li>
              <li><Kbd>a</Kbd> — Open Assignee picker</li>
              <li><Kbd>d</Kbd> — Open Due Date picker</li>
              <li><Kbd>w</Kbd> — Toggle Watch · <Kbd>Esc</Kbd> — Close dialog</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <h2
          id="next-steps"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
        >
          Next Steps
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {NEXT_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="group block">
                <Card className="h-full border-border/70 bg-card py-5 transition-colors hover:border-primary/40 hover:bg-muted/20">
                  <CardContent className="space-y-2 px-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-foreground group-hover:text-primary">
                        <Icon
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        {item.title}
                      </span>
                      <ArrowRight
                        className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>

        <p className="max-w-[68ch] pt-2 text-sm text-muted-foreground">
          Need help or reviewing platform policies? Contact us at{' '}
          <a
            href="mailto:logyxcode@gmail.com"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            logyxcode@gmail.com
          </a>
          , or read our{' '}
          <Link
            href="/privacy"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Privacy Policy
          </Link>
          ,{' '}
          <Link
            href="/terms"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Terms of Service
          </Link>
          , and{' '}
          <Link
            href="/cookies"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Cookie Policy
          </Link>
          .
        </p>
      </section>
    </div>
  );
};

export default DocsPage;
