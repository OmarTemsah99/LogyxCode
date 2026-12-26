'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FolderOpen,
  Layers,
  LayoutTemplate,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
      "icon": "clipboard-list",
      "actionKind": "query",
      "actionName": "sprint.summary",
      "requiresProject": true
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
              id: t.id,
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

const UI_VIEW_FIELDS = [
  {
    field: 'kind',
    type: "'logyx.ui.view.v1'",
    note: 'Required discriminant validated by isPluginUiView and extractPluginUiView.',
  },
  {
    field: 'title',
    type: 'string (1–160)',
    note: 'Required heading shown at the top of the rendered plugin result dialog.',
  },
  {
    field: 'metrics',
    type: 'PluginUiMetric[]',
    note: 'Optional KPI cards (max 24) with label, value, hint, and tone.',
  },
  {
    field: 'markdown',
    type: 'string',
    note: 'Optional Markdown summary rendered safely inside the dialog body.',
  },
  {
    field: 'items',
    type: 'PluginUiItem[]',
    note: 'Optional list rows (max 100); each item requires a unique id and title.',
  },
  {
    field: 'actions',
    type: 'PluginUiFollowUpAction[]',
    note: 'Optional follow-up buttons (max 12) using actionKind and actionName.',
  },
  {
    field: 'openDocumentId',
    type: 'string',
    note: 'Optional document ID to open directly from the plugin result view.',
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
    summary:
      'Workspace entity repositories, events, hooks, and cross-plugin reads.',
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
    badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
    summary:
      'Identity, keys, raw blobs, encryption, outbound mail, and write delegation.',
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
    <div className="space-y-12">
      <header className="space-y-4 border-b border-border/60 pb-8">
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
        <h1 className="flex items-center gap-3 text-4xl font-bold tracking-tight text-foreground">
          <Puzzle className="size-9 shrink-0 text-primary" aria-hidden="true" />
          Plugins &amp; Marketplace
        </h1>
        <p className="max-w-[68ch] text-lg leading-relaxed text-muted-foreground">
          Extend LogyxCode with capability-guarded ESM plugins, native workspace
          UI slots, structured{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground">
            PluginUiView
          </code>{' '}
          results, and transparent trust enforcement.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Button asChild variant="solid" size="sm">
            <a href="#submit-marketplace">Submit to Marketplace</a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="#verification-policy">Verification Policy</a>
          </Button>
        </div>
      </header>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="quickstart"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <FileCode2 className="size-5 text-primary" aria-hidden="true" />
            Quick-Start Templates
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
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

          <TabsContent value="manifest" className="mt-4 space-y-3">
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Declares identity, permissions, actions, and flat{' '}
              <code className="font-mono text-foreground">uiContributions</code>{' '}
              fields matching{' '}
              <code className="font-mono text-foreground">
                @logyx/plugin-sdk
              </code>
              . Prefix <code className="font-mono text-foreground">core.*</code>{' '}
              and{' '}
              <code className="font-mono text-foreground">logyx.core.*</code>{' '}
              are reserved.
            </p>
            <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-muted/40 px-4 py-2">
                <span className="truncate font-mono text-xs font-medium text-muted-foreground">
                  manifest.json
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
                  onClick={() => handleCopy(MANIFEST_TEMPLATE, 'manifest')}
                >
                  {copiedId === 'manifest' ? (
                    <Check
                      className="size-3.5 text-emerald-500"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copiedId === 'manifest' ? 'Copied' : 'Copy JSON'}
                </Button>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                {MANIFEST_TEMPLATE}
              </pre>
            </div>
          </TabsContent>

          <TabsContent value="entry" className="mt-4 space-y-3">
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Returns a structured{' '}
              <code className="font-mono text-foreground">
                logyx.ui.view.v1
              </code>{' '}
              payload with <code className="font-mono text-foreground">metrics</code>,{' '}
              <code className="font-mono text-foreground">markdown</code>,{' '}
              <code className="font-mono text-foreground">items</code> (each
              requiring <code className="font-mono text-foreground">id</code>),{' '}
              <code className="font-mono text-foreground">actions</code>, or{' '}
              <code className="font-mono text-foreground">openDocumentId</code>.
            </p>
            <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-muted/40 px-4 py-2">
                <span className="truncate font-mono text-xs font-medium text-muted-foreground">
                  entry.js — defineLogyxPlugin
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
                  onClick={() => handleCopy(ENTRY_TEMPLATE, 'entry')}
                >
                  {copiedId === 'entry' ? (
                    <Check
                      className="size-3.5 text-emerald-500"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copiedId === 'entry' ? 'Copied' : 'Copy JS'}
                </Button>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                {ENTRY_TEMPLATE}
              </pre>
            </div>
          </TabsContent>
        </Tabs>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="ui-slots"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <Layers className="size-5 text-primary" aria-hidden="true" />
            Workspace UI Slots
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Plugins attach actions declaratively via{' '}
            <code className="font-mono text-foreground">uiContributions</code>{' '}
            and LogyxCode renders them with native UI primitives.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {UI_SLOTS.map((item) => (
            <Card key={item.slot} className="border-border/70 bg-card/60">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                    {item.slot}
                  </code>
                  <span className="text-xs text-muted-foreground">
                    {item.location}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-muted-foreground">
                {item.desc}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="plugin-ui-view"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <LayoutTemplate
              className="size-5 text-primary"
              aria-hidden="true"
            />
            Structured <code className="font-mono text-xl">PluginUiView</code>
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Queries and commands can return a{' '}
            <code className="font-mono text-foreground">logyx.ui.view.v1</code>{' '}
            object directly—or nested under{' '}
            <code className="font-mono text-foreground">{'{ uiView }'}</code>
            —so LogyxCode renders native metrics, lists, Markdown, and follow-up
            actions without arbitrary HTML injection.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-border/70">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-auto px-4 py-2.5 whitespace-normal">
                  Field
                </TableHead>
                <TableHead className="h-auto px-4 py-2.5 whitespace-normal">
                  Type
                </TableHead>
                <TableHead className="h-auto px-4 py-2.5 whitespace-normal">
                  Purpose
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs text-muted-foreground">
              {UI_VIEW_FIELDS.map((row) => (
                <TableRow key={row.field}>
                  <TableCell className="px-4 py-2.5 font-mono font-medium text-foreground whitespace-normal">
                    {row.field}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono whitespace-normal">
                    {row.type}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 leading-relaxed whitespace-normal">
                    {row.note}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="capabilities"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            Capability Risk Overview (30 Total)
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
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

        <div className="space-y-8">
          {CAPABILITY_GROUPS.map((group) => (
            <div key={group.tier} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5 border-b border-border/60 pb-2">
                <Badge variant="outline" className={group.badgeClass}>
                  {group.tier}
                </Badge>
                <span className="text-xs font-medium text-muted-foreground">
                  {group.count} capabilities
                </span>
                <span className="text-xs text-muted-foreground">
                  — {group.summary}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((cap) => (
                  <div
                    key={cap.id}
                    className="rounded-lg border border-border/70 bg-card p-3"
                  >
                    <code className="font-mono text-xs font-medium text-foreground">
                      {cap.id}
                    </code>
                    <p className="mt-1 text-xs leading-snug text-muted-foreground">
                      {cap.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="local-sideloading"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <FolderOpen className="size-5 text-primary" aria-hidden="true" />
            Local Folder Sideloading
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Develop and test extensions offline before submitting them to the
            public Marketplace.
          </p>
        </div>

        <Card className="border-border/60 bg-muted/25">
          <CardContent className="space-y-3 py-5 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-[68ch]">
              Place <code className="font-mono text-foreground">manifest.json</code>{' '}
              (max 64 KiB) and your self-contained ESM bundle (max 2 MiB) inside
              a folder named after your plugin ID, then open{' '}
              <strong className="font-medium text-foreground">
                Settings → Extensions → Plugins &amp; Marketplace
              </strong>{' '}
              to sideload it.
            </p>
            <p className="max-w-[68ch]">
              Desktop copies validated files into{' '}
              <code className="font-mono text-foreground">
                .logyx/plugins/&lt;id&gt;/
              </code>
              , rejects symlink escapes and reserved prefixes, and marks local
              sideloads as{' '}
              <code className="font-mono text-foreground">unverified</code>{' '}
              until explicitly approved. See the{' '}
              <Link
                href="/docs/desktop"
                className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
              >
                Desktop Storage Guide
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </section>

      <Separator />

      <section className="space-y-5">
        <div className="space-y-1">
          <h2
            id="submit-marketplace"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <Send className="size-5 text-primary" aria-hidden="true" />
            Submit to the Marketplace
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Publish reviewed extensions for Desktop and Web users, or sideload
            internally from a local folder.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {SUBMISSION_STEPS.map((item) => (
            <Card key={item.step} className="border-border/70 bg-card/60">
              <CardHeader>
                <Badge variant="outline" className="w-fit font-mono text-xs">
                  Step {item.step}
                </Badge>
                <CardTitle className="pt-1 text-base">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-muted-foreground">
                {item.body}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-6">
        <div className="space-y-1">
          <h2
            id="verification-policy"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            3-Tier Trust &amp; Verification Policy
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Every Marketplace and local plugin is classified into one of three
            enforcement states.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="border-emerald-500/25 bg-emerald-500/5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="size-5 text-emerald-500"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">verified</CardTitle>
              </div>
              <CardDescription>SHA-256 Pinned</CardDescription>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Audited by the LogyxCode Security Review Team with its entry
              bundle pinned to a recorded SHA-256 hash. Hash mismatches prevent
              installation or execution.
            </CardContent>
          </Card>

          <Card className="border-amber-500/25 bg-amber-500/5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="size-5 text-amber-500"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">unverified</CardTitle>
              </div>
              <CardDescription>Explicit Risk Consent</CardDescription>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Local sideloads and unpinned community plugins require explicit
              user risk consent alongside capability approval before install or
              enable.
            </CardContent>
          </Card>

          <Card className="border-destructive/30 bg-destructive/5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldX
                  className="size-5 text-destructive"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">unsafe</CardTitle>
              </div>
              <CardDescription>Auto-Removed &amp; Blocked</CardDescription>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Revoked by advisory: automatically disabled, unregistered from the
              runtime, purged from{' '}
              <code className="font-mono text-foreground">.logyx/plugins/</code>
              , logged as a removal notice, and blocked from re-install.
            </CardContent>
          </Card>
        </div>

        <Card className="border-border/70 bg-card/60">
          <CardHeader>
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
                    className="mt-0.5 size-4 shrink-0 text-emerald-500"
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
