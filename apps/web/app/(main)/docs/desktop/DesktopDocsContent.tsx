'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  FolderOpen,
  FolderSync,
  HardDrive,
  KeyRound,
  Laptop,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const STORAGE_TREE = `<dataDir>/
├── .logyx/
│   ├── logyxcode.sqlite    # Local workspace database (WAL mode, FK ON)
│   ├── blobs/              # Binary attachments & uploaded assets
│   └── plugins/            # Installed third-party plugins & state
│       ├── plugins-state.json
│       └── <plugin-id>/
│           ├── manifest.json
│           └── entry.js
├── <Project>/              # Only created when Markdown Mirror is ON
│   └── <Folder>/
│       └── <Note>.md
└── assets/                 # Mirrored assets when Markdown Mirror is ON`;

const LOCAL_MCP_CLAUDE_CODE = `{
  "mcpServers": {
    "logyxcode-desktop": {
      "type": "http",
      "url": "http://127.0.0.1:47321/mcp",
      "headers": {
        "Authorization": "Bearer lyx_local_YOUR_TOKEN"
      }
    }
  }
}`;

const LOCAL_MCP_CURSOR = `{
  "mcpServers": {
    "logyxcode-desktop": {
      "url": "http://127.0.0.1:47321/mcp",
      "headers": {
        "Authorization": "Bearer lyx_local_YOUR_TOKEN"
      }
    }
  }
}`;

const LOCAL_MCP_ANTIGRAVITY = `{
  "mcpServers": {
    "logyxcode-desktop": {
      "serverUrl": "http://127.0.0.1:47321/mcp",
      "headers": {
        "Authorization": "Bearer lyx_local_YOUR_TOKEN"
      }
    }
  }
}`;

