'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Check,
  CreditCard,
  FileText,
  History,
  Kanban,
  LayoutGrid,
  Monitor,
  Network,
  Pause,
  Play,
  Rocket,
  Shield,
  Terminal,
  Workflow,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card';
import dynamic from 'next/dynamic';
import { Separator } from '@/components/ui/separator';
import LogyxCodeLogo from '@/components/logyxCodeLogo';
import MacWindow from '@/components/MacWindow';
import TiltedCard from '@/components/ui/TiltedCard';
import { SUPABASE_MEDIA_BASE } from '@/lib/marketing-media';
import { cn } from '@/lib/utils';

export { SUPABASE_MEDIA_BASE };

type TourViewMode = 'launch' | 'mcp' | 'preview';

const BentoGrid = dynamic(() => import('@/components/home/BentoGrid'), {
  ssr: false,
});
const PricingSection = dynamic(
  () => import('@/components/home/PricingSection'),
  { ssr: false },
);
const TerminalSnippet = dynamic(
  () => import('@/components/home/TerminalSnippet'),
  { ssr: false },
);
const FeaturesSection = dynamic(
  () => import('@/components/home/FeaturesSection'),
  { ssr: false },
);
const SocialProofSection = dynamic(
  () => import('@/components/home/SocialProofSection'),
  { ssr: false },
);
const CTASection = dynamic(() => import('@/components/home/CTASection'), {
  ssr: false,
});

export type NeuralLayerId =
  | 'workspace'
  | 'pricing'
  | 'tour'
  | 'mcp'
  | 'kanban'
  | 'desktop'
  | 'bento'
  | 'docs'
  | 'docs-graph'
  | 'collab-plugins'
  | 'canvas'
  | 'changelog'
  | 'privacy'
  | 'terms';

export interface PrimaryNeuralNode {
  id: NeuralLayerId;
  hemisphere: 'left' | 'right';
  codeTag: string;
  label: string;
  shortLabel: string;
  badge: string;
  /** Exact coordinate in the 40x40 LogyxCodeLogo viewBox space */
  lx: number;
  ly: number;
  /** Multi-hop SVG path from the neural core through relay vertices to this node */
  travelPathD: string;
  /** Intermediate relay node IDs illuminated when traversing to this node */
  relayHopIds: string[];
  /** If set, clicking this node navigates directly to the route instead of opening an overlay */
  directHref?: string;
  labelPlacement: 'left' | 'right';
  hoverSide: 'top' | 'left' | 'right' | 'bottom';
  summary: string;
  teaserBullets: string[];
  teaserMedia: {
    type:
      | 'video'
      | 'image'
      | 'terminal'
      | 'desktop'
      | 'collab'
      | 'pricing'
      | 'bento'
      | 'docs'
      | 'legal';
    src?: string;
    poster?: string;
  };
}

interface RelayNode {
  id: string;
  lx: number;
  ly: number;
}

interface NeuralAxonEdge {
  id: string;
  d: string;
  connects: NeuralLayerId[];
  durationSec: number;
  delaySec: number;
  reverse?: boolean;
}

/**
 * Coordinates (lx, ly) are mapped 1:1 to the exact circular node centers
 * of LogyxCodeLogo (viewBox="0 0 40 40").
 * All left-hemisphere labels extend horizontally left; all right-hemisphere
 * labels extend horizontally right so labels never collide with top/bottom text.
 */
