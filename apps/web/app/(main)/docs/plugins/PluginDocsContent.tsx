'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FolderOpen,
  Layers,
  Puzzle,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const MANIFEST_TEMPLATE = `{
  "id": "community.sprint-summary",
  "name": "Sprint Summary",
  "version": "1.0.0",
  "description": "Summarizes Kanban tickets and saves optional digests.",
  "author": "Your Name",
  "category": "productivity",
  "homepage": "https://example.com/sprint-summary",
  "permissions": [
    "persistence:kanban",
    "persistence:projects",
    "storage"
  ],
  "entry": "./entry.js",
  "queries": [
    {
      "name": "sprint.summary",
      "label": "Sprint Summary",
      "description": "Show ticket metrics for the active project.",
      "kind": "query",
      "fields": [
        {
          "key": "projectId",
          "label": "Project",
          "type": "projectId",
          "required": true
        }
      ]
    }
  ],
  "uiContributions": [
    {
      "id": "kanban-summary-btn",
      "slot": "kanban-header",
      "label": "Sprint Summary",
      "action": {
        "kind": "query",
        "name": "sprint.summary"
      }
    }
  ]
}`;

const ENTRY_TEMPLATE = `export default function createPlugin(sdk) {
  const { z, defineLogyxPlugin } = sdk;

  return defineLogyxPlugin({
    id: 'community.sprint-summary',
    name: 'Sprint Summary',
    version: '1.0.0',
    permissions: [
      'persistence:kanban',
      'persistence:projects',
      'storage',
    ],
    setup(ctx) {
      ctx.registerQuery({
        name: 'sprint.summary',
        inputSchema: z.object({
          projectId: z.string().min(1),
        }),
        handler: async (input) => {
          const tickets =
            await ctx.adapters.repos.kanbanTickets.listByProject(
              input.projectId,
            );
          return {
            kind: 'logyx.ui.view.v1',
            title: 'Sprint Summary',
            metrics: [
              { label: 'Total Tickets', value: String(tickets.length) },
            ],
            markdown: \`Found **\${tickets.length}** tickets in this project.\`,
            items: tickets.slice(0, 10).map((t) => ({
              title: t.title,
              subtitle: t.priority,
            })),
            actions: [],
          };
        },
      });
    },
  });
}`;

const UI_SLOTS = [
  {
    slot: 'kanban-header',
    location: 'Kanban Board Toolbar',
    desc: 'Place sprint reports, ticket audits, or standup generators right beside board actions.',
  },
  {
    slot: 'workspace-header',
    location: 'Workspace Top Chrome',
    desc: 'Surface workspace-wide status checks, document analytics, or quick export tools.',
  },
  {
    slot: 'document-toolbar',
    location: 'Active Document Header',
    desc: 'Attach RFC linters, word-count summaries, or formatting utilities to the current note.',
  },
  {
    slot: 'command-palette',
    location: 'Global Command Palette (Cmd/Ctrl + K)',
    desc: 'Register keyboard-first commands and queries runnable from anywhere in the workspace.',
  },
] as const;

