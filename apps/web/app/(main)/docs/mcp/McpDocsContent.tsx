'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Terminal,
  Copy,
  Check,
  Cpu,
  Laptop,
  Command as CommandIcon,
  Globe,
  ShieldAlert,
  Info,
  ExternalLink,
  BookOpen,
  Code,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import MacWindow from '@/components/MacWindow';
import { SUPABASE_MEDIA_BASE } from '@/components/home/NeuralLogoHero';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';

const HOSTED_MCP_URL = 'https://api.logyxcode.dev/mcp';

export function McpDocsContent() {
  const [copiedStates, setCopiedStates] = useState<Record<string, boolean>>({});
  const [showLocalDev, setShowLocalDev] = useState(false);
  const copyTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  useEffect(() => {
    const timeouts = copyTimeoutsRef.current;
    return () => {
      for (const timer of timeouts.values()) {
        clearTimeout(timer);
      }
      timeouts.clear();
    };
  }, []);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStates((prev) => ({ ...prev, [id]: true }));
      toast.success('Copied to clipboard');
      const existing = copyTimeoutsRef.current.get(id);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        setCopiedStates((prev) => ({ ...prev, [id]: false }));
        copyTimeoutsRef.current.delete(id);
      }, 2000);
      copyTimeoutsRef.current.set(id, timer);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  const tabs = [
    {
      id: 'claude-desktop',
      label: 'Claude Desktop',
      icon: <Laptop className="size-3.5" aria-hidden="true" />,
    },
    {
      id: 'cursor',
      label: 'Cursor',
      icon: <Terminal className="size-3.5" aria-hidden="true" />,
    },
    {
      id: 'claude-code',
      label: 'Claude Code',
      icon: <CommandIcon className="size-3.5" aria-hidden="true" />,
    },
    {
      id: 'antigravity',
      label: 'Antigravity',
      icon: <Cpu className="size-3.5" aria-hidden="true" />,
    },
    {
      id: 'codex',
      label: 'Codex (SSE)',
      icon: <Globe className="size-3.5" aria-hidden="true" />,
    },
  ] as const;

  const claudeDesktopConfig = `{
  "mcpServers": {
    "logyxcode": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "${HOSTED_MCP_URL}",
        "--header",
        "Authorization: Bearer lyx_live_YOUR_API_KEY"
      ]
    }
  }
}`;

  const cursorCommand = `npx -y mcp-remote ${HOSTED_MCP_URL} --header "Authorization: Bearer lyx_live_YOUR_API_KEY"`;

  const claudeCodeCommand = `claude mcp add logyxcode -- npx -y mcp-remote ${HOSTED_MCP_URL} --header "Authorization: Bearer lyx_live_YOUR_API_KEY"`;

  const antigravityConfig = `{
  "mcpServers": {
    "logyxcode": {
      "$typeName": "exa.cascade_plugins_pb.CascadePluginCommandTemplate",
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "${HOSTED_MCP_URL}",
        "--header",
        "Authorization: Bearer lyx_live_YOUR_API_KEY"
      ],
      "env": {}
    }
  }
}`;

  const localClaudeDesktopConfig = `{
  "mcpServers": {
    "logyxcode": {
      "command": "node",
      "args": [
        "C:/path/to/LogyxCode/apps/mcp/dist/index.js",
        "--stdio"
      ],
      "env": {
        "MCP_TOKEN": "Bearer lyx_live_YOUR_API_KEY",
        "API_URL": "http://localhost:8000/graphql"
      }
    }
  }
}`;

  const localCursorWindowsCommand = `cmd /C "set MCP_TOKEN=Bearer lyx_live_YOUR_API_KEY&& set API_URL=http://localhost:8000/graphql&& node C:/path/to/LogyxCode/apps/mcp/dist/index.js --stdio"`;
  const localCursorUnixCommand = `env MCP_TOKEN="Bearer lyx_live_YOUR_API_KEY" API_URL="http://localhost:8000/graphql" node /absolute/path/to/LogyxCode/apps/mcp/dist/index.js --stdio`;

  return (
    <div className="space-y-12">
      <header className="space-y-4 border-b border-border/60 pb-8">
        <h1 className="flex items-center gap-3 text-4xl font-bold tracking-tight text-foreground">
          <Cpu className="size-9 shrink-0 text-primary" aria-hidden="true" />
          MCP Server Integration
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Connect your AI agents, code editors, and LLM workspaces directly to
          the LogyxCode online service or Desktop loopback server across{' '}
          <strong className="font-medium text-foreground">
            51 MCP tools in 14 domains
          </strong>{' '}
          (Workspaces, Projects, Folders, Documents, Bookmarks, Thoughts Board,
          Fokeras, Kanban, Search, Notifications, Trash, Users, Health, and
          GraphQL).
        </p>
      </header>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2
            id="demo-video"
            className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
          >
            Watch the 51-Tool MCP Server in Action
          </h2>
          <p className="text-sm text-muted-foreground">
            See an AI coding agent connect via Cloud HTTPS or Desktop Local MCP,
            read an RFC and its graph backlinks, update the Thoughts Board, and
            move a linked Kanban ticket to In Review.
          </p>
        </div>
        <div className="w-full max-w-4xl">
          <MacWindow ratio={16 / 9} title="logyxcode-51-tool-mcp-demo.mp4">
            <video
              controls
              playsInline
              preload="metadata"
              poster={`${SUPABASE_MEDIA_BASE}/poster-mcp.png`}
              src={`${SUPABASE_MEDIA_BASE}/mcp-demo.mp4`}
              className="size-full bg-obsidian object-contain"
              aria-label="LogyxCode 51-Tool MCP Server agent demo video"
            />
          </MacWindow>
        </div>
      </section>

      <section className="space-y-4">
        <h2
          id="prerequisites"
          className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
        >
          Before you begin
        </h2>
        <Callout
          variant="info"
          icon={<Info />}
          title="Generate an API key"
          className="text-muted-foreground"
        >
          <p className="text-sm text-muted-foreground">
            You need a developer access token to authenticate the MCP connection
            with the LogyxCode API. Open{' '}
            <Link
              href="/profile"
              className="inline-flex items-center gap-0.5 font-medium text-blue-700 underline underline-offset-4 hover:opacity-80 dark:text-blue-300"
            >
              Settings → API Keys{' '}
              <ExternalLink className="size-3" aria-hidden="true" />
            </Link>{' '}
            and generate an <strong>MCP API Key</strong>. Keep it secret.
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-300">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            Remember to prefix your API Key with{' '}
            <code className="rounded bg-amber-500/15 px-1 py-0.5 text-xs font-semibold">
              Bearer{' '}
            </code>{' '}
            when providing it in configurations.
          </p>
        </Callout>
      </section>

      <section className="space-y-6">
        <div className="space-y-1">
          <h2
            id="client-setup"
            className="scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground"
          >
            Connect Your AI Client
          </h2>
          <p className="text-sm text-muted-foreground">
            Select your editor or CLI client below for copy-ready SSE or
            stdio-to-SSE bridge configuration. Examples target the hosted
            endpoint{' '}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">
              {HOSTED_MCP_URL}
            </code>
            —replace it with your self-hosted MCP server URL if running your own
            deployment.
          </p>
        </div>

        <Tabs defaultValue="claude-desktop" className="w-full">
          <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                {tab.icon}
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="claude-desktop" className="mt-4 space-y-6">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Claude Desktop Configuration
              </h3>
              <p className="text-sm text-muted-foreground">
                Instruct Claude Desktop to connect to the LogyxCode online
                service using the stdio-to-SSE bridge.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">
                1. Open Claude Desktop Configuration File
              </h4>
              <p className="text-sm text-muted-foreground">
                Depending on your operating system, open (or create) the
                following configuration file:
              </p>
              <div className="grid gap-2 rounded-xl border border-border/70 bg-card p-4 font-mono text-xs text-foreground">
                <div>
                  <span className="font-bold text-primary">Windows:</span>{' '}
                  %APPDATA%\Claude\claude_desktop_config.json
                </div>
                <div>
                  <span className="font-bold text-primary">macOS:</span>{' '}
                  ~/Library/Application
                  Support/Claude/claude_desktop_config.json
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">
                2. Add the Server Configuration
              </h4>
              <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    claude_desktop_config.json
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handleCopy(claudeDesktopConfig, 'claude-desktop')
                    }
                    className="h-7 gap-1.5"
                  >
                    {copiedStates['claude-desktop'] ? (
                      <Check
                        className="size-3.5 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copiedStates['claude-desktop'] ? 'Copied' : 'Copy JSON'}
                  </Button>
                </div>
                <pre className="select-all overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                  {claudeDesktopConfig}
                </pre>
              </div>
              <p className="text-xs text-muted-foreground">
                Make sure to replace{' '}
                <code className="rounded bg-muted px-1 text-primary">
                  YOUR_API_KEY
                </code>{' '}
                with your generated developer key.
              </p>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-4">
              <h4 className="text-sm font-semibold text-foreground">
                3. Restart Claude Desktop
              </h4>
              <p className="text-sm text-muted-foreground">
                Relaunch Claude Desktop. If the connection is successful, you
                will see a plug/hammer icon representing the LogyxCode tools.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="cursor" className="mt-4 space-y-6">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Cursor IDE Integration
              </h3>
              <p className="text-sm text-muted-foreground">
                Add LogyxCode tools directly to your Cursor chat context.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">
                1. Open MCP settings
              </h4>
              <p className="text-sm text-muted-foreground">
                In Cursor, navigate to{' '}
                <strong>Settings &gt; Features &gt; MCP</strong> and click{' '}
                <strong>+ Add New MCP Server</strong>.
              </p>
            </div>

            <div className="space-y-3 border-t border-border/60 pt-4">
              <h4 className="text-sm font-semibold text-foreground">
                2. Server Configuration Details
              </h4>
              <p className="text-sm text-muted-foreground">
                Choose <strong>command</strong> as the connection type and use
                the following parameters:
              </p>
              <ul className="list-inside list-disc space-y-1.5 pl-2 text-sm text-muted-foreground">
                <li>
                  <strong>Name:</strong>{' '}
                  <code className="rounded bg-muted px-1 text-xs text-primary">
                    logyxcode
                  </code>
                </li>
                <li>
                  <strong>Type:</strong>{' '}
                  <code className="rounded bg-muted px-1 text-xs text-primary">
                    command
                  </code>
                </li>
              </ul>
              <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    command
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopy(cursorCommand, 'cursor-cmd')}
                    className="h-7 gap-1.5"
                  >
                    {copiedStates['cursor-cmd'] ? (
                      <Check
                        className="size-3.5 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copiedStates['cursor-cmd'] ? 'Copied' : 'Copy Command'}
                  </Button>
                </div>
                <pre className="select-all overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                  {cursorCommand}
                </pre>
              </div>
              <p className="text-xs text-muted-foreground">
                Make sure to replace{' '}
                <code className="rounded bg-muted px-1 text-primary">
                  YOUR_API_KEY
                </code>{' '}
                with your generated developer key.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="claude-code" className="mt-4 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Claude Code (CLI) Installation
              </h3>
              <p className="text-sm text-muted-foreground">
                Install the LogyxCode MCP server inside the Claude Code terminal
                agent.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Run the following CLI command inside your terminal session to
              register the server:
            </p>
            <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
              <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-2">
                <span className="font-mono text-xs text-muted-foreground">
                  Register command
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void handleCopy(claudeCodeCommand, 'clacode-cmd')
                  }
                  className="h-7 gap-1.5"
                >
                  {copiedStates['clacode-cmd'] ? (
                    <Check
                      className="size-3.5 text-emerald-500"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copiedStates['clacode-cmd'] ? 'Copied' : 'Copy Command'}
                </Button>
              </div>
              <pre className="select-all overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                {claudeCodeCommand}
              </pre>
            </div>
            <p className="text-xs text-muted-foreground">
              Make sure to replace{' '}
              <code className="rounded bg-muted px-1 text-primary">
                YOUR_API_KEY
              </code>{' '}
              with your generated developer key.
            </p>
          </TabsContent>

          <TabsContent value="antigravity" className="mt-4 space-y-6">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Antigravity IDE &amp; CLI Config
              </h3>
              <p className="text-sm text-muted-foreground">
                Configure the LogyxCode MCP server for use in your Antigravity
                workflows.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">
                1. Open settings config
              </h4>
              <p className="text-sm text-muted-foreground">
                Open your custom MCP configuration file:
                <code className="mt-1.5 block w-fit rounded-md border border-border/70 bg-card px-2.5 py-1.5 font-mono text-xs text-primary">
                  ~/.gemini/config/mcp_config.json
                </code>
              </p>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-4">
              <h4 className="text-sm font-semibold text-foreground">
                2. Register the server
              </h4>
              <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    mcp_config.json
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handleCopy(antigravityConfig, 'antigravity')
                    }
                    className="h-7 gap-1.5"
                  >
                    {copiedStates['antigravity'] ? (
                      <Check
                        className="size-3.5 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    Copy JSON
                  </Button>
                </div>
                <pre className="select-all overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                  {antigravityConfig}
                </pre>
              </div>
              <p className="text-xs text-muted-foreground">
                Make sure to replace{' '}
                <code className="rounded bg-muted px-1 text-primary">
                  YOUR_API_KEY
                </code>{' '}
                with your generated developer key.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="codex" className="mt-4 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Codex Integration (SSE Transport)
              </h3>
              <p className="text-sm text-muted-foreground">
                Connect Codex directly to the LogyxCode remote server via
                Server-Sent Events (SSE) HTTP transport.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              In your Codex client, configure a new SSE MCP server connection:
            </p>
            <ul className="list-inside list-disc space-y-2 pl-2 text-sm text-muted-foreground">
              <li>
                <strong>SSE Endpoint URL:</strong>{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-primary">
                  {HOSTED_MCP_URL}
                </code>
              </li>
              <li>
                <strong>Headers:</strong> Add an authorization header to
                authenticate:
                <div className="mt-1.5 w-fit rounded-lg border border-border/70 bg-card px-3 py-2 font-mono text-xs text-foreground">
                  &quot;Authorization&quot;: &quot;Bearer
                  lyx_live_YOUR_API_KEY&quot;
                </div>
              </li>
            </ul>
          </TabsContent>
        </Tabs>
      </section>

      <section className="space-y-4 border-t border-border/60 pt-8">
        <div className="space-y-1">
          <h2
            id="local-development"
            className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
          >
            <Code className="size-5 text-primary" aria-hidden="true" />
            Local Development &amp; Self-Hosting
          </h2>
          <p className="text-sm text-muted-foreground">
            Running a local clone of LogyxCode? Spawn{' '}
            <code className="font-mono text-foreground">
              apps/mcp/dist/index.js
            </code>{' '}
            over stdio or connect to your Desktop loopback endpoint documented
            in the{' '}
            <Link
              href="/docs/desktop#local-mcp"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              Desktop App guide
            </Link>{' '}
            (or{' '}
            <Link
              href="/download"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              download Desktop
            </Link>
            ).
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowLocalDev((prev) => !prev)}
        >
          {showLocalDev
            ? 'Hide Local Development Configs'
            : 'Show Local Development Configs'}
        </Button>

        <AnimatePresence>
          {showLocalDev && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-4 space-y-6 overflow-hidden border-l border-border/70 pl-6"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase text-primary">
                    Local Claude Desktop JSON
                  </h3>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handleCopy(localClaudeDesktopConfig, 'local-claude')
                    }
                    className="h-7 gap-1 text-xs"
                  >
                    {copiedStates['local-claude'] ? (
                      <Check
                        className="size-3 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3" aria-hidden="true" />
                    )}
                    {copiedStates['local-claude'] ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-3 font-mono text-xs">
                  {localClaudeDesktopConfig}
                </pre>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase text-primary">
                  Local Cursor command line
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        Windows Command
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          void handleCopy(
                            localCursorWindowsCommand,
                            'local-cur-win',
                          )
                        }
                        className="h-6 gap-1 text-[11px]"
                      >
                        {copiedStates['local-cur-win'] ? (
                          <Check
                            className="size-3 text-emerald-500"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="size-3" aria-hidden="true" />
                        )}
                        {copiedStates['local-cur-win'] ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-2.5 font-mono text-[10px]">
                      {localCursorWindowsCommand}
                    </pre>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        macOS / Linux Command
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          void handleCopy(
                            localCursorUnixCommand,
                            'local-cur-unix',
                          )
                        }
                        className="h-6 gap-1 text-[11px]"
                      >
                        {copiedStates['local-cur-unix'] ? (
                          <Check
                            className="size-3 text-emerald-500"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="size-3" aria-hidden="true" />
                        )}
                        {copiedStates['local-cur-unix'] ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-2.5 font-mono text-[10px]">
                      {localCursorUnixCommand}
                    </pre>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="space-y-6 border-t border-border/60 pt-8">
        <h2
          id="troubleshooting"
          className="flex scroll-mt-24 items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"
        >
          <BookOpen className="size-5 text-primary" aria-hidden="true" />
          Common Issues &amp; Troubleshooting
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-border/70 bg-card/40">
            <CardHeader>
              <CardTitle className="text-base">
                Command failed with &quot;No active session&quot; or
                &quot;Unauthorized&quot;
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Make sure your{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-xs text-primary">
                Authorization
              </code>{' '}
              header includes the word{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-xs font-bold text-primary">
                Bearer{' '}
              </code>{' '}
              (with a space) followed by your actual API Key. E.g.{' '}
              <code className="select-all text-xs">Bearer lyx_live_...</code>.
            </CardContent>
          </Card>
          <Card className="border-border/70 bg-card/40">
            <CardHeader>
              <CardTitle className="text-base">
                JSON configuration errors
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              Windows uses backslashes for paths, which can get unescaped in
              JSON. If you are configuring a local file path, use forward
              slashes (e.g.{' '}
              <code className="text-xs">
                C:/path/to/logyxcode/apps/mcp/dist/index.js
              </code>
              ) inside JSON configuration files.
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

export default McpDocsContent;