export const PRIMARY_NEURAL_NODES: PrimaryNeuralNode[] = [
  // LEFT HEMISPHERE (>_ Execution, Desktop, Runtime & Governance)
  {
    id: 'workspace',
    hemisphere: 'left',
    codeTag: '01',
    label: 'Launch Workspace',
    shortLabel: 'Workspace',
    badge: '14-Day Pro Trial',
    lx: 14.8,
    ly: 1.1,
    travelPathD: 'M 18.4 12.9 L 12.4 7.9 L 14.8 1.1',
    relayHopIds: ['r-l2', 'r-l1'],
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Spin up your connected engineering workspace with a 1-click starter architecture template.',
    teaserBullets: [
      'Pre-loaded API Gateway RFC + Thoughts Board',
      'Instant 2D Knowledge Graph & Kanban sprint',
      'No credit card required for 14-day Pro trial',
    ],
    teaserMedia: {
      type: 'image',
      src: '/app_hero_image.png',
    },
  },
  {
    id: 'tour',
    hemisphere: 'left',
    codeTag: '02',
    label: 'Product Tour',
    shortLabel: '48s Tour',
    badge: '48s Launch Film',
    lx: 8.1,
    ly: 4.3,
    travelPathD: 'M 18.4 12.9 L 12.4 7.9 L 8.1 4.3',
    relayHopIds: ['r-l2', 'r-l1'],
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Watch how an engineering team sketches on Thoughts Board, links RFCs, ships Kanban tickets, and runs offline on Desktop.',
    teaserBullets: [
      'Full 1080p 60fps real-UI launch film with audio',
      'Live RFC ↔ Graph ↔ Canvas ↔ Kanban flow',
      'Native Desktop app, SQLite & Obsidian mirror',
    ],
    teaserMedia: {
      type: 'image',
      src: `${SUPABASE_MEDIA_BASE}/poster-launch.png`,
    },
  },
  {
    id: 'mcp',
    hemisphere: 'left',
    codeTag: '03',
    label: '51-Tool MCP Server',
    shortLabel: 'MCP Server',
    badge: 'Claude & Cursor',
    lx: 4.2,
    ly: 11.8,
    travelPathD: 'M 18.4 12.9 L 10.2 16.3 L 4.2 11.8',
    relayHopIds: ['r-l2', 'r-l3'],
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Connect Claude Code, Cursor, and Antigravity via Cloud HTTPS (lyx_live_ API key) or Desktop Local MCP (127.0.0.1:47321/mcp).',
    teaserBullets: [
      'Cloud SSE/stdio & zero-latency Desktop Local MCP',
      '51 tools across Docs, Graph, Canvas & Kanban',
      'SHA-256 hashed keys & strict RBAC isolation',
    ],
    teaserMedia: {
      type: 'video',
      src: `${SUPABASE_MEDIA_BASE}/loop-mcp.mp4`,
      poster: `${SUPABASE_MEDIA_BASE}/poster-mcp.png`,
    },
  },
  {
    id: 'kanban',
    hemisphere: 'left',
    codeTag: '04',
    label: 'Graph-Linked Kanban',
    shortLabel: 'Kanban',
    badge: 'Sprint Delivery',
    lx: 1.2,
    ly: 20.0,
    travelPathD: 'M 18.4 12.9 L 10.2 16.3 L 10.2 23.7 L 1.2 20.0',
    relayHopIds: ['r-l2', 'r-l3', 'r-l4'],
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Every Kanban ticket links directly to its specification, Thoughts Board card, rich Markdown editor, and file attachments.',
    teaserBullets: [
      'Rich Markdown detail modal & single-key shortcuts',
      'Unified attachment viewer & drag-and-drop uploads',
      '1-click jump from ticket to RFC or Canvas node',
    ],
    teaserMedia: {
      type: 'video',
      src: `${SUPABASE_MEDIA_BASE}/loop-kanban.mp4`,
      poster: `${SUPABASE_MEDIA_BASE}/poster-kanban.png`,
    },
  },
  {
    id: 'desktop',
    hemisphere: 'left',
    codeTag: '05',
    label: 'Desktop App',
    shortLabel: 'Desktop',
    badge: 'Local-First OS',
    lx: 4.2,
    ly: 28.2,
    travelPathD: 'M 18.4 27.1 L 10.2 23.7 L 4.2 28.2',
    relayHopIds: ['r-l5', 'r-l4'],
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Native Tauri v2 + Rust desktop workspace for macOS, Windows, and Linux with offline SQLite, Obsidian .md mirror, and auto-updates.',
    teaserBullets: [
      'Offline-first SQLite & bidirectional .md vault mirror',
      'Built-in Local MCP server at 127.0.0.1:47321/mcp',
      'Signed in-app auto-updater for Mac, Win & Linux',
    ],
    teaserMedia: { type: 'desktop' },
  },
  {
    id: 'privacy',
    hemisphere: 'left',
    codeTag: '06',
    label: 'Privacy & Security',
    shortLabel: 'Privacy',
    badge: 'Zero-Trust Data',
    lx: 6.0,
    ly: 34.0,
    travelPathD: 'M 18.4 27.1 L 10.2 23.7 L 11.5 31.6 L 6.0 34.0',
    relayHopIds: ['r-l5', 'r-l4', 'r-l7'],
    directHref: '/privacy',
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Strict tenant isolation, SHA-256 hashed lyx_live_ API keys, Better Auth sessions, and zero training on your workspace data.',
    teaserBullets: [
      'Zero LLM training on your private RFCs or boards',
      'SHA-256 API key hashing & scoped RBAC guards',
      'Full Markdown, SVG, and JSON data portability',
    ],
    teaserMedia: { type: 'legal' },
  },
  {
    id: 'terms',
    hemisphere: 'left',
    codeTag: '07',
    label: 'Terms of Service',
    shortLabel: 'Terms',
    badge: 'IP & SLA Terms',
    lx: 14.2,
    ly: 38.8,
    travelPathD: 'M 18.4 27.1 L 11.5 31.6 L 14.2 38.8',
    relayHopIds: ['r-l5', 'r-l7'],
    directHref: '/terms',
    labelPlacement: 'left',
    hoverSide: 'left',
    summary:
      'Transparent customer IP ownership, open export formats, and clear service level commitments.',
    teaserBullets: [
      '100% customer ownership of all specs & diagrams',
      'Transparent monthly & annual billing terms',
      'Self-hosted & dedicated Enterprise options',
    ],
    teaserMedia: { type: 'legal' },
  },

  // RIGHT HEMISPHERE ({/} Knowledge, Docs, Collab, Canvas & Releases)
  {
    id: 'pricing',
    hemisphere: 'right',
    codeTag: '08',
    label: 'Pricing & Tiers',
    shortLabel: 'Pricing',
    badge: '$0 → Team',
    lx: 25.2,
    ly: 1.1,
    travelPathD: 'M 21.6 12.9 L 27.6 7.9 L 25.2 1.1',
    relayHopIds: ['r-r2', 'r-r1'],
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Dual-engine PLG pricing built for solo systems engineers, AI coding agents, and multi-cursor product teams.',
    teaserBullets: [
      'Starter $0/forever + 14-day Pro trial',
      'Pro $10/mo · All 51 Read + Write MCP tools',
      'Team $15/seat · Real-time multi-cursor boards',
    ],
    teaserMedia: { type: 'pricing' },
  },
  {
    id: 'bento',
    hemisphere: 'right',
    codeTag: '09',
    label: 'System Bento Grid',
    shortLabel: 'Bento Grid',
    badge: '6 Core Pillars',
    lx: 31.9,
    ly: 4.3,
    travelPathD: 'M 21.6 12.9 L 27.6 7.9 L 31.9 4.3',
    relayHopIds: ['r-r2', 'r-r1'],
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Explore all six integrated subsystems—Knowledge Graph, BlockNote RFCs, Kanban, MCP Server, Thoughts Board, and Exports.',
    teaserBullets: [
      '4 high-resolution 1080p silent feature loops',
      'Zero lock-in Markdown, SVG & JSON exports',
      'Public read-only /share/[token] board links',
    ],
    teaserMedia: { type: 'bento' },
  },
  {
    id: 'docs',
    hemisphere: 'right',
    codeTag: '10',
    label: 'Documentation Hub',
    shortLabel: 'Docs',
    badge: 'Guides & MCP Ref',
    lx: 35.8,
    ly: 11.8,
    travelPathD: 'M 21.6 12.9 L 29.8 16.3 L 35.8 11.8',
    relayHopIds: ['r-r2', 'r-r3'],
    directHref: '/docs',
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Complete engineering documentation covering BlockNote slash commands, Thoughts Board shortcuts, and all 51 MCP tools.',
    teaserBullets: [
      'Quickstart & workspace ontology architecture',
      'Claude Code, Cursor & Antigravity MCP setup',
      'Machine-readable /llms.txt index for AI agents',
    ],
    teaserMedia: { type: 'docs' },
  },
  {
    id: 'docs-graph',
    hemisphere: 'right',
    codeTag: '11',
    label: 'Knowledge Graph',
    shortLabel: '2D Graph',
    badge: '[[Wiki-Links]]',
    lx: 38.8,
    ly: 20.0,
    travelPathD: 'M 21.6 12.9 L 29.8 16.3 L 29.8 23.7 L 38.8 20.0',
    relayHopIds: ['r-r2', 'r-r3', 'r-r4'],
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Type [[ inside BlockNote to weave bidirectional document links and inspect blast-radius dependencies in a 2D force graph.',
    teaserBullets: [
      'Slash-command RFC editor with version snapshots',
      'Interactive 2D force-directed dependency graph',
      'Clean human-readable /s/:sid short URLs',
    ],
    teaserMedia: {
      type: 'video',
      src: `${SUPABASE_MEDIA_BASE}/loop-graph.mp4`,
      poster: `${SUPABASE_MEDIA_BASE}/poster-graph.png`,
    },
  },
  {
    id: 'collab-plugins',
    hemisphere: 'right',
    codeTag: '12',
    label: 'Live Collab & Plugins',
    shortLabel: 'Collab & Plugins',
    badge: '60fps + SDK',
    lx: 35.8,
    ly: 28.2,
    travelPathD: 'M 21.6 27.1 L 29.8 23.7 L 35.8 28.2',
    relayHopIds: ['r-r5', 'r-r4'],
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Real-time 60fps multi-cursor presence, Figma-style live cursor chat, direct-DOM drags, and a sandboxed Plugin SDK.',
    teaserBullets: [
      '60fps WebSocket cursors & ephemeral cursor chat',
      'Smooth direct-DOM element drags across devices',
      'Sandboxed plugin manifest & capability approvals',
    ],
    teaserMedia: { type: 'collab' },
  },
  {
    id: 'canvas',
    hemisphere: 'right',
    codeTag: '13',
    label: 'Thoughts Board',
    shortLabel: 'Live Canvas',
    badge: 'Live Canvas',
    lx: 34.0,
    ly: 34.0,
    travelPathD: 'M 21.6 27.1 L 29.8 23.7 L 28.5 31.6 L 34.0 34.0',
    relayHopIds: ['r-r5', 'r-r4', 'r-r7'],
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Infinite 60fps rough.js spatial architecture canvas with Fokera nodes, collapsible Thought Bubbles, and curved bound arrows.',
    teaserBullets: [
      'Hand-drawn vector shapes & nested containers',
      'Real-time multi-cursor presence & board ops',
      'Instant sandbox—test in browser with no login',
    ],
    teaserMedia: {
      type: 'video',
      src: `${SUPABASE_MEDIA_BASE}/loop-canvas.mp4`,
      poster: `${SUPABASE_MEDIA_BASE}/poster-canvas.png`,
    },
  },
  {
    id: 'changelog',
    hemisphere: 'right',
    codeTag: '14',
    label: 'Release Changelog',
    shortLabel: 'Changelog',
    badge: 'v0.1.8 Live',
    lx: 25.8,
    ly: 38.8,
    travelPathD: 'M 21.6 27.1 L 28.5 31.6 L 25.8 38.8',
    relayHopIds: ['r-r5', 'r-r7'],
    directHref: '/changelog',
    labelPlacement: 'right',
    hoverSide: 'right',
    summary:
      'Unified Web and Desktop SemVer release notes—every feature, UX polish, performance win, and fix tracked in one timeline.',
    teaserBullets: [
      'Synchronized Web, Desktop, API & MCP releases',
      'Automated GitHub Release notes & updater feed',
      'Direct links to download installers per platform',
    ],
    teaserMedia: { type: 'docs' },
  },
];

/**
 * Interior vertices of the 40x40 LogyxCodeLogo mesh
 */
const RELAY_NODES: RelayNode[] = [
  { id: 'r-l1', lx: 12.4, ly: 7.9 },
  { id: 'r-l2', lx: 18.4, ly: 12.9 },
  { id: 'r-l3', lx: 10.2, ly: 16.3 },
  { id: 'r-l4', lx: 10.2, ly: 23.7 },
  { id: 'r-l5', lx: 18.4, ly: 27.1 },
  { id: 'r-l7', lx: 11.5, ly: 31.6 },
  { id: 'r-r1', lx: 27.6, ly: 7.9 },
  { id: 'r-r2', lx: 21.6, ly: 12.9 },
  { id: 'r-r3', lx: 29.8, ly: 16.3 },
  { id: 'r-r4', lx: 29.8, ly: 23.7 },
  { id: 'r-r5', lx: 21.6, ly: 27.1 },
  { id: 'r-r7', lx: 28.5, ly: 31.6 },
];

/**
 * Neural Axon paths in the exact 0..40 coordinate system of LogyxCodeLogo
 */
const NEURAL_AXON_EDGES: NeuralAxonEdge[] = [
  // Left Hemisphere Perimeter & Interior Mesh
  {
    id: 'edge-ws-tour',
    d: 'M 14.8 1.1 L 8.1 4.3 L 4.2 11.8 L 1.2 20.0',
    connects: ['workspace', 'tour', 'mcp', 'kanban'],
    durationSec: 3.0,
    delaySec: 0,
  },
  {
    id: 'edge-kanban-terms',
    d: 'M 1.2 20.0 L 4.2 28.2 L 6.0 34.0 L 14.2 38.8',
    connects: ['kanban', 'desktop', 'privacy', 'terms'],
    durationSec: 3.1,
    delaySec: 0.4,
  },
  {
    id: 'edge-ws-interior-l',
    d: 'M 14.8 1.1 L 12.4 7.9 L 18.4 12.9 L 10.2 16.3 L 4.2 11.8',
    connects: ['workspace', 'tour', 'mcp'],
    durationSec: 2.8,
    delaySec: 0.2,
  },
  {
    id: 'edge-l-spine',
    d: 'M 18.4 12.9 L 10.2 16.3 L 10.2 23.7 L 18.4 27.1 L 14.2 38.8',
    connects: ['workspace', 'mcp', 'kanban', 'terms'],
    durationSec: 3.2,
    delaySec: 0.6,
  },
  {
    id: 'edge-l-lower-mesh',
    d: 'M 1.2 20.0 L 10.2 23.7 L 11.5 31.6 L 6.0 34.0',
    connects: ['kanban', 'desktop', 'privacy', 'terms'],
    durationSec: 2.6,
    delaySec: 0.8,
  },
  // Right Hemisphere Perimeter & Interior Mesh
  {
    id: 'edge-pricing-graph',
    d: 'M 25.2 1.1 L 31.9 4.3 L 35.8 11.8 L 38.8 20.0',
    connects: ['pricing', 'bento', 'docs', 'docs-graph'],
    durationSec: 3.0,
    delaySec: 0.3,
  },
  {
    id: 'edge-graph-canvas',
    d: 'M 38.8 20.0 L 35.8 28.2 L 34.0 34.0 L 25.8 38.8',
    connects: ['docs-graph', 'collab-plugins', 'canvas', 'changelog'],
    durationSec: 2.9,
    delaySec: 0.5,
  },
  {
    id: 'edge-pricing-interior-r',
    d: 'M 25.2 1.1 L 27.6 7.9 L 21.6 12.9 L 29.8 16.3 L 35.8 11.8',
    connects: ['pricing', 'bento', 'docs'],
    durationSec: 2.8,
    delaySec: 0.1,
  },
  {
    id: 'edge-r-spine',
    d: 'M 21.6 12.9 L 29.8 16.3 L 29.8 23.7 L 21.6 27.1 L 25.8 38.8',
    connects: ['pricing', 'docs', 'docs-graph', 'canvas', 'changelog'],
    durationSec: 3.2,
    delaySec: 0.7,
  },
  {
    id: 'edge-r-lower-mesh',
    d: 'M 38.8 20.0 L 29.8 23.7 L 28.5 31.6 L 34.0 34.0',
    connects: ['docs-graph', 'collab-plugins', 'canvas'],
    durationSec: 2.6,
    delaySec: 0.9,
  },
  // Cross-Hemisphere Corpus Callosum Synaptic Bridges (keeps >_ and {/} clear)
  {
    id: 'edge-bridge-crown',
    d: 'M 14.8 1.1 L 25.2 1.1',
    connects: ['workspace', 'pricing'],
    durationSec: 2.0,
    delaySec: 0.2,
  },
  {
    id: 'edge-bridge-upper',
    d: 'M 18.4 12.9 L 21.6 12.9',
    connects: ['tour', 'mcp', 'bento', 'docs'],
    durationSec: 1.8,
    delaySec: 0.5,
  },
  {
    id: 'edge-bridge-lower',
    d: 'M 18.4 27.1 L 21.6 27.1',
    connects: ['kanban', 'desktop', 'privacy', 'docs-graph', 'collab-plugins', 'canvas'],
    durationSec: 1.8,
    delaySec: 0.3,
    reverse: true,
  },
  {
    id: 'edge-bridge-base',
    d: 'M 14.2 38.8 L 25.8 38.8',
    connects: ['terms', 'canvas', 'changelog'],
    durationSec: 2.1,
    delaySec: 0.6,
  },
];

function getNodeIcon(id: NeuralLayerId): React.ReactNode {
  switch (id) {
    case 'workspace':
      return <Rocket className="size-3.5 text-primary" />;
    case 'pricing':
      return <CreditCard className="size-3.5 text-primary" />;
    case 'tour':
      return <Play className="size-3.5 text-primary" />;
    case 'mcp':
      return <Terminal className="size-3.5 text-primary" />;
    case 'kanban':
      return <Kanban className="size-3.5 text-primary" />;
    case 'desktop':
      return <Monitor className="size-3.5 text-primary" />;
    case 'bento':
      return <LayoutGrid className="size-3.5 text-primary" />;
    case 'docs':
      return <BookOpen className="size-3.5 text-primary" />;
    case 'docs-graph':
      return <Network className="size-3.5 text-primary" />;
    case 'collab-plugins':
      return <Blocks className="size-3.5 text-primary" />;
    case 'canvas':
      return <Workflow className="size-3.5 text-primary" />;
    case 'changelog':
      return <History className="size-3.5 text-primary" />;
    case 'privacy':
      return <Shield className="size-3.5 text-primary" />;
    case 'terms':
      return <FileText className="size-3.5 text-primary" />;
  }
}

function getLabelPlacementClasses(
  placement: PrimaryNeuralNode['labelPlacement'],
): string {
  switch (placement) {
    case 'left':
      return 'right-full mr-3.5 top-1/2 -translate-y-1/2 text-right items-end';
    case 'right':
      return 'left-full ml-3.5 top-1/2 -translate-y-1/2 text-left items-start';
  }
}

function computeHoverCardPlacement(
  node: PrimaryNeuralNode,
  viewportWidth: number,
  stagePx: number,
): {
  side: 'left' | 'right';
  align: 'start' | 'center' | 'end';
  sideOffset: number;
  cardWidth: number;
} {
  const side = node.hemisphere === 'left' ? 'left' : 'right';
  const align: 'start' | 'center' | 'end' =
    node.ly < 10 ? 'start' : node.ly > 30 ? 'end' : 'center';

  const distNodeToLogoOuterEdge =
    node.hemisphere === 'left'
      ? (node.lx / 40) * stagePx
      : ((40 - node.lx) / 40) * stagePx;

  const sideSpaceOutsideLogo = Math.max(0, (viewportWidth - stagePx) / 2);

  // Place the inner edge of every hover card strictly 16px outside the 40x40 logo bounding box
  // (and at least 18px clear of the hovered node's pulsing ring) so it never covers the logo
  // or the animated neural paths.
  const sideOffset = Math.round(Math.max(18, distNodeToLogoOuterEdge + 2));

  // Total horizontal space outside the logo minus 16px logo gap and 16px screen-edge margin
  const availableWidthOutsideLogo = Math.floor(sideSpaceOutsideLogo - 32);
  const cardWidth = Math.min(
    480,
    Math.max(260, availableWidthOutsideLogo),
  );

  return { side, align, sideOffset, cardWidth };
}

interface MotionSafeVideoProps
  extends React.VideoHTMLAttributes<HTMLVideoElement> {
  reducedMotion: boolean;
}

const MotionSafeVideo: React.FC<MotionSafeVideoProps> = ({
  reducedMotion,
  autoPlay = true,
  controls,
  ...props
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (reducedMotion) {
      el.pause();
    } else if (autoPlay) {
      const maybePromise = el.play();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Ignore autoplay restriction rejections.
        });
      }
    }
  }, [autoPlay, reducedMotion]);

  return (
    <video
      ref={videoRef}
      autoPlay={autoPlay && !reducedMotion}
      controls={controls || reducedMotion}
      {...props}
    />
  );
};