const CAPABILITY_GROUPS = [
  {
    tier: 'Low Risk',
    count: 3,
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    summary: 'Isolated helpers and read-only formatting/search ports.',
    items: [
      { id: 'docFormat', note: 'Markdown <-> BlockNote conversion' },
      {
        id: 'storage',
        note: 'Scoped strictly to { workspaceId, pluginId, namespace }',
      },
      { id: 'search', note: 'Query the active search index adapter' },
    ],
  },
  {
    tier: 'Medium Risk',
    count: 19,
    badgeClass:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    summary: 'Workspace entity repositories, events, hooks, and cross-plugin reads.',
    items: [
      { id: 'persistence:uploads', note: 'Attachment metadata records' },
      { id: 'persistence:bookmarks', note: 'Bookmarked document toggles' },
      { id: 'persistence:documents', note: 'Documents and link graph' },
      { id: 'persistence:projects', note: 'Workspace projects' },
      { id: 'persistence:folders', note: 'Folder hierarchies' },
      { id: 'persistence:thoughts-boards', note: 'Thoughts Board records' },
      { id: 'persistence:board-elements', note: 'Canvas shapes, arrows, cards' },
      { id: 'persistence:fokeras', note: 'Legacy Fokera nodes' },
      { id: 'persistence:thought-bubbles', note: 'Canvas bubble clusters' },
      { id: 'persistence:kanban', note: 'Columns, tickets, comments, links' },
      { id: 'persistence:notifications', note: 'Notification records' },
      { id: 'persistence:search', note: 'Full-text search & entity batches' },
      { id: 'persistence:workspace', note: 'Legacy broad workspace bundle' },
      { id: 'persistence:uow', note: 'Guard-scoped DB transactions' },
      { id: 'events', note: 'Publish/subscribe domain events' },
      { id: 'outbox', note: 'Append sync outbox mutations' },
      { id: 'notifications', note: 'Dispatch in-app notifications' },
      { id: 'hooks', note: 'Observe before/after/onError hooks' },
      { id: 'queries:invoke', note: 'Call other plugins’ read queries' },
    ],
  },
  {
    tier: 'High Risk',
    count: 8,
    badgeClass:
      'border-destructive/30 bg-destructive/10 text-destructive',
    summary: 'Identity, keys, raw blobs, encryption, outbound mail, and write delegation.',
    items: [
      { id: 'persistence:users', note: 'User account records' },
      { id: 'persistence:api-keys', note: 'Workspace API key records' },
      { id: 'persistence:organizations', note: 'Organizations and memberships' },
      { id: 'persistence:sync', note: 'Sync ledger and raw plugin tables' },
      { id: 'blobs', note: 'Raw binary attachment files' },
      { id: 'mail', note: 'Outbound transactional email' },
      { id: 'crypto', note: 'Workspace encryption key port' },
      { id: 'commands:invoke', note: 'Execute other plugins’ write commands' },
    ],
  },
] as const;

const REVIEW_CHECKLIST = [
  'Plugin ID avoids reserved core.* / logyx.core.* prefixes and matches the folder name.',
  'Every capability in permissions is minimal and justified by documented behavior.',
  'Reproducible ESM bundle matches tagged source code with no obfuscation or remote eval.',
  'SHA-256 digest of the entry file is recorded and pinned in the Marketplace catalog.',
  'Storage calls stay scoped to { workspaceId, pluginId, namespace } via PluginStoragePort.',
  'Lifecycle hooks fail gracefully and UI outputs emit valid logyx.ui.view.v1 payloads.',
] as const;

const SUBMISSION_STEPS = [
  {
    step: '1',
    title: 'Test Locally via Folder Sideload',
    body: 'Drop manifest.json and entry.js into a folder, load it via Settings -> Extensions -> Plugins & Marketplace, and confirm minimum capabilities.',
  },
  {
    step: '2',
    title: 'Prepare the Release Bundle',
    body: 'Include an https:// homepage, tagged source repository link, plain-English justification for each permission, and the SHA-256 digest of entry.js.',
  },
  {
    step: '3',
    title: 'Submit for Review',
    body: 'Open a Marketplace listing submission with your manifest, self-contained ESM bundle, and test notes so the LogyxCode Security Review Team can audit it.',
  },
] as const;

