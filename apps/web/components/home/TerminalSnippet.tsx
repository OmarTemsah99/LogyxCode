'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

interface TerminalSnippetProps {
  className?: string;
}

const terminalLines = [
  {
    type: 'comment',
    content: '# Connect Claude Code / Cursor / Antigravity via LogyxCode MCP',
  },
  {
    type: 'command',
    content:
      'export LOGYX_API_KEY="lyx_live_9f8a7c2e..." && claude mcp add logyxcode',
  },
  {
    type: 'output',
    content:
      '✓ Authenticated workspace "Acme Studio" (34 MCP tools registered)',
  },
  { type: 'blank', content: '' },
  {
    type: 'comment',
    content:
      '# Agent queries the dependency graph, updates the canvas & moves the ticket',
  },
  {
    type: 'command',
    content:
      'claude "Read API Gateway Spec, add Redis Rate Limiter node to Thoughts Board, and move ticket to In Review"',
  },
  {
    type: 'output',
    content:
      '✓ mcp:get_document ("API Gateway Spec" · 10,000 req/min burst cap)',
  },
  {
    type: 'output',
    content:
      '✓ mcp:upsert_board_elements (Added "Redis Rate Limiter" Fokera inside "Edge Gateway" Bubble)',
  },
  {
    type: 'output',
    content:
      '✓ mcp:move_ticket ("Implement Redis rate-limiter middleware" → In Review)',
  },
];

const TerminalSnippet: React.FC<TerminalSnippetProps> = ({ className }) => {
  const [visibleLines, setVisibleLines] = useState(0);

  useEffect(() => {
    if (visibleLines < terminalLines.length) {
      const timeout = setTimeout(() => {
        setVisibleLines((prev) => prev + 1);
      }, 220);
      return () => clearTimeout(timeout);
    }
  }, [visibleLines]);

  return (
    <section className={cn('w-full max-w-7xl', className)}>
      <div className="mb-12 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
          MCP-first for <span className="text-primary">AI agents_</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
          Give Claude Code, Cursor, and Antigravity live read/write access to
          your RFCs, Thoughts Board diagrams, and Kanban backlog with one API
          key.
        </p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="mx-auto max-w-4xl overflow-hidden rounded-xl border bg-card shadow-xl"
      >
        {/* Terminal Header */}
        <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-[#FF5F56] border border-[#E0443E]" />
            <div className="h-3 w-3 rounded-full bg-[#FFBD2E] border border-[#DEA123]" />
            <div className="h-3 w-3 rounded-full bg-[#27C93F] border border-[#1AAB29]" />
            <span className="ml-3 text-xs text-muted-foreground font-mono">
              ~/acme-studio — logyxcode-mcp (SSE / stdio)
            </span>
          </div>
          <span className="text-[11px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded">
            lyx_live_ SHA-256
          </span>
        </div>

        {/* Terminal Body */}
        <div className="p-6 font-mono text-xs sm:text-sm overflow-x-auto">
          {terminalLines.slice(0, visibleLines).map((line, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
              className={cn(
                'leading-relaxed',
                line.type === 'comment' && 'text-muted-foreground',
                line.type === 'command' && 'text-primary font-medium',
                line.type === 'output' && 'text-emerald-500',
                line.type === 'blank' && 'h-4',
              )}
            >
              {line.type === 'command' && (
                <span className="text-muted-foreground">$ </span>
              )}
              {line.content}
            </motion.div>
          ))}
          {visibleLines === terminalLines.length && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0] }}
              transition={{ repeat: Infinity, duration: 1 }}
              className="inline-block h-4 w-2 bg-primary mt-1"
            />
          )}
        </div>
      </motion.div>
    </section>
  );
};

export default TerminalSnippet;