const NodeTeaserVisual: React.FC<{
  node: PrimaryNeuralNode;
  reducedMotion: boolean;
}> = ({ node, reducedMotion }) => {
  const media = node.teaserMedia;

  if (media.type === 'video' && media.src) {
    return (
      <div className="relative h-56 w-full overflow-hidden rounded-md border border-primary/20 bg-obsidian">
        <MotionSafeVideo
          reducedMotion={reducedMotion}
          src={media.src}
          poster={media.poster}
          width={1920}
          height={1080}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className="size-full object-cover"
        />
        <Badge
          variant="secondary"
          className="absolute bottom-2 left-2 bg-obsidian/80 text-[10px] font-mono text-porcelain backdrop-blur-xs"
        >
          1080P 60FPS PREVIEW
        </Badge>
      </div>
    );
  }

  if (media.type === 'image' && media.src) {
    return (
      <div className="relative h-56 w-full overflow-hidden rounded-md border border-primary/20 bg-obsidian">
        <Image
          src={media.src}
          alt={node.label}
          fill
          sizes="500px"
          className="object-cover"
        />
        <div className="absolute inset-0 flex items-center justify-center bg-scrim">
          <Badge className="gap-1.5 font-mono text-[11px]">
            <Play className="size-3 fill-current" />
            {node.badge}
          </Badge>
        </div>
      </div>
    );
  }

  if (media.type === 'terminal') {
    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-primary/20 bg-obsidian/85 p-2.5 font-mono text-[11px]">
        <div className="text-emerald-400">
          $ claude mcp add logyxcode --key lyx_live_...
        </div>
        <div className="text-sky-300/90">
          local: http://127.0.0.1:47321/mcp
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge variant="secondary" className="text-[10px] font-mono">
            search_documents
          </Badge>
          <Badge variant="secondary" className="text-[10px] font-mono">
            upsert_board_elements
          </Badge>
          <Badge variant="secondary" className="text-[10px] font-mono">
            move_ticket
          </Badge>
        </div>
      </div>
    );
  }

  if (media.type === 'desktop') {
    return (
      <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
        <div className="rounded-md border border-primary/30 bg-primary/10 p-2 text-center text-foreground">
          <div className="font-bold">macOS</div>
          <div className="text-muted-foreground">arm64 / x64</div>
        </div>
        <div className="rounded-md border border-primary/30 bg-primary/10 p-2 text-center text-foreground">
          <div className="font-bold">Windows</div>
          <div className="text-muted-foreground">x64 Setup</div>
        </div>
        <div className="rounded-md border border-primary/30 bg-primary/10 p-2 text-center text-foreground">
          <div className="font-bold">Linux</div>
          <div className="text-muted-foreground">AppImage / deb</div>
        </div>
      </div>
    );
  }

  if (media.type === 'collab') {
    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-primary/20 bg-obsidian/85 p-2.5 font-mono text-[11px]">
        <div className="flex items-center justify-between text-emerald-400">
          <span>60fps multi-cursor sync</span>
          <Badge variant="secondary" className="text-[10px] font-mono">
            LIVE CHAT
          </Badge>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge variant="secondary" className="text-[10px] font-mono">
            Direct-DOM drags
          </Badge>
          <Badge variant="secondary" className="text-[10px] font-mono">
            Plugin SDK
          </Badge>
        </div>
      </div>
    );
  }

  if (media.type === 'pricing') {
    return (
      <div className="grid grid-cols-3 gap-1.5 font-mono text-xs">
        <div className="rounded-md border border-border/60 bg-muted/40 p-2 text-center">
          <div className="text-[10px] text-muted-foreground">Starter</div>
          <div className="font-bold text-foreground">$0</div>
        </div>
        <div className="rounded-md border border-primary/40 bg-primary/10 p-2 text-center">
          <div className="text-[10px] text-primary">Pro</div>
          <div className="font-bold text-foreground">$10/mo</div>
        </div>
        <div className="rounded-md border border-border/60 bg-muted/40 p-2 text-center">
          <div className="text-[10px] text-muted-foreground">Team</div>
          <div className="font-bold text-foreground">$15/seat</div>
        </div>
      </div>
    );
  }

  if (media.type === 'docs' || media.type === 'legal') {
    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-primary/20 bg-muted/30 p-2.5 text-xs">
        {node.teaserBullets.map((item) => (
          <div key={item} className="flex items-start gap-1.5">
            <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span className="text-muted-foreground">{item}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
      <div className="rounded border border-primary/20 bg-primary/5 px-2 py-1.5 text-foreground">
        2D Force Graph
      </div>
      <div className="rounded border border-primary/20 bg-primary/5 px-2 py-1.5 text-foreground">
        BlockNote RFCs
      </div>
      <div className="rounded border border-primary/20 bg-primary/5 px-2 py-1.5 text-foreground">
        Thoughts Board
      </div>
      <div className="rounded border border-primary/20 bg-primary/5 px-2 py-1.5 text-foreground">
        .md / .svg / .json
      </div>
    </div>
  );
};

const McpLayerStage: React.FC<{
  node: PrimaryNeuralNode;
  isAuthenticated: boolean;
  showMcpVideo: boolean;
  setShowMcpVideo: React.Dispatch<React.SetStateAction<boolean>>;
  reducedMotion: boolean;
}> = ({
  node,
  isAuthenticated,
  showMcpVideo,
  setShowMcpVideo,
  reducedMotion,
}) => (
  <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-10 pb-12">
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button
        type="button"
        size="sm"
        radius="sm"
        variant={showMcpVideo ? 'solid' : 'bordered'}
        onClick={() => setShowMcpVideo(true)}
        className="gap-1.5"
      >
        <Play className="size-3.5" />
        39s MCP Agent Demo (with Audio)
      </Button>
      <Button
        type="button"
        size="sm"
        radius="sm"
        variant={!showMcpVideo ? 'solid' : 'bordered'}
        onClick={() => setShowMcpVideo(false)}
        className="gap-1.5"
      >
        <Terminal className="size-3.5" />
        Interactive Terminal Setup
      </Button>
    </div>

    {showMcpVideo ? (
      <div className="w-full max-w-5xl">
        <MacWindow ratio={16 / 9} title="logyxcode-51-tool-mcp-demo.mp4">
          <MotionSafeVideo
            reducedMotion={reducedMotion}
            src={`${SUPABASE_MEDIA_BASE}/mcp-demo.mp4`}
            poster={`${SUPABASE_MEDIA_BASE}/poster-mcp.png`}
            width={1920}
            height={1080}
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="size-full object-contain bg-obsidian"
          />
        </MacWindow>
      </div>
    ) : (
      <TerminalSnippet />
    )}

    <div className="grid w-full max-w-5xl grid-cols-1 gap-4 md:grid-cols-3">
      {node.teaserBullets.map((item) => (
        <Card key={item} className="border-primary/20 bg-card/60 py-4">
          <CardContent className="flex items-start gap-2.5 px-4 py-0 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{item}</span>
          </CardContent>
        </Card>
      ))}
    </div>
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button asChild size="lg" radius="sm" className="gap-2">
        <Link href="/docs/mcp">
          Open Full 51-Tool MCP Reference
          <ArrowUpRight className="size-4" />
        </Link>
      </Button>
      <Button asChild size="lg" radius="sm" variant="bordered">
        <Link
          href={
            isAuthenticated ? '/workspace' : '/signup?callbackURL=/workspace'
          }
        >
          Generate lyx_live_ API Key
        </Link>
      </Button>
    </div>
  </div>
);

const DesktopLayerStage: React.FC<{ node: PrimaryNeuralNode }> = ({ node }) => (
  <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-10 pb-12">
    <div className="text-center">
      <Badge variant="secondary" className="mb-3 font-mono text-xs">
        TAURI V2 · RUST HOST · LOCAL-FIRST
      </Badge>
      <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
        Run LogyxCode <span className="text-primary">offline at native speed_</span>
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
        {node.summary}
      </p>
    </div>

    <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
      <Card className="border-primary/20 bg-card/60 py-5">
        <CardHeader className="px-5 py-0">
          <Badge variant="secondary" className="w-fit font-mono text-[11px]">
            OFFLINE STORAGE
          </Badge>
          <CardTitle className="mt-2 text-lg">
            SQLite + Obsidian .md Vault
          </CardTitle>
          <CardDescription>
            Every document mirrors cleanly to local Markdown folders while
            syncing smoothly when you reconnect.
          </CardDescription>
        </CardHeader>
      </Card>
      <Card className="border-primary/20 bg-card/60 py-5">
        <CardHeader className="px-5 py-0">
          <Badge variant="secondary" className="w-fit font-mono text-[11px]">
            LOCAL MCP SERVER
          </Badge>
          <CardTitle className="mt-2 text-lg">
            127.0.0.1:47321/mcp
          </CardTitle>
          <CardDescription>
            Zero-latency loopback server exposing all 51 MCP tools directly to
            your local coding agents.
          </CardDescription>
        </CardHeader>
      </Card>
      <Card className="border-primary/20 bg-card/60 py-5">
        <CardHeader className="px-5 py-0">
          <Badge variant="secondary" className="w-fit font-mono text-[11px]">
            SIGNED AUTO-UPDATER
          </Badge>
          <CardTitle className="mt-2 text-lg">
            macOS, Windows &amp; Linux
          </CardTitle>
          <CardDescription>
            Built-in signature-verified updates deliver new releases without
            redownloading installers.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>

    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button asChild size="lg" radius="sm" className="gap-2">
        <Link href="/download">
          Download Desktop App
          <ArrowUpRight className="size-4" />
        </Link>
      </Button>
      <Button asChild size="lg" radius="sm" variant="bordered">
        <Link href="/docs/desktop">Read Desktop Docs</Link>
      </Button>
    </div>
  </div>
);

const CollabPluginsLayerStage: React.FC<{ node: PrimaryNeuralNode }> = ({
  node,
}) => (
  <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-10 pb-12">
    <div className="text-center">
      <Badge variant="secondary" className="mb-3 font-mono text-xs">
        REAL-TIME PRESENCE · PLUGIN ECOSYSTEM
      </Badge>
      <h2 className="text-3xl font-bold tracking-tight md:text-5xl">
        Multiplayer speed meets <span className="text-primary">extensibility_</span>
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
        {node.summary}
      </p>
    </div>

    <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
      <Card className="border-primary/20 bg-card/60 py-5">
        <CardHeader className="px-5 py-0">
          <Badge variant="secondary" className="w-fit font-mono text-[11px]">
            LIVE COLLABORATION
          </Badge>
          <CardTitle className="mt-2 text-xl">
            60fps Cursors &amp; Cursor Chat
          </CardTitle>
          <CardDescription>
            Collaborate across web and desktop with smooth direct-DOM element
            drags and Figma-style ephemeral cursor messages right on the board.
          </CardDescription>
        </CardHeader>
      </Card>
      <Card className="border-primary/20 bg-card/60 py-5">
        <CardHeader className="px-5 py-0">
          <Badge variant="secondary" className="w-fit font-mono text-[11px]">
            SANDBOXED PLUGIN SDK
          </Badge>
          <CardTitle className="mt-2 text-xl">
            Extend Your Workspace Safely
          </CardTitle>
          <CardDescription>
            Install reviewed workspace plugins with explicit capability
            permissions, drift re-approval, and clean UI slots.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>

    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button asChild size="lg" radius="sm" className="gap-2">
        <Link href="/docs/plugins">
          Explore Plugin SDK
          <ArrowUpRight className="size-4" />
        </Link>
      </Button>
      <Button asChild size="lg" radius="sm" variant="bordered">
        <Link href="/canvas-playground">Try Live Canvas</Link>
      </Button>
    </div>
  </div>
);

const FullScreenLayerStage: React.FC<{
  node: PrimaryNeuralNode;
  isAuthenticated: boolean;
  tourMode: TourViewMode;
  setTourMode: React.Dispatch<React.SetStateAction<TourViewMode>>;
  showMcpVideo: boolean;
  setShowMcpVideo: React.Dispatch<React.SetStateAction<boolean>>;
  reducedMotion: boolean;
}> = ({
  node,
  isAuthenticated,
  tourMode,
  setTourMode,
  showMcpVideo,
  setShowMcpVideo,
  reducedMotion,
}) => {
  if (node.id === 'workspace') {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-10 py-6">
        <CTASection />
        <SocialProofSection />
      </div>
    );
  }

  if (node.id === 'pricing') {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-12 pb-12">
        <PricingSection />
        <CTASection />
      </div>
    );
  }

  if (node.id === 'bento') {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-12 pb-12">
        <BentoGrid />
        <CTASection />
      </div>
    );
  }

  if (node.id === 'mcp') {
    return (
      <McpLayerStage
        node={node}
        isAuthenticated={isAuthenticated}
        showMcpVideo={showMcpVideo}
        setShowMcpVideo={setShowMcpVideo}
        reducedMotion={reducedMotion}
      />
    );
  }

  if (node.id === 'desktop') {
    return <DesktopLayerStage node={node} />;
  }

  if (node.id === 'collab-plugins') {
    return <CollabPluginsLayerStage node={node} />;
  }

  if (node.id === 'docs-graph') {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-12 pb-12">
        <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="border-primary/20 bg-card/60 overflow-hidden py-4">
            <CardHeader className="px-4 py-0">
              <Badge variant="secondary" className="w-fit font-mono text-xs">
                BLOCKNOTE ENGINEERING RFCS
              </Badge>
              <CardTitle className="mt-1 text-xl">
                Bidirectional Specs with [[Wiki-Links]]
              </CardTitle>
              <CardDescription>
                Write rich technical RFCs with slash commands, version
                snapshots, and clean /s/:sid short URLs.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 pt-2 pb-0">
              <div className="aspect-video w-full overflow-hidden rounded-lg border border-primary/20 bg-obsidian">
                <MotionSafeVideo
                  reducedMotion={reducedMotion}
                  src={`${SUPABASE_MEDIA_BASE}/loop-docs.mp4`}
                  poster={`${SUPABASE_MEDIA_BASE}/poster-docs.png`}
                  width={1920}
                  height={1080}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  className="size-full object-cover"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-primary/20 bg-card/60 overflow-hidden py-4">
            <CardHeader className="px-4 py-0">
              <Badge variant="secondary" className="w-fit font-mono text-xs">
                2D FORCE-DIRECTED GRAPH
              </Badge>
              <CardTitle className="mt-1 text-xl">
                Live Blast-Radius Dependency Graph
              </CardTitle>
              <CardDescription>
                Inspect every upstream and downstream document, Fokera node, and
                sprint ticket before shipping changes.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 pt-2 pb-0">
              <div className="aspect-video w-full overflow-hidden rounded-lg border border-primary/20 bg-obsidian">
                <MotionSafeVideo
                  reducedMotion={reducedMotion}
                  src={`${SUPABASE_MEDIA_BASE}/loop-graph.mp4`}
                  poster={`${SUPABASE_MEDIA_BASE}/poster-graph.png`}
                  width={1920}
                  height={1080}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  className="size-full object-cover"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <FeaturesSection />
      </div>
    );
  }

  if (node.id === 'kanban') {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-12 pb-12">
        <div className="w-full max-w-5xl">
          <MacWindow ratio={16 / 9} title="logyxcode-graph-linked-kanban.mp4">
            <MotionSafeVideo
              reducedMotion={reducedMotion}
              src={`${SUPABASE_MEDIA_BASE}/loop-kanban.mp4`}
              poster={`${SUPABASE_MEDIA_BASE}/poster-kanban.png`}
              width={1920}
              height={1080}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              className="size-full object-cover bg-obsidian"
            />
          </MacWindow>
        </div>

        <div className="grid w-full max-w-5xl grid-cols-1 gap-4 md:grid-cols-3">
          {node.teaserBullets.map((item) => (
            <Card key={item} className="border-primary/20 bg-card/60 py-4">
              <CardContent className="flex items-start gap-2.5 px-4 py-0 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{item}</span>
              </CardContent>
            </Card>
          ))}
        </div>

        <SocialProofSection />
      </div>
    );
  }

  if (node.id === 'canvas') {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-10 pb-12">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg" radius="sm" className="gap-2">
            <Link href="/canvas-playground">
              Launch Live Canvas Playground (No Login)
              <ArrowUpRight className="size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" radius="sm" variant="bordered">
            <Link
              href={
                isAuthenticated
                  ? '/workspace'
                  : '/signup?callbackURL=/workspace'
              }
            >
              {isAuthenticated ? 'Enter Workspace' : 'Start 14-Day Pro Trial'}
            </Link>
          </Button>
        </div>

        <div className="w-full max-w-5xl">
          <MacWindow ratio={16 / 9} title="logyxcode-thoughts-board-canvas.mp4">
            <MotionSafeVideo
              reducedMotion={reducedMotion}
              src={`${SUPABASE_MEDIA_BASE}/loop-canvas.mp4`}
              poster={`${SUPABASE_MEDIA_BASE}/poster-canvas.png`}
              width={1920}
              height={1080}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              className="size-full object-cover bg-obsidian"
            />
          </MacWindow>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-8 pb-12">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          type="button"
          size="sm"
          radius="sm"
          variant={tourMode === 'launch' ? 'solid' : 'bordered'}
          onClick={() => setTourMode('launch')}
          className="gap-1.5"
        >
          <Play className="size-3.5" />
          48s Launch Film (with Audio)
        </Button>
        <Button
          type="button"
          size="sm"
          radius="sm"
          variant={tourMode === 'mcp' ? 'solid' : 'bordered'}
          onClick={() => setTourMode('mcp')}
          className="gap-1.5"
        >
          <Terminal className="size-3.5" />
          39s MCP Agent Demo (with Audio)
        </Button>
        <Button
          type="button"
          size="sm"
          radius="sm"
          variant={tourMode === 'preview' ? 'solid' : 'bordered'}
          onClick={() => setTourMode('preview')}
        >
          Interactive Workspace Preview
        </Button>
      </div>

      <TiltedCard
        rotateAmplitude={tourMode === 'preview' ? 4 : 0}
        scaleOnHover={tourMode === 'preview' ? 1.01 : 1}
        className="w-full max-w-5xl"
      >
        <MacWindow
          ratio={tourMode === 'preview' ? 2558 / 1272 : 16 / 9}
          title={
            tourMode === 'launch'
              ? 'logyxcode-launch-film.mp4'
              : tourMode === 'mcp'
                ? 'logyxcode-51-tool-mcp-demo.mp4'
                : 'logyxcode-app-preview.png'
          }
        >
          {tourMode !== 'preview' ? (
            <MotionSafeVideo
              key={tourMode}
              reducedMotion={reducedMotion}
              src={`${SUPABASE_MEDIA_BASE}/${tourMode === 'launch' ? 'launch-tour.mp4' : 'mcp-demo.mp4'}`}
              poster={`${SUPABASE_MEDIA_BASE}/${tourMode === 'launch' ? 'poster-launch.png' : 'poster-mcp.png'}`}
              width={1920}
              height={1080}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="size-full object-contain bg-obsidian"
            />
          ) : (
            <div className="relative size-full group">
              <Image
                src="/app_hero_image.png"
                alt="LogyxCode connected workspace showing BlockNote RFCs, Thoughts Board canvas, and knowledge graph"
                fill
                priority
                className="object-cover"
              />
              <button
                type="button"
                onClick={() => setTourMode('launch')}
                aria-label="Play LogyxCode product launch video"
                className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-2 rounded-md border border-primary/40 bg-obsidian/85 px-4 py-2 text-xs font-mono text-porcelain shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-[0.97] hover:border-primary"
              >
                <Play className="size-3.5 fill-primary text-primary" />
                Play Product Tour
              </button>
            </div>
          )}
        </MacWindow>
      </TiltedCard>
    </div>
  );
};