export function DesktopDocsContent() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success('Copied to clipboard');
      if (copyTimeoutRef.current !== null) {
        clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
        copyTimeoutRef.current = null;
      }, 2000);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  return (
    <div className="space-y-12">
      <header className="space-y-4 border-b border-border/60 pb-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 font-mono text-xs text-emerald-600 dark:text-emerald-400"
          >
            Local Unlimited · Free Forever
          </Badge>
          <Badge variant="outline" className="font-mono text-xs">
            SQLite WAL
          </Badge>
          <Badge variant="secondary" className="font-mono text-xs">
            127.0.0.1:47321/mcp
          </Badge>
        </div>
        <h1 className="flex items-center gap-3 text-4xl font-bold tracking-tight text-foreground">
          <Laptop className="size-9 shrink-0 text-primary" aria-hidden="true" />
          Desktop App &amp; Local-First
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Run LogyxCode completely offline on your device with local SQLite
          storage, optional Obsidian-style Markdown mirroring, signed in-app
          auto-updates, flexible Cloud/Self-Hosted/LAN sync, and a built-in
          loopback MCP server.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Button asChild variant="solid" size="sm">
            <Link href="/download">Download Desktop App</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="#auto-updates">Auto-Updates</a>
          </Button>
        </div>
      </header>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="storage-layout"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <Database className="size-5 text-primary" aria-hidden="true" />
            Internal <code className="font-mono text-xl">.logyx/</code> Storage
            Layout
          </h2>
          <p className="text-sm text-muted-foreground">
            Engine files stay neatly isolated inside{' '}
            <code className="font-mono text-foreground">&lt;dataDir&gt;/.logyx/</code>{' '}
            so your chosen folder stays clean when browsing notes.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="flex items-center justify-between border-b border-border/60 bg-muted/40 px-4 py-2">
            <span className="font-mono text-xs text-muted-foreground">
              &lt;dataDir&gt;/.logyx/
            </span>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
            {STORAGE_TREE}
          </pre>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <code className="font-mono text-xs font-semibold text-foreground">
              logyxcode.sqlite
            </code>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Stores documents, Kanban boards, canvas elements, graph links, and
              sync state with WAL journaling and foreign keys enabled.
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <code className="font-mono text-xs font-semibold text-foreground">
              blobs/
            </code>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Holds uploaded binary files and embedded media directly on disk
              without cloud quota limits.
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <code className="font-mono text-xs font-semibold text-foreground">
              plugins/
            </code>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Contains validated third-party bundles and{' '}
              <code className="font-mono">plugins-state.json</code>. See the{' '}
              <Link
                href="/docs/plugins"
                className="text-primary underline underline-offset-4 hover:text-primary/80"
              >
                Plugins Guide
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="custom-directory"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <FolderOpen className="size-5 text-primary" aria-hidden="true" />
            Custom Storage Directory
          </h2>
          <p className="text-sm text-muted-foreground">
            Keep your workspace on an external drive, backup folder, or
            preferred local path.
          </p>
        </div>

        <div className="space-y-3 text-sm leading-7 text-muted-foreground">
          <p>
            Open{' '}
            <strong className="font-medium text-foreground">
              Settings → Storage &amp; Location
            </strong>{' '}
            and select{' '}
            <strong className="font-medium text-foreground">
              Choose Folder…
            </strong>
            . LogyxCode checkpoints SQLite WAL, copies{' '}
            <code className="font-mono text-foreground">.logyx/</code>{' '}
            atomically (database, <code className="font-mono">blobs/</code>, and{' '}
            <code className="font-mono">plugins/</code>), and swaps live storage
            handles without losing state.
          </p>
          <p>
            Pointing at a folder that already contains a{' '}
            <code className="font-mono text-foreground">.logyx/</code> database
            opens it directly. You can return to the default OS app data path
            anytime with{' '}
            <strong className="font-medium text-foreground">
              Reset to Default
            </strong>
            .
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="markdown-mirror"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <FolderSync className="size-5 text-primary" aria-hidden="true" />
            Obsidian-Style Markdown Vault Mirror
          </h2>
          <p className="text-sm text-muted-foreground">
            Opt-in two-way mirror for external editors like Obsidian, VS Code,
            or Finder.
          </p>
        </div>

        <p className="text-sm leading-7 text-muted-foreground">
          When enabled in{' '}
          <strong className="font-medium text-foreground">
            Settings → Storage &amp; Location
          </strong>
          , Desktop mirrors notes to{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
            &lt;Project&gt;/&lt;Folder&gt;/&lt;Note&gt;.md
          </code>{' '}
          and attachments to{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
            assets/
          </code>
          . External edits are watched and synced back into SQLite.
        </p>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            Mirrored <code className="font-mono">.md</code> notes and{' '}
            <code className="font-mono">assets/</code> are plaintext on disk so
            external apps can read them. Disable the mirror if you only want
            files inside <code className="font-mono">.logyx/</code>.
          </span>
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="sync-modes"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <Server className="size-5 text-primary" aria-hidden="true" />
            Cloud, Self-Hosted &amp; LAN Sync
          </h2>
          <p className="text-sm text-muted-foreground">
            Stay local-only forever, or link a workspace in{' '}
            <strong className="font-medium text-foreground">
              Settings → Server &amp; Sync
            </strong>
            .
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="border-border/70 bg-card/60">
            <CardHeader>
              <CardTitle className="text-base">LogyxCode Cloud</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Sync local workspaces with{' '}
              <code className="font-mono text-xs text-foreground">
                logyxcode.dev
              </code>{' '}
              for multi-device editing, web sharing, and team collaboration.
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/60">
            <CardHeader>
              <CardTitle className="text-base">Self-Hosted Server</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Point Desktop at your own LogyxCode API origin to keep full
              infrastructure control with outbox-backed offline sync.
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/60">
            <CardHeader>
              <CardTitle className="text-base">Local Network (LAN)</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Connect to a local API running on your machine or office LAN
              without routing data through the public internet.
            </CardContent>
          </Card>
        </div>

        <Card className="border-blue-500/20 bg-blue-500/5">
          <CardHeader className="flex flex-row items-center gap-3">
            <KeyRound className="size-5 text-blue-500" aria-hidden="true" />
            <CardTitle className="text-base">
              OAuth Users: Linking with a{' '}
              <code className="font-mono text-sm">lyx_live_</code> API Key
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-muted-foreground">
            If you sign in with GitHub or Google on the web, generate a Read
            &amp; Write API key (
            <code className="font-mono text-xs text-foreground">
              lyx_live_...
            </code>
            ) in{' '}
            <strong className="font-medium text-foreground">
              Settings → API Keys
            </strong>{' '}
            on <code className="font-mono text-xs">logyxcode.dev</code> (or your
            self-hosted server) and paste it into Desktop&apos;s{' '}
            <strong className="font-medium text-foreground">
              Server &amp; Sync
            </strong>{' '}
            tab to link and load your workspaces. Credentials are stored locally
            in a passwordless <code className="font-mono text-xs text-foreground">0o600</code>{' '}
            <code className="font-mono text-xs text-foreground">keystore.json</code>{' '}
            file (with one-time migration from legacy OS Keychain entries so
            macOS does not prompt on every launch).
          </CardContent>
        </Card>
      </section>

      <Separator />

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="auto-updates"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            Signed In-App Auto-Updates
          </h2>
          <p className="text-sm text-muted-foreground">
            Receive new Desktop releases directly inside the app without
            re-downloading installers manually.
          </p>
        </div>
        <div className="space-y-3 text-sm leading-7 text-muted-foreground">
          <p>
            Desktop checks GitHub Releases{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              latest.json
            </code>{' '}
            silently 5 seconds after startup (and anytime on demand under{' '}
            <strong className="font-medium text-foreground">
              Settings → Storage &amp; Location → Check for Updates
            </strong>
            ).
          </p>
          <p>
            Every update bundle is verified against LogyxCode&apos;s embedded
            minisign public key before installation and relaunch.
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="attachments"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <HardDrive className="size-5 text-primary" aria-hidden="true" />
            App-Wide Attachments &amp; Sandboxed Previewer
          </h2>
          <p className="text-sm text-muted-foreground">
            Attach and preview rich files directly from the File Tree or any
            Kanban ticket—online or offline.
          </p>
        </div>
        <div className="space-y-3 text-sm leading-7 text-muted-foreground">
          <p>
            Supported formats include images (incl.{' '}
            <code className="font-mono text-xs">avif</code>,{' '}
            <code className="font-mono text-xs">bmp</code>,{' '}
            <code className="font-mono text-xs">svg</code>), video (
            <code className="font-mono text-xs">mp4</code>,{' '}
            <code className="font-mono text-xs">webm</code>,{' '}
            <code className="font-mono text-xs">mov</code>,{' '}
            <code className="font-mono text-xs">mkv</code>), audio, PDFs, HTML,
            Markdown, CSV, JSON, plain text, and{' '}
            <code className="font-mono text-xs">.url</code> web bookmarks.
            Unsupported office binaries and executables (such as{' '}
            <code className="font-mono text-xs">.docx</code>,{' '}
            <code className="font-mono text-xs">.xlsx</code>,{' '}
            <code className="font-mono text-xs">.pptx</code>,{' '}
            <code className="font-mono text-xs">.exe</code>) are rejected.
          </p>
          <p>
            HTML previews render inside a strict{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              &lt;iframe sandbox=&quot;&quot;&gt;
            </code>{' '}
            alongside a Source tab, and binary blobs sync automatically with
            linked Cloud/Self-Hosted workspaces.
          </p>
        </div>
      </section>

      <Separator />

      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="local-mcp"
              className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
            >
              <Terminal className="size-5 text-primary" aria-hidden="true" />
              Built-in Local MCP Server
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Desktop includes an opt-in loopback MCP server on{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                http://127.0.0.1:47321/mcp
              </code>{' '}
              secured with a generated{' '}
              <code className="font-mono text-xs text-foreground">
                lyx_local_...
              </code>{' '}
              token stored in the local <code className="font-mono text-xs text-foreground">0o600</code>{' '}
              keystore file.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/docs/mcp">Full MCP Guide →</Link>
          </Button>
        </div>

        <Tabs defaultValue="claude-code" className="w-full">
          <TabsList>
            <TabsTrigger value="claude-code">Claude Code</TabsTrigger>
            <TabsTrigger value="cursor">Cursor</TabsTrigger>
            <TabsTrigger value="antigravity">Antigravity</TabsTrigger>
          </TabsList>

          {(
            [
              {
                id: 'claude-code',
                file: '.mcp.json',
                code: LOCAL_MCP_CLAUDE_CODE,
              },
              {
                id: 'cursor',
                file: '~/.cursor/mcp.json',
                code: LOCAL_MCP_CURSOR,
              },
              {
                id: 'antigravity',
                file: 'mcp_config.json',
                code: LOCAL_MCP_ANTIGRAVITY,
              },
            ] as const
          ).map((item) => (
            <TabsContent key={item.id} value={item.id} className="mt-4 space-y-3">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Enable the server in{' '}
                <strong className="font-medium text-foreground">
                  Settings → API Keys
                </strong>{' '}
                and copy your local bearer token.
              </p>
              <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-muted/40 px-4 py-2">
                  <span className="truncate font-mono text-xs font-medium text-muted-foreground">
                    {item.file}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
                    onClick={() => void handleCopy(item.code, item.id)}
                  >
                    {copiedId === item.id ? (
                      <Check
                        className="size-3.5 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copiedId === item.id ? 'Copied' : 'Copy JSON'}
                  </Button>
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                  {item.code}
                </pre>
              </div>
            </TabsContent>
          ))}
        </Tabs>

        <Card className="border-border/60 bg-muted/25">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2.5">
              <HardDrive
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                Need remote cloud MCP over SSE with{' '}
                <code className="font-mono text-foreground">lyx_live_</code>{' '}
                keys?
              </span>
            </div>
            <Link
              href="/docs/mcp"
              className="flex items-center gap-1.5 font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              View Cloud &amp; Stdio MCP Docs
            </Link>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
