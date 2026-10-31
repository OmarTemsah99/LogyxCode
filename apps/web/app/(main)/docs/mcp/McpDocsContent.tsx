'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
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
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';

type TabId =
  | 'claude-desktop'
  | 'cursor'
  | 'claude-code'
  | 'antigravity'
  | 'codex';

export function McpDocsContent() {
  const [copiedStates, setCopiedStates] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<TabId>('claude-desktop');
  const [showLocalDev, setShowLocalDev] = useState(false);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedStates((prev) => ({ ...prev, [id]: true }));
    toast.success('Copied to clipboard');
    setTimeout(() => {
      setCopiedStates((prev) => ({ ...prev, [id]: false }));
    }, 2000);
  };

  const tabs = [
    {
      id: 'claude-desktop',
      label: 'Claude Desktop',
      icon: <Laptop className="h-4 w-4" />,
    },
    { id: 'cursor', label: 'Cursor', icon: <Terminal className="h-4 w-4" /> },
    {
      id: 'claude-code',
      label: 'Claude Code',
      icon: <CommandIcon className="h-4 w-4" />,
    },
    {
      id: 'antigravity',
      label: 'Antigravity',
      icon: <Cpu className="h-4 w-4" />,
    },
    { id: 'codex', label: 'Codex (SSE)', icon: <Globe className="h-4 w-4" /> },
  ] as const;

  // ---------------------------------------------------------------------------
  // ONLINE SERVICE CONFIGURATIONS (https://logyxcode.onrender.com/mcp)
  // ---------------------------------------------------------------------------

  const claudeDesktopConfig = `{
  "mcpServers": {
    "logyxcode": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://logyxcode.onrender.com/mcp",
        "--header",
        "Authorization: Bearer lyx_live_YOUR_API_KEY"
      ]
    }
  }
}`;

  const cursorCommand = `npx -y mcp-remote https://logyxcode.onrender.com/mcp --header "Authorization: Bearer lyx_live_YOUR_API_KEY"`;

  const claudeCodeCommand = `claude mcp add logyxcode -- npx -y mcp-remote https://logyxcode.onrender.com/mcp --header "Authorization: Bearer lyx_live_YOUR_API_KEY"`;

  const antigravityConfig = `{
  "mcpServers": {
    "logyxcode": {
      "$typeName": "exa.cascade_plugins_pb.CascadePluginCommandTemplate",
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://logyxcode.onrender.com/mcp",
        "--header",
        "Authorization: Bearer lyx_live_YOUR_API_KEY"
      ],
      "env": {}
    }
  }
}`;

  // ---------------------------------------------------------------------------
  // LOCAL DEVELOPMENT CONFIGURATIONS (http://localhost:3002/mcp)
  // ---------------------------------------------------------------------------

  const localClaudeDesktopConfig = `{
  "mcpServers": {
    "logyxcode": {
      "command": "node",
      "args": [
        "C:/Users/shine/WebProjects/LogyxCode/apps/mcp/dist/index.js",
        "--stdio"
      ],
      "env": {
        "MCP_TOKEN": "Bearer lyx_live_YOUR_API_KEY",
        "API_URL": "http://localhost:8000/graphql"
      }
    }
  }
}`;

  const localCursorWindowsCommand = `cmd /C "set MCP_TOKEN=Bearer lyx_live_YOUR_API_KEY&& set API_URL=http://localhost:8000/graphql&& node C:/Users/shine/WebProjects/LogyxCode/apps/mcp/dist/index.js --stdio"`;
  const localCursorUnixCommand = `env MCP_TOKEN="Bearer lyx_live_YOUR_API_KEY" API_URL="http://localhost:8000/graphql" node /absolute/path/to/LogyxCode/apps/mcp/dist/index.js --stdio`;

  return (
    <div className="container mx-auto py-20 px-6 max-w-5xl">
      <div className="mb-10 flex flex-col gap-4">
        <Link
          href="/docs"
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors w-fit"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Documentation
        </Link>
        <div>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 tracking-tight flex items-center gap-3">
            <Cpu className="h-10 w-10 text-primary" />
            MCP Server Integration
          </h1>
          <p className="text-xl text-muted-foreground">
            Connect your AI agents, code editors, and LLM workspaces directly to
            the LogyxCode online service using the Model Context Protocol (MCP).
          </p>
        </div>
      </div>

      {/* Info Callout */}
      <Card className="border-blue-500/20 bg-blue-500/5 backdrop-blur-sm mb-12">
        <CardHeader className="flex flex-row items-center gap-3 pb-2">
          <div className="p-1.5 rounded bg-blue-500/10 text-blue-500">
            <Info className="h-5 w-5" />
          </div>
          <CardTitle className="text-base font-semibold text-blue-400">
            Before you begin
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            You need a developer access token to authenticate the MCP connection
            with the LogyxCode API. Go to your{' '}
            <Link
              href="/profile"
              className="text-primary hover:underline inline-flex items-center gap-0.5"
            >
              Profile settings <ExternalLink className="h-3 w-3" />
            </Link>{' '}
            and generate an <strong>MCP API Key</strong>. Keep it secret.
          </p>
          <p className="text-yellow-500/90 flex items-center gap-1.5 mt-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Remember to prefix your API Key with{' '}
            <code className="bg-yellow-500/10 px-1 py-0.5 rounded text-xs font-semibold">
              Bearer{' '}
            </code>{' '}
            when providing it in configurations.
          </p>
        </CardContent>
      </Card>

      {/* Animated Tab Bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 w-full bg-background/50 border border-primary/10 p-1.5 rounded-xl gap-1.5 mb-8">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'relative py-2.5 flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors duration-200 outline-none select-none cursor-pointer',
                isActive
                  ? 'text-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground',
                tab.id === 'codex' && 'col-span-2 md:col-span-1',
              )}
            >
              {isActive && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute inset-0 bg-background dark:bg-primary/10 border border-primary/10 dark:border-primary/20 rounded-lg shadow-sm"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                {tab.icon}
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Animated Content Panels */}
      <div className="relative overflow-visible">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
          >
            {activeTab === 'claude-desktop' && (
              <Card className="border-primary/10 bg-card/30 backdrop-blur-md">
                <CardHeader>
                  <CardTitle>Claude Desktop Configuration</CardTitle>
                  <CardDescription>
                    Instruct Claude Desktop to connect to the LogyxCode online
                    service using the stdio-to-SSE bridge.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">
                      1. Open Claude Desktop Configuration File
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Depending on your operating system, open (or create) the
                      following configuration file:
                    </p>
                    <div className="grid gap-2 text-xs font-mono bg-muted/50 p-4 rounded-lg">
                      <div>
                        <span className="text-primary font-bold">Windows:</span>{' '}
                        %APPDATA%\Claude\claude_desktop_config.json
                      </div>
                      <div>
                        <span className="text-primary font-bold">macOS:</span>{' '}
                        ~/Library/Application
                        Support/Claude/claude_desktop_config.json
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">
                        2. Add the Server Configuration
                      </h3>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          handleCopy(claudeDesktopConfig, 'claude-desktop')
                        }
                        className="h-8 gap-1.5"
                      >
                        {copiedStates['claude-desktop'] ? (
                          <Check className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedStates['claude-desktop']
                          ? 'Copied'
                          : 'Copy JSON'}
                      </Button>
                    </div>
                    <pre className="p-4 rounded-xl bg-muted/60 font-mono text-xs overflow-x-auto border border-primary/5 select-all">
                      {claudeDesktopConfig}
                    </pre>
                    <p className="text-xs text-muted-foreground">
                      Make sure to replace{' '}
                      <code className="bg-muted px-1 rounded text-primary">
                        YOUR_API_KEY
                      </code>{' '}
                      with your generated developer key.
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-primary/5">
                    <h3 className="text-sm font-semibold">
                      3. Restart Claude Desktop
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Relaunch Claude Desktop. If the connection is successful,
                      you will see a plug/hammer icon representing the LogyxCode
                      tools.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === 'cursor' && (
              <Card className="border-primary/10 bg-card/30 backdrop-blur-md">
                <CardHeader>
                  <CardTitle>Cursor IDE Integration</CardTitle>
                  <CardDescription>
                    Add LogyxCode tools directly to your Cursor chat context.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold">
                      1. Open MCP settings
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      In Cursor, navigate to{' '}
                      <strong>Settings &gt; Features &gt; MCP</strong> and click{' '}
                      <strong>+ Add New MCP Server</strong>.
                    </p>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-primary/5">
                    <h3 className="text-sm font-semibold">
                      2. Server Configuration Details
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Choose <strong>command</strong> as the connection type and
                      use the following parameters:
                    </p>

                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-semibold uppercase text-primary">
                            Config Fields
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleCopy(cursorCommand, 'cursor-cmd')
                            }
                            className="h-8 gap-1.5"
                          >
                            {copiedStates['cursor-cmd'] ? (
                              <Check className="h-3.5 w-3.5 text-green-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copy Command
                          </Button>
                        </div>
                        <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1.5 pl-2">
                          <li>
                            <strong>Name:</strong>{' '}
                            <code className="bg-muted px-1 rounded text-primary text-xs">
                              logyxcode
                            </code>
                          </li>
                          <li>
                            <strong>Type:</strong>{' '}
                            <code className="bg-muted px-1 rounded text-primary text-xs">
                              command
                            </code>
                          </li>
                          <li>
                            <strong>Command:</strong>
                          </li>
                        </ul>
                        <pre className="p-3 rounded-lg bg-muted/60 font-mono text-xs overflow-x-auto border border-primary/5 select-all">
                          {cursorCommand}
                        </pre>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Make sure to replace{' '}
                      <code className="bg-muted px-1 rounded text-primary">
                        YOUR_API_KEY
                      </code>{' '}
                      with your generated developer key.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === 'claude-code' && (
              <Card className="border-primary/10 bg-card/30 backdrop-blur-md">
                <CardHeader>
                  <CardTitle>Claude Code (CLI) Installation</CardTitle>
                  <CardDescription>
                    Install the LogyxCode MCP server inside the Claude Code
                    terminal agent.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">Register Server</h3>
                    <p className="text-sm text-muted-foreground">
                      Run the following CLI command inside your terminal session
                      to register the server:
                    </p>

                    <div className="space-y-4 mt-4">
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-semibold uppercase text-primary">
                            Register command
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleCopy(claudeCodeCommand, 'clacode-cmd')
                            }
                            className="h-8 gap-1.5"
                          >
                            {copiedStates['clacode-cmd'] ? (
                              <Check className="h-3.5 w-3.5 text-green-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copy Command
                          </Button>
                        </div>
                        <pre className="p-3 rounded-lg bg-muted/60 font-mono text-xs overflow-x-auto border border-primary/5 select-all">
                          {claudeCodeCommand}
                        </pre>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Make sure to replace{' '}
                      <code className="bg-muted px-1 rounded text-primary">
                        YOUR_API_KEY
                      </code>{' '}
                      with your generated developer key.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === 'antigravity' && (
              <Card className="border-primary/10 bg-card/30 backdrop-blur-md">
                <CardHeader>
                  <CardTitle>Antigravity IDE & CLI Config</CardTitle>
                  <CardDescription>
                    Configure the LogyxCode MCP server for use in your
                    Antigravity workflows.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">
                      1. Open settings config
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Open your custom MCP configuration file:
                      <code className="block bg-muted/50 p-2 rounded text-xs font-mono mt-1 text-primary w-fit">
                        ~/.gemini/config/mcp_config.json
                      </code>
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-primary/5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">
                        2. Register the server
                      </h3>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          handleCopy(antigravityConfig, 'antigravity')
                        }
                        className="h-8 gap-1.5"
                      >
                        {copiedStates['antigravity'] ? (
                          <Check className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy JSON
                      </Button>
                    </div>
                    <pre className="p-4 rounded-xl bg-muted/60 font-mono text-xs overflow-x-auto border border-primary/5 select-all">
                      {antigravityConfig}
                    </pre>
                    <p className="text-xs text-muted-foreground mt-2">
                      Make sure to replace{' '}
                      <code className="bg-muted px-1 rounded text-primary">
                        YOUR_API_KEY
                      </code>{' '}
                      with your generated developer key.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === 'codex' && (
              <Card className="border-primary/10 bg-card/30 backdrop-blur-md">
                <CardHeader>
                  <CardTitle>Codex Integration (SSE Transport)</CardTitle>
                  <CardDescription>
                    Connect Codex directly to the LogyxCode remote server via
                    Server-Sent Events (SSE) HTTP transport.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">
                      Connection parameters
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      In your Codex client, configure a new SSE MCP server
                      connection:
                    </p>
                    <ul className="list-disc list-inside text-sm text-muted-foreground space-y-2 pl-2">
                      <li>
                        <strong>SSE Endpoint URL:</strong>{' '}
                        <code className="bg-muted px-1.5 py-0.5 rounded font-mono text-primary text-xs">
                          https://logyxcode.onrender.com/mcp
                        </code>
                      </li>
                      <li>
                        <strong>Headers:</strong> Add an authorization header to
                        authenticate:
                        <div className="bg-muted/50 p-2 rounded-md font-mono text-xs text-foreground mt-1 w-fit border border-primary/5">
                          &quot;Authorization&quot;: &quot;Bearer
                          lyx_live_YOUR_API_KEY&quot;
                        </div>
                      </li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Local Development Accordion Toggle */}
      <div className="mt-12 border-t border-primary/10 pt-8">
        <button
          onClick={() => setShowLocalDev(!showLocalDev)}
          className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none"
        >
          <Code className="h-4 w-4" />
          {showLocalDev
            ? 'Hide Local Development Guide'
            : 'Show Local Development & Self-Hosting Guide'}
        </button>

        <AnimatePresence>
          {showLocalDev && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden mt-4 space-y-6 pl-6 border-l border-primary/10"
            >
              <p className="text-sm text-muted-foreground">
                If you are a developer running a local clone of LogyxCode on
                your system, configure your clients to spawn the local bundle
                from `apps/mcp/dist/index.js` or point to a local HTTP endpoint.
              </p>

              {/* Local Claude Desktop */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase text-primary">
                    Local Claude Desktop JSON
                  </h4>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      handleCopy(localClaudeDesktopConfig, 'local-claude')
                    }
                    className="h-7 text-xs gap-1"
                  >
                    {copiedStates['local-claude'] ? (
                      <Check className="h-3 w-3 text-green-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy
                  </Button>
                </div>
                <pre className="p-3 rounded-lg bg-muted/40 font-mono text-xs overflow-x-auto border border-primary/5">
                  {localClaudeDesktopConfig}
                </pre>
              </div>

              {/* Local Cursor Commands */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase text-primary">
                  Local Cursor command line
                </h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-muted-foreground">
                        Windows Command
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          handleCopy(localCursorWindowsCommand, 'local-cur-win')
                        }
                        className="h-6 text-[10px] gap-1"
                      >
                        {copiedStates['local-cur-win'] ? (
                          <Check className="h-3 w-3 text-green-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy
                      </Button>
                    </div>
                    <pre className="p-2.5 rounded-lg bg-muted/40 font-mono text-[10px] overflow-x-auto border border-primary/5">
                      {localCursorWindowsCommand}
                    </pre>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-muted-foreground">
                        macOS / Linux Command
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          handleCopy(localCursorUnixCommand, 'local-cur-unix')
                        }
                        className="h-6 text-[10px] gap-1"
                      >
                        {copiedStates['local-cur-unix'] ? (
                          <Check className="h-3 w-3 text-green-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy
                      </Button>
                    </div>
                    <pre className="p-2.5 rounded-lg bg-muted/40 font-mono text-[10px] overflow-x-auto border border-primary/5">
                      {localCursorUnixCommand}
                    </pre>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Troubleshooting section */}
      <div className="mt-16 border-t border-primary/10 pt-10">
        <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          Common Issues & Troubleshooting
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-primary/10 bg-card/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Command failed with &quot;No active session&quot; or
                &quot;Unauthorized&quot;
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Make sure your{' '}
              <code className="text-xs bg-muted px-1 py-0.5 rounded text-primary">
                Authorization
              </code>{' '}
              header includes the word{' '}
              <code className="text-xs bg-muted px-1 py-0.5 rounded font-bold text-primary">
                Bearer{' '}
              </code>{' '}
              (with a space) followed by your actual API Key. E.g.{' '}
              <code className="text-xs select-all">Bearer lyx_live_...</code>.
            </CardContent>
          </Card>
          <Card className="border-primary/10 bg-card/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                JSON configuration errors
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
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
      </div>
    </div>
  );
}

export default McpDocsContent;
