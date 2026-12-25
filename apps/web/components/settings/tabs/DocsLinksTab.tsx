'use client';

import React from 'react';
import {
  BookOpen,
  ExternalLink,
  Laptop,
  Puzzle,
  Send,
  ShieldCheck,
  Terminal,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DOCS_BASE_URL, DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';

interface GuideItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly path: string;
  readonly badge: string;
  readonly icon: LucideIcon;
  readonly cta: string;
}

const GUIDE_ITEMS: readonly GuideItem[] = [
  {
    id: 'home',
    title: 'Documentation Home',
    description:
      'Start with workspace concepts, shortcuts, Markdown editing, and platform cheat sheets.',
    path: DOCS_PATHS.home,
    badge: 'Overview',
    icon: BookOpen,
    cta: 'Open Docs Home',
  },
  {
    id: 'desktop',
    title: 'Desktop & Sync Guide',
    description:
      'Understand local .logyx/ storage, readable vault mirrors, and Cloud, Self-Hosted, or LAN sync.',
    path: DOCS_PATHS.desktop,
    badge: 'Desktop',
    icon: Laptop,
    cta: 'Open Desktop Guide',
  },
  {
    id: 'mcp',
    title: 'MCP Server Guide',
    description:
      'Connect Claude Code, Cursor, or Antigravity over 127.0.0.1 or a remote workspace endpoint.',
    path: DOCS_PATHS.mcp,
    badge: 'Agents',
    icon: Terminal,
    cta: 'Open MCP Guide',
  },
  {
    id: 'plugins',
    title: 'Plugins & SDK Guide',
    description:
      'Build extensions with defineLogyxPlugin, declare UI slots, test locally, and review capabilities.',
    path: DOCS_PATHS.plugins,
    badge: 'SDK',
    icon: Puzzle,
    cta: 'Open Plugin Guide',
  },
];

async function handleOpenDoc(path: string): Promise<void> {
  try {
    await openDocumentationLink(path, true);
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : 'Unable to open external documentation link',
    );
  }
}

export function DocsLinksTab(): React.ReactElement {
  return (
    <div className="space-y-5 max-w-3xl">
      <div className="rounded-lg border border-border/60 bg-muted/25 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        Official guides are hosted at{' '}
        <span className="font-mono font-medium text-foreground">
          {DOCS_BASE_URL.replace(/^https:\/\//, '')}/docs
        </span>{' '}
        so the LogyxCode Desktop app stays fast, small, and up to date. Links
        below open in your default browser.
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {GUIDE_ITEMS.map((guide) => {
          const Icon = guide.icon;
          return (
            <Card key={guide.id} className="gap-4 py-4">
              <CardHeader className="px-4 pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="rounded-md border border-border/70 bg-muted/40 p-1.5 text-muted-foreground shrink-0">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-sm">{guide.title}</CardTitle>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {guide.badge}
                  </Badge>
                </div>
                <CardDescription className="text-xs leading-relaxed pt-1">
                  {guide.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="px-4 py-0">
                <code className="text-[11px] font-mono text-muted-foreground">
                  {guide.path}
                </code>
              </CardContent>
              <CardFooter className="px-4 pt-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full justify-between text-xs"
                  onClick={() => void handleOpenDoc(guide.path)}
                >
                  <span>{guide.cta}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      <Card className="gap-3 py-4">
        <CardHeader className="px-4 pb-0">
          <CardTitle className="text-sm">Plugin Review &amp; Publishing</CardTitle>
          <CardDescription className="text-xs">
            Direct shortcuts for submitting Marketplace bundles and checking our
            SHA-256 verification and safety advisory policy.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-wrap gap-2 px-4 pt-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => void handleOpenDoc(DOCS_PATHS.pluginsSubmit)}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Submit a Plugin</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => void handleOpenDoc(DOCS_PATHS.pluginsReview)}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Verification &amp; Safety Policy</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
