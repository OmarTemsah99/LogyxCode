'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  type PartialBlock,
} from '@blocknote/core';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import '@blocknote/shadcn/style.css';
import { DndContext } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  SceneStore,
  type CanvasElement,
} from '@logyx/canvas-core';
import { CanvasView } from '@logyx/canvas-react';
import {
  CalendarDays,
  Check,
  Database,
  Kanban,
  Maximize2,
  MessageSquare,
  Network,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { KanbanColumn } from '@/components/KanbanBoard/KanbanColumn';
import { KanbanTicketCard } from '@/components/KanbanBoard/KanbanTicketCard';
import { TicketConnectedKnowledge } from '@/components/KanbanBoard/TicketDialog/TicketConnectedKnowledge';
import { TicketHeaderBar } from '@/components/KanbanBoard/TicketDialog/TicketHeaderBar';
import { getPriorityMeta } from '@/components/KanbanBoard/TicketDialog/ticket-dialog.types';
import '@/components/KanbanBoard/KanbanBoard.css';
import { InfoBlock } from '@/components/mdEditor/customBlocks/InfoBlock';
import { DocumentMention } from '@/lib/document-mention';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { TicketPriority, type GetKanbanTicketsQuery } from '@/src/gql/graphql';
import { MB, type McpSyncPillState } from './mcpTimeline';
import { clamp, easeInOutQuart, easeOutExpo, lerp, seg, spring } from './timeline';

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

const OMAR_USER = {
  __typename: 'User' as const,
  id: 'user-omar',
  name: 'Omar Temsah',
  email: 'omar@logyxcode.dev',
  image: null,
};

const MAYA_USER = {
  __typename: 'User' as const,
  id: 'user-maya',
  name: 'Maya Lin',
  email: 'maya@logyxcode.dev',
  image: null,
};

const POLICY_SNIPPET = `{
  "id": "policy.edge-sliding-window",
  "limit": 1200,
  "window": "60s",
  "circuitBreaker": { "errorRate": 0.02, "halfOpenMs": 15000 }
}`;

const noop = (): void => undefined;

export function McpSyncBadge({
  syncPill,
}: {
  readonly syncPill: McpSyncPillState;
}): React.ReactElement | null {
  if (!syncPill.visible || syncPill.opacity <= 0.01) return null;
  return (
    <div
      className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-[#131420]/95 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold shadow-sm"
      style={{
        opacity: syncPill.opacity,
        borderColor: `${syncPill.color}66`,
        color: syncPill.color,
        transform: `translateY(${lerp(-4, 0, syncPill.opacity).toFixed(1)}px)`,
      }}
    >
      <Sparkles className="size-3" />
      <span>MCP Sync · {syncPill.label}</span>
    </div>
  );
}

/* ========================= STAGE 1: KNOWLEDGE GRAPH ========================= */

interface SatelliteSpec {
  readonly id: string;
  readonly kindLabel: string;
  readonly title: string;
  readonly badge: string;
  readonly color: string;
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
  readonly start: readonly [number, number];
  readonly end: readonly [number, number];
  readonly cp1: readonly [number, number];
  readonly cp2: readonly [number, number];
  readonly revealBeat: number;
}

const GRAPH_HUB = { cx: 465, cy: 425, w: 256, h: 86 };

const GRAPH_SATELLITES: readonly SatelliteSpec[] = [
  {
    id: 'sat-spec',
    kindLabel: 'DOC · SPEC',
    title: 'API Gateway Spec',
    badge: 'LINKED',
    color: '#6366F1',
    cx: 185,
    cy: 195,
    w: 228,
    h: 78,
    start: [GRAPH_HUB.cx - 128, GRAPH_HUB.cy - 22],
    end: [185 + 114, 195 + 16],
    cp1: [305, 403],
    cp2: [330, 211],
    revealBeat: 13.2,
  },
  {
    id: 'sat-checkout',
    kindLabel: 'SERVICE',
    title: 'Checkout Service',
    badge: '420ms SPIKE',
    color: '#EF4444',
    cx: 745,
    cy: 195,
    w: 244,
    h: 78,
    start: [GRAPH_HUB.cx + 128, GRAPH_HUB.cy - 22],
    end: [745 - 122, 195 + 16],
    cp1: [625, 403],
    cp2: [592, 211],
    revealBeat: 14.3,
  },
  {
    id: 'sat-board',
    kindLabel: 'BOARD · DIAGRAM',
    title: 'Team Thoughts',
    badge: 'LINKED',
    color: '#10B981',
    cx: 185,
    cy: 655,
    w: 228,
    h: 78,
    start: [GRAPH_HUB.cx - 128, GRAPH_HUB.cy + 22],
    end: [185 + 114, 655 - 16],
    cp1: [305, 447],
    cp2: [330, 639],
    revealBeat: 15.4,
  },
  {
    id: 'sat-ticket',
    kindLabel: 'KANBAN · TICKET',
    title: 'ENG-142 · p99 Spike',
    badge: 'TICKET',
    color: '#A855F7',
    cx: 745,
    cy: 655,
    w: 228,
    h: 78,
    start: [GRAPH_HUB.cx + 128, GRAPH_HUB.cy + 22],
    end: [745 - 114, 655 - 16],
    cp1: [625, 447],
    cp2: [600, 639],
    revealBeat: 16.5,
  },
];

const BG_CONTEXT_NODES: readonly { label: string; x: number; y: number }[] = [
  { label: 'Auth Tokens', x: 76, y: 74 },
  { label: 'Metrics Pipeline', x: 720, y: 66 },
  { label: 'Deploy Runbook', x: 64, y: 790 },
  { label: 'User Service', x: 726, y: 796 },
];

export function LiveGraphLayer({
  t,
  opacity,
  syncPill,
}: {
  readonly t: number;
  readonly opacity: number;
  readonly syncPill: McpSyncPillState;
}): React.ReactElement {
  const sonar1P = easeOutExpo(seg(t, MB(12.3), MB(15.2)));
  const sonar2P = easeOutExpo(seg(t, MB(13.8), MB(16.8)));
  const foundCount = GRAPH_SATELLITES.filter((s) => t >= MB(s.revealBeat + 0.8)).length;

  return (
    <div
      className="absolute inset-0 flex flex-col overflow-hidden bg-[#101016]"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 10,
      }}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#242434] bg-[#16161E] px-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ECECF2]">
          <Network className="size-4 text-[#8B85F9]" />
          <span>Knowledge Graph</span>
        </div>
        <div className="flex items-center gap-2.5">
          <McpSyncBadge syncPill={syncPill} />
          <span className="rounded-full border border-[#2C2C3A] bg-[#121218] px-2.5 py-0.5 font-mono text-[10.5px] text-[#9EA3BC]">
            {foundCount > 0 ? `${foundCount} dependencies · 14ms` : 'Blast-radius scan'}
          </span>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {/* Subtle dot-grid */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(rgba(139,133,249,0.16) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />

        {/* Ambient dimmed context nodes */}
        {BG_CONTEXT_NODES.map((node) => (
          <div
            key={node.label}
            className="pointer-events-none absolute rounded-lg border border-[#252739] bg-[#151621]/70 px-3 py-1.5 font-mono text-[10px] text-[#646982]"
            style={{ left: node.x, top: node.y }}
          >
            {node.label}
          </div>
        ))}

        {/* Sonar Blast-Radius Rings + Perimeter-Anchored Edges */}
        <svg viewBox="0 0 930 892" className="absolute inset-0 h-full w-full">
          {/* Background faint context lines */}
          <path d="M 145 104 L 185 156" stroke="rgba(139,133,249,0.12)" strokeWidth={1.2} />
          <path d="M 780 96 L 745 156" stroke="rgba(139,133,249,0.12)" strokeWidth={1.2} />
          <path d="M 120 790 L 185 694" stroke="rgba(139,133,249,0.12)" strokeWidth={1.2} />
          <path d="M 780 796 L 745 694" stroke="rgba(139,133,249,0.12)" strokeWidth={1.2} />

          {/* Expanding Sonar Waves */}
          {sonar1P > 0.01 && sonar1P < 0.99 && (
            <circle
              cx={GRAPH_HUB.cx}
              cy={GRAPH_HUB.cy}
              r={lerp(42, 410, sonar1P)}
              fill="none"
              stroke="#6155F5"
              strokeWidth={2}
              opacity={(1 - sonar1P) * 0.65}
            />
          )}
          {sonar2P > 0.01 && sonar2P < 0.99 && (
            <circle
              cx={GRAPH_HUB.cx}
              cy={GRAPH_HUB.cy}
              r={lerp(42, 420, sonar2P)}
              fill="none"
              stroke="#38BDF8"
              strokeWidth={1.5}
              opacity={(1 - sonar2P) * 0.48}
            />
          )}

          {/* Perimeter-anchored Bezier edges */}
          {GRAPH_SATELLITES.map((sat) => {
            const p = easeInOutQuart(seg(t, MB(sat.revealBeat), MB(sat.revealBeat + 1.2)));
            const d = `M ${sat.start[0]} ${sat.start[1]} C ${sat.cp1[0]} ${sat.cp1[1]}, ${sat.cp2[0]} ${sat.cp2[1]}, ${sat.end[0]} ${sat.end[1]}`;
            return (
              <g key={sat.id}>
                <path d={d} fill="none" stroke="rgba(139,133,249,0.18)" strokeWidth={2} />
                <path
                  d={d}
                  fill="none"
                  stroke={sat.color}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={100 * (1 - p)}
                  opacity={p > 0.01 ? 0.95 : 0}
                />
              </g>
            );
          })}
        </svg>

        {/* Central Hub Card */}
        <div
          className="absolute flex flex-col justify-center rounded-2xl border-2 border-[#8B85F9] bg-[#181824] px-5 shadow-[0_0_0_8px_rgba(97,85,245,0.12),0_20px_54px_-16px_rgba(97,85,245,0.55)]"
          style={{
            left: GRAPH_HUB.cx - GRAPH_HUB.w / 2,
            top: GRAPH_HUB.cy - GRAPH_HUB.h / 2,
            width: GRAPH_HUB.w,
            height: GRAPH_HUB.h,
          }}
        >
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#A5A0FB]">
            ROOT DOCUMENT · HUB
          </span>
          <span className="mt-0.5 font-['Space_Grotesk',sans-serif] text-[19px] font-bold tracking-tight text-white">
            Edge Gateway RFC
          </span>
        </div>

        {/* 4 Satellite Nodes lighting up sequentially */}
        {GRAPH_SATELLITES.map((sat) => {
          const litP = easeOutExpo(seg(t, MB(sat.revealBeat + 0.65), MB(sat.revealBeat + 1.5)));
          const badgeScale = lerp(0.84, 1, clamp(spring(t - MB(sat.revealBeat + 0.75), 16, 0.78), 0, 1.04));
          return (
            <div
              key={sat.id}
              className="absolute flex flex-col justify-center rounded-xl border bg-[#161722] px-4"
              style={{
                left: sat.cx - sat.w / 2,
                top: sat.cy - sat.h / 2,
                width: sat.w,
                height: sat.h,
                borderColor: litP > 0.15 ? sat.color : '#2A2C3E',
                boxShadow:
                  litP > 0.15
                    ? `0 0 0 ${Math.round(litP * 4)}px ${sat.color}24, 0 14px 36px -14px ${sat.color}88`
                    : 'none',
                opacity: lerp(0.55, 1, litP),
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[9px] tracking-[0.14em] text-[#8E93AD]">
                  {sat.kindLabel}
                </span>
                {litP > 0.08 && (
                  <span
                    className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-white"
                    style={{
                      backgroundColor: sat.color,
                      opacity: litP,
                      transform: `scale(${badgeScale.toFixed(3)})`,
                    }}
                  >
                    {sat.badge}
                  </span>
                )}
              </div>
              <span className="mt-1 truncate font-['Space_Grotesk',sans-serif] text-[15px] font-semibold text-[#ECECF2]">
                {sat.title}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ========================= STAGE 2: BLOCKNOTE RFC ========================= */

export function LiveEditorLayer({
  t,
  opacity,
  syncPill,
}: {
  readonly t: number;
  readonly opacity: number;
  readonly syncPill: McpSyncPillState;
}): React.ReactElement {
  const editorWrapRef = useRef<HTMLDivElement>(null);
  const [diffBox, setDiffBox] = useState<{
    top: number;
    height: number;
    left: number;
    width: number;
  }>({
    top: 238,
    height: 158,
    left: 20,
    width: 774,
  });
  const lastStateRef = useRef<string>('');

  const schema = useMemo(
    () =>
      BlockNoteSchema.create({
        blockSpecs: {
          ...defaultBlockSpecs,
          info: InfoBlock(),
        },
        inlineContentSpecs: {
          ...defaultInlineContentSpecs,
          documentMention: DocumentMention,
        },
      }),
    [],
  );

  const editor = useCreateBlockNote({
    schema,
    initialContent: [
      {
        type: 'heading',
        props: { level: 1 },
        content: 'Edge Gateway RFC',
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Control plane connecting ', styles: {} },
          {
            type: 'documentMention',
            props: {
              documentId: 'doc-api-gateway',
              documentName: 'API Gateway Spec',
            },
          },
          { type: 'text', text: ' across multi-region edge nodes.', styles: {} },
        ],
      },
      {
        type: 'heading',
        props: { level: 2 },
        content: 'Mitigation Plan',
      },
      {
        id: 'mcp-patch-callout',
        type: 'paragraph',
        content: 'Investigating 420ms checkout p99 latency spike...',
      },
      {
        id: 'mcp-patch-bullet',
        type: 'bulletListItem',
        content: 'Awaiting verified Redis limiter + circuit-breaker spec.',
      },
      {
        type: 'heading',
        props: { level: 2 },
        content: 'Rate Limit Policy',
      },
      {
        type: 'codeBlock',
        props: { language: 'json' },
        content: POLICY_SNIPPET,
      },
    ],
  });

  const isMutated = t >= MB(25.2);
  const diffP = easeOutExpo(seg(t, MB(25.2), MB(26.4)));
  const diffFade = 1 - seg(t, MB(31.0), MB(32.8));
  const diffOp = diffP * diffFade;
  const savedFlash =
    t >= MB(28.8) && t <= MB(31.2)
      ? Math.sin(seg(t, MB(28.8), MB(31.2)) * Math.PI)
      : 0;

  useEffect(() => {
    editor.isEditable = false;
  }, [editor]);

  useLayoutEffect(() => {
    const key = isMutated ? 'PATCHED' : 'BASE';
    if (lastStateRef.current === key) return;
    lastStateRef.current = key;

    const blocks: PartialBlock<
      typeof schema.blockSchema,
      typeof schema.inlineContentSchema,
      typeof schema.styleSchema
    >[] = isMutated
      ? [
          {
            id: 'mcp-patch-callout',
            type: 'info',
            props: { type: 'info' },
            content:
              'Checkout p99 Mitigation — Enforce 1,200 req/min Redis sliding-window limiter with Circuit Breaker fallback (< 15ms p99).',
          },
          {
            id: 'mcp-patch-bullet',
            type: 'bulletListItem',
            content: [
              { type: 'text', text: 'Architecture & cache wired via ', styles: {} },
              {
                type: 'documentMention',
                props: {
                  documentId: 'board-redis-limiter',
                  documentName: 'Redis Rate Limiter',
                },
              },
              { type: 'text', text: ' inside ', styles: {} },
              {
                type: 'documentMention',
                props: {
                  documentId: 'board-edge-gateway',
                  documentName: 'Edge Gateway',
                },
              },
              { type: 'text', text: '.', styles: {} },
            ],
          },
        ]
      : [
          {
            id: 'mcp-patch-callout',
            type: 'paragraph',
            content: 'Investigating 420ms checkout p99 latency spike...',
          },
          {
            id: 'mcp-patch-bullet',
            type: 'bulletListItem',
            content: 'Awaiting verified Redis limiter + circuit-breaker spec.',
          },
        ];

    editor.replaceBlocks(['mcp-patch-callout', 'mcp-patch-bullet'], blocks);
  }, [editor, isMutated, schema]);

  useLayoutEffect(() => {
    const wrap = editorWrapRef.current;
    if (!wrap) return undefined;

    const measure = (): void => {
      const callout = wrap.querySelector(
        '[data-id="mcp-patch-callout"]',
      ) as HTMLElement | null;
      const bullet = wrap.querySelector(
        '[data-id="mcp-patch-bullet"]',
      ) as HTMLElement | null;
      if (!callout || !bullet) return;

      const wrapRect = wrap.getBoundingClientRect();
      const cRect = callout.getBoundingClientRect();
      const bRect = bullet.getBoundingClientRect();
      if (wrapRect.width <= 0 || cRect.height <= 0 || bRect.height <= 0) return;

      // Divide by CSS scale factor so layout coordinates remain unscaled inside editorWrapRef
      const scaleX = wrap.offsetWidth > 0 ? wrapRect.width / wrap.offsetWidth : 1;
      const scaleY = wrap.offsetHeight > 0 ? wrapRect.height / wrap.offsetHeight : 1;

      const top = (cRect.top - wrapRect.top) / scaleY - 6;
      const bottom = (bRect.bottom - wrapRect.top) / scaleY + 8;
      const left = (cRect.left - wrapRect.left) / scaleX - 10;
      const right = (Math.max(cRect.right, bRect.right) - wrapRect.left) / scaleX + 10;
      const height = bottom - top;
      const width = right - left;

      if (top > 40 && height > 20 && width > 120) {
        const next = {
          top: Math.round(top),
          height: Math.round(height),
          left: Math.round(Math.max(6, left)),
          width: Math.round(Math.min(wrap.offsetWidth - 12, width)),
        };
        setDiffBox((prev) =>
          Math.abs(prev.top - next.top) <= 1 &&
          Math.abs(prev.height - next.height) <= 1 &&
          Math.abs(prev.left - next.left) <= 1 &&
          Math.abs(prev.width - next.width) <= 1
            ? prev
            : next,
        );
      }
    };

    measure();
    const rafId = requestAnimationFrame(() => {
      measure();
    });
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    const editorEl = wrap.querySelector('.bn-editor');
    if (observer && editorEl) {
      observer.observe(editorEl);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [isMutated, opacity, t]);

  return (
    <div
      className="dark absolute inset-0 flex flex-col bg-background text-foreground"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 12,
      }}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-5">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled
            className="h-7 min-w-[92px] justify-center border border-transparent text-xs text-muted-foreground disabled:opacity-100"
            style={
              savedFlash > 0.01
                ? {
                    borderColor: `rgba(16,185,129,${(savedFlash * 0.72).toFixed(3)})`,
                    boxShadow: `0 0 0 2px rgba(16,185,129,${(savedFlash * 0.3).toFixed(3)}), 0 0 18px rgba(16,185,129,${(savedFlash * 0.35).toFixed(3)})`,
                  }
                : undefined
            }
          >
            <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            <span>Saved</span>
          </Button>
          <span className="font-mono text-[11px] text-muted-foreground">
            Engineering Specs / Edge Gateway RFC
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <McpSyncBadge syncPill={syncPill} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs font-medium"
          >
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            <span>References</span>
            <Badge
              variant="secondary"
              className="h-4 min-w-4 px-1 font-mono text-[10px] leading-none tabular-nums"
            >
              {isMutated ? 9 : 7}
            </Badge>
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden px-7 pb-4 pt-5">
        <div className="text-[26px] font-bold tracking-tight text-foreground">
          Edge Gateway RFC
        </div>

        <div ref={editorWrapRef} className="split-blocknote-host relative mt-3 w-full">
          <BlockNoteView
            editor={editor}
            theme="dark"
            editable={false}
            slashMenu={false}
            sideMenu={false}
            formattingToolbar={false}
          />

          {/* Live MCP + Diff Margin Bar */}
          {diffOp > 0.01 && (
            <div
              className="pointer-events-none absolute rounded-lg"
              style={{
                top: `${diffBox.top}px`,
                left: `${diffBox.left}px`,
                width: `${diffBox.width}px`,
                height: `${diffBox.height}px`,
                opacity: diffOp,
                borderLeft: '3px solid #10B981',
                background:
                  'linear-gradient(90deg, rgba(16,185,129,0.14) 0%, rgba(97,85,245,0.06) 65%, transparent 100%)',
              }}
            >
              <span className="absolute right-2.5 top-1.5 rounded bg-[#10B981] px-1.5 py-0.5 font-mono text-[8.5px] font-bold tracking-wider text-[#08120E]">
                + MCP PATCH
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-background px-5 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <span className="tabular-nums">
            {isMutated ? '104 words' : '82 words'} · 1 min read
          </span>
          <Badge
            variant="outline"
            className="gap-1 px-2 py-0 text-[10px] font-medium text-muted-foreground"
          >
            <Database className="h-3 w-3" aria-hidden="true" />
            <span>Local SQLite</span>
          </Badge>
        </div>
        <span className="font-mono text-[10.5px]">
          {isMutated ? 'Patched via MCP · Refs 7 → 9' : 'Last edited Just now'}
        </span>
      </div>
    </div>
  );
}

/* ========================= STAGE 3: POPULATED THOUGHTS BOARD ========================= */

const WEB_ID = 'v4-web-mobile';
const EDGE_ID = 'v4-edge-frame';
const AUTH_ID = 'v4-auth-mw';
const ROUTER_ID = 'v4-router';
const DB_ID = 'v4-checkout-db';
const REDIS_ID = 'v4-redis';
const BREAKER_ID = 'v4-breaker';
const ARROW_WEB_AUTH = 'v4-arr-web-auth';
const ARROW_ROUTER_DB = 'v4-arr-router-db';
const ARROW_AUTH_REDIS = 'v4-arr-auth-redis';
const ARROW_REDIS_ROUTER = 'v4-arr-redis-router';
const ARROW_REDIS_BREAKER = 'v4-arr-redis-breaker';

function buildPopulatedBaseBoard(): CanvasElement[] {
  return [
    createContainerElement({
      id: EDGE_ID,
      x: 295,
      y: 75,
      width: 350,
      height: 420,
      label: 'Edge Gateway',
      seed: 11,
      index: 'a0',
      style: {
        stroke: '#8B85F9',
        fill: 'rgba(97, 85, 245, 0.08)',
        strokeWidth: 2,
        strokeStyle: 'dashed',
        roughness: 0.55,
        roundness: 16,
      },
    }),
    createCardElement({
      id: WEB_ID,
      x: 30,
      y: 225,
      width: 205,
      height: 115,
      title: 'Web & Mobile',
      text: 'HTTPS / GraphQL traffic',
      seed: 15,
      index: 'a1',
      style: { stroke: '#38BDF8', fill: '#1C1C23', strokeWidth: 2, roughness: 0.45, roundness: 14 },
    }),
    createCardElement({
      id: AUTH_ID,
      x: 325,
      y: 130,
      width: 290,
      height: 110,
      title: 'Auth Middleware',
      text: 'Better Auth · session guard',
      seed: 19,
      index: 'a2',
      style: { stroke: '#6366F1', fill: '#1C1C23', strokeWidth: 2, roughness: 0.45, roundness: 14 },
    }),
    createCardElement({
      id: ROUTER_ID,
      x: 725,
      y: 130,
      width: 265,
      height: 115,
      title: 'GraphQL Router',
      text: 'Multi-region federation',
      seed: 22,
      index: 'a3',
      style: { stroke: '#F59E0B', fill: '#1C1C23', strokeWidth: 2, roughness: 0.45, roundness: 14 },
    }),
    createCardElement({
      id: DB_ID,
      x: 725,
      y: 345,
      width: 265,
      height: 115,
      title: 'Checkout Postgres',
      text: 'Primary ledger · read pool',
      seed: 25,
      index: 'a4',
      style: { stroke: '#10B981', fill: '#1C1C23', strokeWidth: 2, roughness: 0.45, roundness: 14 },
    }),
    createArrowElement({
      id: ARROW_WEB_AUTH,
      x: 241,
      y: 282,
      width: 78,
      height: 97,
      points: [{ x: 0, y: 0 }, { x: 78, y: -97 }],
      routing: 'curved',
      startBinding: { elementId: WEB_ID, focus: 0, gap: 6, side: 'right' },
      endBinding: { elementId: AUTH_ID, focus: 0, gap: 6, side: 'left' },
      endArrowhead: 'arrow',
      controlPoint: { x: 0, y: -14 },
      seed: 28,
      index: 'a5',
      style: { stroke: '#38BDF8', fill: 'transparent', strokeWidth: 2.4, roughness: 0.4, roundness: 0 },
    }),
    createArrowElement({
      id: ARROW_ROUTER_DB,
      x: 857,
      y: 251,
      width: 2,
      height: 88,
      points: [{ x: 0, y: 0 }, { x: 0, y: 88 }],
      routing: 'straight',
      startBinding: { elementId: ROUTER_ID, focus: 0, gap: 6, side: 'bottom' },
      endBinding: { elementId: DB_ID, focus: 0, gap: 6, side: 'top' },
      endArrowhead: 'arrow',
      seed: 31,
      index: 'a6',
      style: { stroke: '#10B981', fill: 'transparent', strokeWidth: 2.4, roughness: 0.4, roundness: 0 },
    }),
  ];
}

export function LiveCanvasLayer({
  t,
  opacity,
  syncPill,
}: {
  readonly t: number;
  readonly opacity: number;
  readonly syncPill: McpSyncPillState;
}): React.ReactElement {
  const boardStore = useMemo(() => new SceneStore(buildPopulatedBaseBoard()), []);
  const prevBoardKeyRef = useRef<string>('');

  const redisAlpha = easeOutExpo(seg(t, MB(37.6), MB(40.2)));
  const redisP = clamp(spring(t - MB(37.6), 14, 0.8), 0, 1.04);
  const authRedisP = easeInOutQuart(seg(t, MB(39.0), MB(40.8)));

  const breakerAlpha = easeOutExpo(seg(t, MB(40.6), MB(43.2)));
  const breakerP = clamp(spring(t - MB(40.6), 14, 0.8), 0, 1.04);
  const redisRouterP = easeInOutQuart(seg(t, MB(41.5), MB(44.8)));
  const redisBreakerP = easeInOutQuart(seg(t, MB(42.2), MB(44.8)));

  const commitToastOp =
    seg(t, MB(42.2), MB(43.2)) * (1 - seg(t, MB(48.2), MB(49.0)));

  useLayoutEffect(() => {
    const key = [
      redisAlpha.toFixed(2),
      breakerAlpha.toFixed(2),
      authRedisP.toFixed(2),
      redisRouterP.toFixed(2),
      redisBreakerP.toFixed(2),
    ].join('|');
    if (prevBoardKeyRef.current === key) return;
    prevBoardKeyRef.current = key;

    const updates: CanvasElement[] = [];
    const softDelete = (id: string): void => {
      const existing = boardStore.getState().elements.get(id);
      if (existing && !existing.isDeleted) {
        updates.push({ ...existing, isDeleted: true });
      }
    };

    if (redisAlpha > 0.01) {
      updates.push({
        ...createCardElement({
          id: REDIS_ID,
          x: 325,
          y: lerp(368, 330, clamp(redisP, 0, 1)),
          width: 290,
          height: 120,
          title: 'Redis Rate Limiter',
          text: '1,200 req/min · p99 < 15ms',
          seed: 41,
          index: 'a7',
          style: { stroke: '#8B85F9', fill: '#1C1C23', strokeWidth: 2.5, roughness: 0.45, roundness: 14, opacity: redisAlpha },
        }),
        parentId: EDGE_ID,
        isDeleted: false,
      });
    } else {
      softDelete(REDIS_ID);
    }

    if (authRedisP > 0.01) {
      updates.push({
        ...createArrowElement({
          id: ARROW_AUTH_REDIS,
          x: 470,
          y: 246,
          width: 2,
          height: Math.max(1, 78 * authRedisP),
          points: [{ x: 0, y: 0 }, { x: 0, y: 78 * authRedisP }],
          routing: 'straight',
          startBinding: { elementId: AUTH_ID, focus: 0, gap: 6, side: 'bottom' },
          endBinding: authRedisP >= 0.99 ? { elementId: REDIS_ID, focus: 0, gap: 6, side: 'top' } : null,
          endArrowhead: 'arrow',
          seed: 43,
          index: 'a8',
          style: { stroke: '#8B85F9', fill: 'transparent', strokeWidth: 2.6, roughness: 0.4, roundness: 0, opacity: clamp(authRedisP * 2, 0, 1) },
        }),
        isDeleted: false,
      });
    } else {
      softDelete(ARROW_AUTH_REDIS);
    }

    if (breakerAlpha > 0.01) {
      updates.push({
        ...createCardElement({
          id: BREAKER_ID,
          x: 325,
          y: lerp(586, 550, clamp(breakerP, 0, 1)),
          width: 290,
          height: 105,
          title: 'Circuit Breaker',
          text: 'Trip @ 2% 5xx · 15s half-open',
          seed: 45,
          index: 'a9',
          style: { stroke: '#10B981', fill: '#1C1C23', strokeWidth: 2.5, roughness: 0.45, roundness: 14, opacity: breakerAlpha },
        }),
        isDeleted: false,
      });
    } else {
      softDelete(BREAKER_ID);
    }

    if (redisRouterP > 0.01) {
      const endX = lerp(621, 719, redisRouterP);
      const endY = lerp(390, 188, redisRouterP);
      updates.push({
        ...createArrowElement({
          id: ARROW_REDIS_ROUTER,
          x: 621,
          y: 390,
          width: Math.max(1, endX - 621),
          height: Math.max(1, Math.abs(endY - 390)),
          points: [{ x: 0, y: 0 }, { x: endX - 621, y: endY - 390 }],
          routing: 'curved',
          startBinding: { elementId: REDIS_ID, focus: 0, gap: 6, side: 'right' },
          endBinding: redisRouterP >= 0.99 ? { elementId: ROUTER_ID, focus: 0, gap: 6, side: 'left' } : null,
          endArrowhead: 'arrow',
          controlPoint: { x: 0, y: -22 * redisRouterP },
          seed: 47,
          index: 'b0',
          style: { stroke: '#F59E0B', fill: 'transparent', strokeWidth: 2.8, roughness: 0.4, roundness: 0, opacity: clamp(redisRouterP * 2, 0, 1) },
        }),
        isDeleted: false,
      });
    } else {
      softDelete(ARROW_REDIS_ROUTER);
    }

    if (redisBreakerP > 0.01) {
      updates.push({
        ...createArrowElement({
          id: ARROW_REDIS_BREAKER,
          x: 470,
          y: 456,
          width: 2,
          height: Math.max(1, 88 * redisBreakerP),
          points: [{ x: 0, y: 0 }, { x: 0, y: 88 * redisBreakerP }],
          routing: 'straight',
          startBinding: { elementId: REDIS_ID, focus: 0, gap: 6, side: 'bottom' },
          endBinding: redisBreakerP >= 0.99 ? { elementId: BREAKER_ID, focus: 0, gap: 6, side: 'top' } : null,
          endArrowhead: 'arrow',
          seed: 49,
          index: 'b1',
          style: { stroke: '#10B981', strokeStyle: 'dashed', fill: 'transparent', strokeWidth: 2.4, roughness: 0.4, roundness: 0, opacity: clamp(redisBreakerP * 2, 0, 1) },
        }),
        isDeleted: false,
      });
    } else {
      softDelete(ARROW_REDIS_BREAKER);
    }

    if (updates.length > 0) {
      boardStore.upsertElements(updates, { recordHistory: false, bumpVersion: false });
    }
    boardStore.setCamera({ scrollX: 16, scrollY: 96, zoom: 0.84 });
  }, [authRedisP, boardStore, breakerAlpha, breakerP, redisAlpha, redisBreakerP, redisP, redisRouterP]);

  const nodeCount = 4 + (redisAlpha > 0.3 ? 1 : 0) + (breakerAlpha > 0.3 ? 1 : 0);
  const arrowCount =
    2 +
    (authRedisP > 0.3 ? 1 : 0) +
    (redisRouterP > 0.3 ? 1 : 0) +
    (redisBreakerP > 0.3 ? 1 : 0);

  return (
    <div
      className="absolute inset-0 flex flex-col bg-[#141418]"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 14,
      }}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#242434] bg-[#16161E] px-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ECECF2]">
          <Workflow className="size-4 text-[#38BDF8]" />
          <span>Team Thoughts</span>
        </div>
        <div className="flex items-center gap-2.5">
          <McpSyncBadge syncPill={syncPill} />
          <span className="rounded-full border border-[#2C2C3A] bg-[#121218] px-2.5 py-0.5 font-mono text-[10.5px] text-[#9EA3BC]">
            {nodeCount} nodes · {arrowCount} arrows
          </span>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <CanvasView
          store={boardStore}
          readOnly
          theme="dark"
          defaultTheme="dark"
          defaultBackgroundColor="#141418"
          defaultGridMode="dots"
          collaborators={[]}
          className="h-full w-full"
        />

        {commitToastOp > 0.01 && (
          <div
            className="pointer-events-none absolute bottom-4 right-4 z-20 flex items-center gap-2 rounded-lg border border-[#38BDF8]/40 bg-[#121622]/95 px-3 py-2 font-mono text-[10.5px] text-[#BAE6FD] shadow-lg backdrop-blur-md"
            style={{
              opacity: commitToastOp,
              transform: `translateY(${lerp(8, 0, commitToastOp).toFixed(1)}px)`,
            }}
          >
            <Check className="size-3.5 text-emerald-400" />
            <span>upsert_board_elements · +2 nodes · +3 arrows · 22ms</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ========================= STAGE 4: KANBAN + SIDE-PEEK ========================= */

function measureOffset(el: HTMLElement, root: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    x += cur.offsetLeft;
    y += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

export function LiveKanbanLayer({
  t,
  opacity,
  syncPill,
}: {
  readonly t: number;
  readonly opacity: number;
  readonly syncPill: McpSyncPillState;
}): React.ReactElement {
  const boardLayerRef = useRef<HTMLDivElement>(null);
  const fromRef = useRef<HTMLDivElement>(null);
  const toRef = useRef<HTMLDivElement>(null);
  const [slotGeom, setSlotGeom] = useState({ fromX: 318, fromY: 64, toX: 622, toY: 64, width: 288 });

  const { todoTickets, heroTicket, progSecond, revSecond } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const addDays = (d: number): Date => new Date(today.getTime() + d * 86_400_000);
    const make = (
      overrides: Partial<Ticket> & Pick<Ticket, 'id' | 'title' | 'status' | 'priority'>,
    ): Ticket => ({
      __typename: 'KanbanTicket',
      position: 0,
      projectId: 'proj-logyx',
      authorId: OMAR_USER.id,
      assigneeIds: [],
      dueDate: null,
      createdAt: addDays(-5),
      updatedAt: today,
      commentCount: 0,
      attachmentCount: 0,
      author: OMAR_USER,
      assignees: [],
      ...overrides,
    });

    return {
      todoTickets: [
        make({ id: 'kb-t1', title: 'Add multi-region circuit metrics', status: 'TODO', priority: TicketPriority.Medium, dueDate: addDays(9) }),
        make({ id: 'kb-t2', title: 'Rotate Cloud MCP signing keys', status: 'TODO', priority: TicketPriority.Low, position: 1, dueDate: addDays(14) }),
      ],
      heroTicket: make({
        id: 'kb-eng-142',
        title: 'ENG-142 · Mitigate checkout p99 latency spike',
        status: 'IN_PROGRESS',
        priority: TicketPriority.High,
        dueDate: addDays(2),
        commentCount: 1,
        assigneeIds: [OMAR_USER.id, MAYA_USER.id],
        assignees: [OMAR_USER, MAYA_USER],
      }),
      progSecond: make({
        id: 'kb-p2',
        title: 'OpenTelemetry resolver trace spans',
        status: 'IN_PROGRESS',
        priority: TicketPriority.Medium,
        position: 1,
        commentCount: 1,
        assigneeIds: [OMAR_USER.id],
        assignees: [OMAR_USER],
      }),
      revSecond: make({
        id: 'kb-r2',
        title: 'Verify Pre-Deploy & Prisma 8 Flow',
        status: 'IN_REVIEW',
        priority: TicketPriority.Medium,
        position: 1,
        commentCount: 2,
        attachmentCount: 1,
      }),
    };
  }, []);

  const moveStart = MB(51.4);
  const moveEnd = MB(54.2);
  const isGliding = t >= moveStart && t < moveEnd;
  const inReview = t >= moveEnd;

  const moveU = easeInOutQuart(clamp(seg(t, moveStart, moveEnd), 0, 1));
  const fromGapH = isGliding ? Math.round(lerp(116, 0, moveU)) : 0;
  const toGapH = isGliding
    ? Math.round(lerp(0, 116, easeOutExpo(seg(moveU, 0.3, 0.92))))
    : 0;
  const liftArc = Math.sin(moveU * Math.PI);
  const cardX = lerp(slotGeom.fromX, slotGeom.toX, moveU);
  const cardY = lerp(slotGeom.fromY, slotGeom.toY, moveU) - liftArc * 28;
  const cardRot = liftArc * 1.8;
  const cardScale = 1 + liftArc * 0.04;

  const panelP = easeOutExpo(seg(t, MB(55.0), MB(58.0)));
  const commentP = easeOutExpo(seg(t, MB(56.5), MB(58.8)));
  const highMeta = getPriorityMeta(TicketPriority.High);

  useLayoutEffect(() => {
    const root = boardLayerRef.current;
    const fromEl = fromRef.current;
    const toEl = toRef.current;
    if (!root || !fromEl || !toEl) return;
    const f = measureOffset(fromEl, root);
    const to = measureOffset(toEl, root);
    const width = fromEl.offsetWidth || toEl.offsetWidth || 288;
    setSlotGeom((prev) =>
      Math.abs(prev.fromX - f.x) < 1 && Math.abs(prev.toX - to.x) < 1
        ? prev
        : { fromX: f.x, fromY: f.y, toX: to.x, toY: to.y, width },
    );
  }, [opacity]);

  const progIds = !isGliding && !inReview ? [heroTicket.id, progSecond.id] : [progSecond.id];
  const revIds = inReview ? [heroTicket.id, revSecond.id] : [revSecond.id];

  return (
    <div
      className="dark absolute inset-0 flex flex-col overflow-hidden bg-[#141418] text-foreground"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 16,
      }}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#242434] bg-[#16161E] px-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ECECF2]">
          <Kanban className="size-4 text-[#C084FC]" />
          <span>Kanban Board</span>
        </div>
        <div className="flex items-center gap-2.5">
          <McpSyncBadge syncPill={syncPill} />
          <Badge variant="secondary" className="font-mono text-[10.5px] tabular-nums">
            5 tickets
          </Badge>
        </div>
      </div>

      <div ref={boardLayerRef} className="relative min-h-0 flex-1 overflow-hidden p-4">
        <div className="kanban-dots-bg" />
        <div className="relative z-10 grid h-full grid-cols-3 gap-3.5">
          <DndContext>
            <KanbanColumn
              status="TODO"
              label="Todo"
              statusClass="status-todo"
              color="#71717a"
              count={2}
              ticketIds={todoTickets.map((x) => x.id)}
              readOnly
              onAddTicket={noop}
            >
              <SortableContext
                items={todoTickets.map((x) => x.id)}
                strategy={verticalListSortingStrategy}
              >
                {todoTickets.map((item) => (
                  <KanbanTicketCard key={item.id} ticket={item} dragDisabled />
                ))}
              </SortableContext>
            </KanbanColumn>

            <KanbanColumn
              status="IN_PROGRESS"
              label="In Progress"
              statusClass="status-in-progress"
              color="#3b82f6"
              count={progIds.length}
              ticketIds={progIds}
              readOnly
              onAddTicket={noop}
            >
              <div ref={fromRef} className="w-full">
                <SortableContext items={progIds} strategy={verticalListSortingStrategy}>
                  {!isGliding && !inReview && (
                    <KanbanTicketCard ticket={heroTicket} dragDisabled />
                  )}
                </SortableContext>
                {fromGapH > 1 && (
                  <div
                    aria-hidden="true"
                    className="w-full rounded-lg"
                    style={{ height: `${fromGapH}px` }}
                  />
                )}
              </div>
              <KanbanTicketCard ticket={progSecond} dragDisabled />
            </KanbanColumn>

            <KanbanColumn
              status="IN_REVIEW"
              label="In Review"
              statusClass="status-in-review"
              color="#a855f7"
              count={revIds.length}
              ticketIds={revIds}
              readOnly
              onAddTicket={noop}
            >
              <div ref={toRef} className="w-full">
                {toGapH > 1 && (
                  <div
                    aria-hidden="true"
                    className="w-full rounded-lg border border-dashed border-[#A855F7]/35 bg-[#A855F7]/8"
                    style={{ height: `${toGapH}px` }}
                  />
                )}
                {inReview && (
                  <div className="rounded-lg ring-1 ring-[#A855F7]/70">
                    <KanbanTicketCard ticket={heroTicket} isFocused={panelP > 0.2} dragDisabled />
                  </div>
                )}
              </div>
              <div className="opacity-85">
                <KanbanTicketCard ticket={revSecond} dragDisabled />
              </div>
            </KanbanColumn>
          </DndContext>
        </div>

        {/* Cursorless Mid-Glide Ticket with Solid Surface & Indigo/Purple MCP Halo */}
        {isGliding && (
          <div
            className="pointer-events-none absolute z-30 rounded-xl bg-[#181822] shadow-[0_24px_60px_rgba(0,0,0,0.9),0_0_0_2px_rgba(168,85,247,0.8),0_0_36px_rgba(97,85,245,0.55)]"
            style={{
              left: `${cardX.toFixed(1)}px`,
              top: `${cardY.toFixed(1)}px`,
              width: `${slotGeom.width}px`,
              transform: `rotate(${cardRot.toFixed(2)}deg) scale(${cardScale.toFixed(4)})`,
              transformOrigin: 'center center',
            }}
          >
            <KanbanTicketCard ticket={heroTicket} dragDisabled />
          </div>
        )}

        {/* Authentic Right-Edge Side-Peek Ticket Detail Sheet */}
        <aside
          aria-label="Ticket detail side peek"
          className="absolute bottom-0 right-0 top-0 z-30 flex w-[460px] flex-col overflow-hidden border-l border-border bg-background shadow-2xl"
          style={{
            visibility: panelP > 0.002 ? 'visible' : 'hidden',
            transform: `translateX(${((1 - panelP) * 480).toFixed(1)}px)`,
          }}
        >
          <div className="h-0.75 w-full shrink-0" style={{ backgroundColor: highMeta.hex }} />
          <TicketHeaderBar
            projectName="LogyxCode"
            statusLabel="In Review"
            statusColor="#a855f7"
            isCreateMode={false}
            readOnly
            watcherCount={2}
            isWatching
            saveIndicator="saved"
            leadingAction={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Expand to center modal"
                className="mr-0.5 size-7 shrink-0 text-muted-foreground"
              >
                <Maximize2 className="size-3.5" aria-hidden="true" />
              </Button>
            }
            onClose={noop}
          />

          <div className="flex-1 space-y-4 overflow-hidden px-5 py-4">
            <h2 className="text-[17px] font-bold leading-snug tracking-tight text-foreground">
              {heroTicket.title}
            </h2>

            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className="h-6 gap-1.5 px-2 text-[11px] font-medium"
                style={{
                  backgroundColor: 'color-mix(in srgb, #a855f7 14%, transparent)',
                  borderColor: 'color-mix(in srgb, #a855f7 38%, transparent)',
                  color: 'color-mix(in srgb, #a855f7 70%, var(--foreground))',
                }}
              >
                <span className="size-1.5 rounded-full bg-[#a855f7]" aria-hidden="true" />
                In Review
              </Badge>
              <Badge
                variant="outline"
                className={`h-6 gap-1.5 px-2 text-[11px] font-medium ${highMeta.badgeClass}`}
              >
                <span
                  className={`size-1.5 rounded-full ${highMeta.dotClass.replace('animate-pulse', '')}`}
                  aria-hidden="true"
                />
                {highMeta.label}
              </Badge>
              <div className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-[11px]">
                <div className="flex -space-x-1">
                  {[OMAR_USER, MAYA_USER].map((member) => (
                    <Avatar key={member.id} className="size-4 ring-1 ring-card">
                      <AvatarImage src={resolveUserAvatar(null, member.id)} alt={member.name} />
                      <AvatarFallback className="text-[7px]">
                        {member.name.slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                </div>
                <span>2 assignees</span>
              </div>
              <Badge variant="outline" className="h-6 gap-1 px-2 text-[11px]">
                <CalendarDays className="size-3" aria-hidden="true" />
                2d
              </Badge>
            </div>

            <TicketConnectedKnowledge
              readOnly
              canRemoveItems={false}
              isLinkingOpen={false}
              setIsLinkingOpen={noop}
              activeTab="docs"
              setActiveTab={noop}
              docsLoading={false}
              fokerasLoading={false}
              onLinkDoc={noop}
              onUnlinkDoc={noop}
              onLinkFokera={noop}
              onUnlinkFokera={noop}
              onNavigateToDoc={noop}
              onNavigateToFokera={noop}
              documentLinks={[
                { id: 'dl-1', document: { id: 'doc-edge', name: 'Edge Gateway RFC' } },
              ]}
              fokeraLinks={[
                { id: 'fl-1', fokera: { id: 'fok-redis', name: 'Redis Rate Limiter' } },
              ]}
            />

            {/* Live MCP-Authored Review Comment */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                <MessageSquare className="size-3" />
                <span>Activity</span>
              </div>
              {commentP > 0.01 && (
                <div
                  className="rounded-lg border border-[#8B85F9]/45 bg-[#161626] p-3"
                  style={{
                    opacity: commentP,
                    transform: `translateY(${lerp(12, 0, commentP).toFixed(1)}px)`,
                  }}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#DFDEFD]">
                      <Sparkles className="size-3 text-[#8B85F9]" />
                      LogyxCode MCP
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">
                      Just now
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[#CFD2E4]">
                    Patched Edge Gateway RFC, wired Redis + Circuit Breaker on
                    Team Thoughts. Verified p99 &lt; 15ms.
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