export interface NeuralLogoHeroProps {
  isAuthenticated: boolean;
  onTriggerTour?: () => void;
}

const NeuralLogoHero: React.FC<NeuralLogoHeroProps> = ({
  isAuthenticated,
  onTriggerTour,
}) => {
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageLayout, setStageLayout] = useState<{
    vw: number;
    stagePx: number;
  }>({ vw: 1440, stagePx: 480 });
  const [hoveredNodeId, setHoveredNodeId] = useState<NeuralLayerId | null>(
    null,
  );
  const [travelingNodeId, setTravelingNodeId] = useState<NeuralLayerId | null>(
    null,
  );
  const [activeLayerId, setActiveLayerId] = useState<NeuralLayerId | null>(
    null,
  );
  const [lastVisitedNode, setLastVisitedNode] =
    useState<PrimaryNeuralNode | null>(null);
  const [tourMode, setTourMode] = useState<TourViewMode>('launch');
  const [showMcpVideo, setShowMcpVideo] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [signalsPaused, setSignalsPaused] = useState(false);

  const activeLayerNode =
    PRIMARY_NEURAL_NODES.find((n) => n.id === activeLayerId) ?? null;
  const focusedRouteNode =
    PRIMARY_NEURAL_NODES.find(
      (n) => n.id === (travelingNodeId ?? hoveredNodeId ?? activeLayerId),
    ) ?? null;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const measure = (): void => {
      const vw = window.innerWidth;
      const stagePx =
        stageRef.current?.clientWidth ??
        Math.min(vw * 0.64, window.innerHeight * 0.54, 500);
      setStageLayout({ vw, stagePx });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mediaQuery.matches) {
        setPrefersReducedMotion(true);
        setSignalsPaused(true);
      }
      const handleChange = (event: MediaQueryListEvent) => {
        setPrefersReducedMotion(event.matches);
        setSignalsPaused(event.matches);
      };
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.replace('#', '');
    if (hash === 'pricing') {
      setActiveLayerId('pricing');
    }
  }, []);

  useEffect(() => {
    if (!activeLayerId || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveLayerId(null);
        setTravelingNodeId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLayerId]);

  const handleSelectLayer = (node: PrimaryNeuralNode): void => {
    // Direct page routes (Docs, Privacy, Terms) navigate straight to their dedicated pages
    if (node.directHref) {
      router.push(node.directHref);
      return;
    }

    setLastVisitedNode(node);
    setTravelingNodeId(node.id);
    if (node.id === 'tour') {
      setTourMode('launch');
      onTriggerTour?.();
    }
    if (node.id === 'mcp') {
      setShowMcpVideo(true);
    }
    setActiveLayerId(node.id);
  };

  // Compute camera transform-origin in % so traveling in/out glides along the exact node vector
  const targetOriginNode = activeLayerNode ?? lastVisitedNode;
  const focusOriginX = targetOriginNode
    ? `${(targetOriginNode.lx / 40) * 100}%`
    : '50%';
  const focusOriginY = targetOriginNode
    ? `${(targetOriginNode.ly / 40) * 100}%`
    : '50%';

  return (
    <div
      aria-label="LogyxCode Full-Screen Interactive Neural Architecture OS"
      className="relative flex h-[calc(100dvh-56px)] w-full items-center justify-center overflow-clip select-none"
    >
      {/* Floating Bottom-Left Signal Control (Never conflicts with navbar or top layer tabs) */}
      <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          radius="sm"
          onClick={() => setSignalsPaused((prev) => !prev)}
          aria-pressed={signalsPaused}
          className="h-8 gap-1.5 border-primary/30 bg-background/85 font-mono text-[11px] shadow-md backdrop-blur-md active:scale-[0.97]"
        >
          {signalsPaused ? (
            <>
              <Activity className="size-3.5 text-primary" />
              Resume Signals
            </>
          ) : (
            <>
              <Pause className="size-3.5 text-primary" />
              Pause Signals
            </>
          )}
        </Button>
      </div>

      {/* The Neural Brain Network Canvas (initial={false} guarantees instant SSR paint on refresh) */}
      <motion.div
        initial={false}
        style={{ transformOrigin: `${focusOriginX} ${focusOriginY}` }}
        animate={
          activeLayerNode
            ? {
                scale: 2.35,
                opacity: 0,
              }
            : {
                scale: 1,
                opacity: 1,
              }
        }
        transition={{
          duration: signalsPaused ? 0.15 : 0.42,
          ease: [0.16, 1, 0.3, 1],
        }}
        className={cn(
          'relative flex size-full flex-col items-center justify-center px-6 py-4 will-change-transform',
          activeLayerNode !== null && 'pointer-events-none',
        )}
      >
        {/* Ambient radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,color-mix(in_srgb,var(--primary)_16%,transparent),transparent_58%)]"
        />

        {/* Floating Header Above the Brain with Generous Bottom Margin */}
        <div className="pointer-events-none mb-6 flex flex-col items-center text-center sm:mb-8">
          <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl md:text-3xl">
            Connected Engineering &amp;{' '}
            <span className="text-primary">AI-Agent Workspace_</span>
          </h1>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            Hover any neural node to preview · Click a node to travel through
            the network
          </p>
        </div>

        {/* 1:1 Square Coordinate Stage Matching LogyxCodeLogo (viewBox="0 0 40 40") */}
        <div
          ref={stageRef}
          className="relative aspect-square h-[min(54vw,50dvh)] w-[min(54vw,50dvh)] max-h-[450px] max-w-[450px]"
        >
          <svg
            viewBox="0 0 40 40"
            className="size-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="spinal-pulse-grad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#6366f1" stopOpacity="1" />
                <stop offset="50%" stopColor="#a855f7" stopOpacity="1" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="1" />
              </linearGradient>
              <filter
                id="synapse-glow"
                x="-40%"
                y="-40%"
                width="180%"
                height="180%"
              >
                <feGaussianBlur stdDeviation="0.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Exact LogyxCodeLogo Geometry (Unobstructed >_ and {/} in the center!) */}
            <g className="text-primary/25">
              <LogyxCodeLogo size={40} />
            </g>

            {/* Neural Axon Pathways & Traveling Spinal Signals in 0..40 space */}
            {NEURAL_AXON_EDGES.map((edge) => {
              const isHighlighted =
                hoveredNodeId !== null && edge.connects.includes(hoveredNodeId);
              const pulseDuration = isHighlighted
                ? edge.durationSec * 0.38
                : edge.durationSec;

              return (
                <g key={edge.id}>
                  <path
                    d={edge.d}
                    fill="none"
                    stroke={
                      isHighlighted
                        ? 'url(#spinal-pulse-grad)'
                        : 'rgba(99, 102, 241, 0.28)'
                    }
                    strokeWidth={isHighlighted ? 0.28 : 0.12}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {!signalsPaused && (
                    <path
                      d={edge.d}
                      fill="none"
                      stroke="url(#spinal-pulse-grad)"
                      strokeWidth={isHighlighted ? 0.42 : 0.24}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="2.2 18"
                      filter="url(#synapse-glow)"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from={edge.reverse ? '-20.2' : '20.2'}
                        to="0"
                        dur={`${pulseDuration}s`}
                        begin={`${edge.delaySec}s`}
                        repeatCount="indefinite"
                      />
                    </path>
                  )}
                </g>
              );
            })}

            {/* Active Multi-Hop Network Travel Route & High-Speed Synaptic Packet */}
            {focusedRouteNode && (
              <g>
                <path
                  d={focusedRouteNode.travelPathD}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={0.38}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#synapse-glow)"
                />
                {!signalsPaused && (
                  <circle
                    r={0.55}
                    className="fill-sky-700 dark:fill-porcelain"
                    filter="url(#synapse-glow)"
                  >
                    <animateMotion
                      path={focusedRouteNode.travelPathD}
                      dur="0.45s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
              </g>
            )}

            {/* Interior & Secondary Relay Synapses Centered on Logo Bulbs */}
            {RELAY_NODES.map((relay) => {
              const isRelayActive =
                focusedRouteNode?.relayHopIds.includes(relay.id) ?? false;
              return (
                <g
                  key={relay.id}
                  transform={`translate(${relay.lx}, ${relay.ly})`}
                >
                  <circle
                    r={isRelayActive ? 0.72 : 0.55}
                    className={cn(
                      'transition-colors duration-150',
                      isRelayActive
                        ? 'fill-primary stroke-sky-300'
                        : 'fill-background stroke-primary/70',
                    )}
                    strokeWidth={0.18}
                  />
                  <circle
                    r={isRelayActive ? 0.34 : 0.24}
                    className={isRelayActive ? 'fill-porcelain' : 'fill-primary'}
                  />
                </g>
              );
            })}
          </svg>

          {/* 14 Primary Circular Neural Nodes — Centered 1:1 on the Logo's Circular Vertices */}
          {PRIMARY_NEURAL_NODES.map((node) => {
            const leftPct = `${(node.lx / 40) * 100}%`;
            const topPct = `${(node.ly / 40) * 100}%`;
            const isHovered = hoveredNodeId === node.id;
            const hoverPlacement = computeHoverCardPlacement(
              node,
              stageLayout.vw,
              stageLayout.stagePx,
            );

            return (
              <div
                key={node.id}
                style={{ left: leftPct, top: topPct }}
                className="absolute z-30 -translate-x-1/2 -translate-y-1/2"
              >
                <HoverCard openDelay={80} closeDelay={80}>
                  <HoverCardTrigger asChild>
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() =>
                        setHoveredNodeId((prev) =>
                          prev === node.id ? null : prev,
                        )
                      }
                      onFocus={() => setHoveredNodeId(node.id)}
                      onBlur={() =>
                        setHoveredNodeId((prev) =>
                          prev === node.id ? null : prev,
                        )
                      }
                      onClick={() => handleSelectLayer(node)}
                      aria-label={`Open ${node.label} layer (${node.badge})`}
                      className="group relative flex size-7 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {/* Outer Synaptic Pulse Ring */}
                      {!signalsPaused && (
                        <span
                          className={cn(
                            'pointer-events-none absolute inset-0 rounded-full bg-primary/35',
                            isHovered ? 'animate-ping' : 'animate-pulse',
                          )}
                        />
                      )}

                      {/* Circular Synapse Core Centered on the Logo Bulb */}
                      <span
                        className={cn(
                          'relative flex size-4.5 items-center justify-center rounded-full border-2 transition-transform duration-150 ease-out group-hover:scale-125 group-active:scale-95',
                          isHovered
                            ? 'border-porcelain bg-primary shadow-[0_0_18px_color-mix(in_srgb,var(--primary)_90%,transparent)]'
                            : 'border-primary bg-background shadow-[0_0_10px_color-mix(in_srgb,var(--primary)_55%,transparent)]',
                        )}
                      >
                        <span
                          className={cn(
                            'size-1.5 rounded-full transition-colors',
                            isHovered ? 'bg-porcelain' : 'bg-primary',
                          )}
                        />
                      </span>

                      {/* Horizontal Monospace Callout Label (Strictly Left/Right so top/bottom never collide) */}
                      <span
                        className={cn(
                          'pointer-events-none absolute hidden sm:flex flex-col whitespace-nowrap transition-opacity duration-150',
                          getLabelPlacementClasses(node.labelPlacement),
                          isHovered
                            ? 'opacity-0'
                            : hoveredNodeId !== null
                              ? 'opacity-45'
                              : 'opacity-100',
                        )}
                      >
                        <span className="font-mono text-[9px] tracking-wider text-primary">
                          {`${node.codeTag} // ${node.badge}`}
                        </span>
                        <span
                          className={cn(
                            'text-xs font-semibold tracking-tight transition-colors',
                            isHovered
                              ? 'text-primary'
                              : 'text-foreground/90 group-hover:text-primary',
                          )}
                        >
                          {node.shortLabel}
                        </span>
                      </span>
                    </button>
                  </HoverCardTrigger>

                  <HoverCardContent
                    side={hoverPlacement.side}
                    align={hoverPlacement.align}
                    sideOffset={hoverPlacement.sideOffset}
                    style={{ width: `${hoverPlacement.cardWidth}px` }}
                    className="border-primary/35 bg-popover/95 p-5 shadow-2xl backdrop-blur-md"
                  >
                    <div className="flex flex-col gap-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-xs text-primary">
                          {getNodeIcon(node.id)}
                          NODE {node.codeTag}
                        </span>
                        <Badge
                          variant="secondary"
                          className="font-mono text-[11px]"
                        >
                          {node.badge}
                        </Badge>
                      </div>

                      <div>
                        <h3 className="text-lg font-semibold text-foreground">
                          {node.label}
                        </h3>
                        <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                          {node.summary}
                        </p>
                      </div>

                      <NodeTeaserVisual
                        node={node}
                        reducedMotion={prefersReducedMotion}
                      />

                      {node.teaserMedia.type !== 'docs' &&
                        node.teaserMedia.type !== 'legal' && (
                          <div className="flex flex-col gap-1.5 pt-0.5 text-xs">
                            {node.teaserBullets.map((item) => (
                              <div
                                key={item}
                                className="flex items-start gap-2"
                              >
                                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                                <span className="text-muted-foreground">
                                  {item}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                      <Separator />

                      <div className="flex items-center justify-between text-xs font-mono text-primary">
                        <span>
                          {node.directHref
                            ? `Click node to open ${node.directHref}`
                            : 'Click node to travel into layer'}
                        </span>
                        <ArrowUpRight className="size-3.5" />
                      </div>
                    </div>
                  </HoverCardContent>
                </HoverCard>
              </div>
            );
          })}
        </div>

        {/* Quick-Access Links for Small Screens (< 640px) */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:hidden">
          {PRIMARY_NEURAL_NODES.map((node) => (
            <Button
              key={node.id}
              type="button"
              size="sm"
              radius="sm"
              variant="outline"
              onClick={() => handleSelectLayer(node)}
              className="h-7 px-2 font-mono text-[10px]"
            >
              {node.shortLabel}
            </Button>
          ))}
        </div>

        {/* Restored Original ShadCN Action Buttons (Crisp radius="sm", Not Rounded Pills) */}
        <div className="mt-7 flex w-full max-w-full flex-wrap items-center justify-center gap-2.5 px-2 sm:gap-3">
          <Button
            type="button"
            size="lg"
            radius="sm"
            onClick={() =>
              router.push(
                isAuthenticated
                  ? '/workspace'
                  : '/signup?callbackURL=/workspace',
              )
            }
            className="w-full max-w-full gap-2 font-semibold shadow-lg shadow-primary/20 active:scale-[0.97] sm:w-auto"
          >
            {isAuthenticated ? 'Enter Workspace' : 'Start 14-Day Pro Trial'}
            <ArrowUpRight className="size-4 shrink-0" />
          </Button>

          <Button
            asChild
            size="lg"
            radius="sm"
            variant="outline"
            className="w-full max-w-full gap-2 active:scale-[0.97] sm:w-auto"
          >
            <Link href="/canvas-playground">
              <Workflow className="size-4 shrink-0 text-primary" />
              Try Live Canvas (No Login)
            </Link>
          </Button>

          <Button
            type="button"
            size="lg"
            radius="sm"
            variant="outline"
            onClick={() => {
              const tourNode = PRIMARY_NEURAL_NODES.find(
                (n) => n.id === 'tour',
              );
              if (tourNode) handleSelectLayer(tourNode);
            }}
            className="w-full max-w-full gap-2 active:scale-[0.97] sm:w-auto"
          >
            <Play className="size-3.5 shrink-0 fill-primary text-primary" />
            Watch Product Tour
          </Button>
        </div>
      </motion.div>

      {/* Full-Screen Destination Layer (Smooth 60fps Network-Travel Expansion from Target Node) */}
      <AnimatePresence>
        {activeLayerNode !== null && (
          <motion.div
            key={`layer-stage-${activeLayerNode.id}`}
            role="region"
            aria-label={`${activeLayerNode.label} Full-Screen Layer`}
            style={{ transformOrigin: `${focusOriginX} ${focusOriginY}` }}
            initial={{
              opacity: 0,
              scale: 0.9,
            }}
            animate={{
              opacity: 1,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              scale: 0.92,
            }}
            transition={{
              duration: signalsPaused ? 0.15 : 0.36,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="absolute inset-0 z-30 flex size-full flex-col overflow-hidden bg-transparent select-text will-change-transform"
          >
            {/* Floating Top Layer Navigation Bar (Crisp radius="sm" Buttons, Zero Pill Styling) */}
            <div className="pointer-events-none absolute top-3 left-4 right-4 z-40 flex flex-wrap items-center justify-between gap-2 sm:left-6 sm:right-6">
              <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-primary/30 bg-background/90 px-2 py-1 shadow-lg backdrop-blur-md">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  radius="sm"
                  onClick={() => {
                    setActiveLayerId(null);
                    setTravelingNodeId(null);
                  }}
                  className="h-7 gap-1.5 px-2.5 font-mono text-xs active:scale-[0.97]"
                >
                  <ArrowLeft className="size-3.5 text-primary" />
                  <span>Back to Neural Core</span>
                  <Badge
                    variant="secondary"
                    className="ml-1 rounded-sm px-1.5 py-0 text-[10px] font-mono"
                  >
                    ESC
                  </Badge>
                </Button>
                <Separator orientation="vertical" className="h-4" />
                <span className="pr-2 font-mono text-xs font-semibold text-primary">
                  {`${activeLayerNode.codeTag} // ${activeLayerNode.shortLabel}`}
                </span>
              </div>

              {/* Compact Node Hop Switcher Bar (Crisp rounded-md Buttons) */}
              <div className="pointer-events-auto hidden max-w-[70vw] flex-wrap items-center justify-end gap-0.5 rounded-md border border-border/60 bg-background/90 p-1 shadow-md backdrop-blur-md xl:flex">
                {PRIMARY_NEURAL_NODES.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => handleSelectLayer(node)}
                    className={cn(
                      'rounded-sm px-2 py-1 font-mono text-[10px] whitespace-nowrap transition-colors active:scale-[0.97]',
                      activeLayerNode.id === node.id
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {node.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Full-Height Scrollable Layer Content (scrollbar-stable prevents horizontal layout shift) */}
            <div className="scrollbar-stable flex-1 min-h-0 overflow-y-auto px-4 pt-16 pb-14 sm:px-8">
              <FullScreenLayerStage
                node={activeLayerNode}
                isAuthenticated={isAuthenticated}
                tourMode={tourMode}
                setTourMode={setTourMode}
                showMcpVideo={showMcpVideo}
                setShowMcpVideo={setShowMcpVideo}
                reducedMotion={prefersReducedMotion}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NeuralLogoHero;