export function PluginDocsContent() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Copied to clipboard');
    setTimeout(() => {
      setCopiedId((current) => (current === id ? null : current));
    }, 2000);
  };

  return (
    <div className="container mx-auto max-w-5xl px-6 py-20">
      <div className="mb-10 flex flex-col gap-4">
        <Link
          href="/docs"
          className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Documentation
        </Link>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              @logyx/plugin-sdk
            </Badge>
            <Badge variant="secondary" className="font-mono text-xs">
              logyx.ui.view.v1
            </Badge>
            <Badge variant="outline" className="font-mono text-xs">
              30 Capabilities
            </Badge>
          </div>
          <h1 className="flex items-center gap-3 text-4xl font-bold tracking-tight md:text-5xl">
            <Puzzle className="h-10 w-10 text-primary" aria-hidden="true" />
            Plugins &amp; Marketplace
          </h1>
          <p className="max-w-3xl text-lg text-muted-foreground">
            Extend LogyxCode with capability-guarded ESM plugins, native
            workspace UI slots, structured{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground">
              PluginUiView
            </code>{' '}
            results, and transparent trust enforcement.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild variant="solid" size="sm">
              <a href="#submit-marketplace">Submit to Marketplace</a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="#verification-policy">Verification Policy</a>
            </Button>
          </div>
        </div>
      </div>

      {/* Templates */}
      <section className="mb-14 space-y-4">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <FileCode2 className="h-5 w-5 text-primary" aria-hidden="true" />
            Quick-Start Templates
          </h2>
          <p className="text-sm text-muted-foreground">
            Every plugin consists of a validated{' '}
            <code className="font-mono text-foreground">manifest.json</code>{' '}
            (max 64 KiB) and a self-contained ESM entry file (max 2 MiB) stored
            at{' '}
            <code className="font-mono text-foreground">
              .logyx/plugins/&lt;id&gt;/
            </code>
            .
          </p>
        </div>

        <Tabs defaultValue="manifest" className="w-full">
          <TabsList>
            <TabsTrigger value="manifest">manifest.json</TabsTrigger>
            <TabsTrigger value="entry">entry.js</TabsTrigger>
          </TabsList>

          <TabsContent value="manifest">
            <Card className="border-primary/10 bg-card/40 backdrop-blur-sm">
              <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
                <div>
                  <CardTitle className="text-base">
                    Manifest Template
                  </CardTitle>
                  <CardDescription>
                    Declares identity, permissions, actions, and{' '}
                    <code className="font-mono">uiContributions</code>. Prefix{' '}
                    <code className="font-mono">core.*</code> and{' '}
                    <code className="font-mono">logyx.core.*</code> are
                    reserved.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopy(MANIFEST_TEMPLATE, 'manifest')}
                >
                  {copiedId === 'manifest' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'manifest' ? 'Copied' : 'Copy JSON'}
                </Button>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto rounded-xl border border-border/60 bg-muted/50 p-4 font-mono text-xs leading-relaxed">
                  {MANIFEST_TEMPLATE}
                </pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="entry">
            <Card className="border-primary/10 bg-card/40 backdrop-blur-sm">
              <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
                <div>
                  <CardTitle className="text-base">
                    Entry Module Template (defineLogyxPlugin)
                  </CardTitle>
                  <CardDescription>
                    Returns a structured{' '}
                    <code className="font-mono">logyx.ui.view.v1</code> payload
                    with <code className="font-mono">metrics</code>,{' '}
                    <code className="font-mono">markdown</code>,{' '}
                    <code className="font-mono">items</code>,{' '}
                    <code className="font-mono">actions</code>, or{' '}
                    <code className="font-mono">openDocumentId</code>.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopy(ENTRY_TEMPLATE, 'entry')}
                >
                  {copiedId === 'entry' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'entry' ? 'Copied' : 'Copy JS'}
                </Button>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto rounded-xl border border-border/60 bg-muted/50 p-4 font-mono text-xs leading-relaxed">
                  {ENTRY_TEMPLATE}
                </pre>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </section>

      {/* UI Slots */}
      <section className="mb-14 space-y-4">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Layers className="h-5 w-5 text-primary" aria-hidden="true" />
            Workspace UI Slots
          </h2>
          <p className="text-sm text-muted-foreground">
            Plugins attach actions declaratively via{' '}
            <code className="font-mono text-foreground">uiContributions</code>{' '}
            and LogyxCode renders them with native UI primitives.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {UI_SLOTS.map((item) => (
            <Card
              key={item.slot}
              className="border-primary/10 bg-card/40 backdrop-blur-sm"
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <code className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                    {item.slot}
                  </code>
                  <span className="text-xs text-muted-foreground">
                    {item.location}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {item.desc}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Capabilities */}
      <section className="mb-14 space-y-4">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            Capability Risk Overview (30 Total)
          </h2>
          <p className="text-sm text-muted-foreground">
            <code className="font-mono text-foreground">CapabilityGuard</code>{' '}
            wraps every repository and platform adapter (including database
            transactions). Undeclared access throws{' '}
            <code className="font-mono text-foreground">
              CapabilityDeniedError
            </code>
            , and manifest permission drift disables the plugin until
            re-approved.
          </p>
        </div>

        <div className="space-y-4">
          {CAPABILITY_GROUPS.map((group) => (
            <Card
              key={group.tier}
              className="border-primary/10 bg-card/40 backdrop-blur-sm"
            >
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Badge variant="outline" className={group.badgeClass}>
                      {group.tier}
                    </Badge>
                    <span className="text-sm font-normal text-muted-foreground">
                      {group.count} capabilities
                    </span>
                  </CardTitle>
                </div>
                <CardDescription>{group.summary}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((cap) => (
                    <div
                      key={cap.id}
                      className="rounded-lg border border-border/60 bg-background/50 p-2.5"
                    >
                      <code className="font-mono text-xs font-medium text-foreground">
                        {cap.id}
                      </code>
                      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                        {cap.note}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Separator className="my-12" />

      {/* Submit to Marketplace */}
      <section id="submit-marketplace" className="mb-14 scroll-mt-24 space-y-5">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Send className="h-5 w-5 text-primary" aria-hidden="true" />
            Submit to the Marketplace
          </h2>
          <p className="text-sm text-muted-foreground">
            Publish reviewed extensions for Desktop and Web users, or sideload
            internally from a local folder.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {SUBMISSION_STEPS.map((item) => (
            <Card
              key={item.step}
              className="border-primary/10 bg-card/40 backdrop-blur-sm"
            >
              <CardHeader className="pb-2">
                <Badge variant="outline" className="w-fit font-mono text-xs">
                  Step {item.step}
                </Badge>
                <CardTitle className="pt-1 text-base">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {item.body}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="border-border/60 bg-muted/25">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <FolderOpen
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                Desktop sideloading copies validated files into{' '}
                <code className="font-mono text-foreground">
                  .logyx/plugins/&lt;id&gt;/
                </code>{' '}
                and rejects symlink escapes.
              </span>
            </div>
            <Link
              href="/docs/desktop"
              className="text-sm font-medium text-primary hover:underline"
            >
              Desktop Storage Guide →
            </Link>
          </CardContent>
        </Card>
      </section>

      {/* Verification Policy */}
      <section id="verification-policy" className="scroll-mt-24 space-y-6">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            3-Tier Trust &amp; Verification Policy
          </h2>
          <p className="text-sm text-muted-foreground">
            Every Marketplace and local plugin is classified into one of three
            enforcement states.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="border-emerald-500/25 bg-emerald-500/5">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-5 w-5 text-emerald-500"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">verified</CardTitle>
              </div>
              <CardDescription>SHA-256 Pinned</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Audited by the LogyxCode Security Review Team with its entry
              bundle pinned to a recorded SHA-256 hash. Hash mismatches prevent
              installation or execution.
            </CardContent>
          </Card>

          <Card className="border-amber-500/25 bg-amber-500/5">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-5 w-5 text-amber-500"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">unverified</CardTitle>
              </div>
              <CardDescription>Explicit Risk Consent</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Local sideloads and unpinned community plugins require explicit
              user risk consent alongside capability approval before install or
              enable.
            </CardContent>
          </Card>

          <Card className="border-destructive/30 bg-destructive/5">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <ShieldX
                  className="h-5 w-5 text-destructive"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">unsafe</CardTitle>
              </div>
              <CardDescription>Auto-Removed &amp; Blocked</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Revoked by advisory: automatically disabled, unregistered from the
              runtime, purged from{' '}
              <code className="font-mono text-foreground">.logyx/plugins/</code>
              , logged as a removal notice, and blocked from re-install.
            </CardContent>
          </Card>
        </div>

        <Card className="border-primary/10 bg-card/40 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Security Review Team Checklist
            </CardTitle>
            <CardDescription>
              Required before a Marketplace plugin receives the{' '}
              <code className="font-mono">verified</code> badge and SHA-256 pin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {REVIEW_CHECKLIST.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
