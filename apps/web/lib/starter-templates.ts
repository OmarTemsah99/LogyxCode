import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  createShapeElement,
  getElementSidePoint,
  type AnchorSide,
  type CanvasElement,
} from '@logyx/canvas-core';
import { canvasElementToBoardElementOpInput } from '@/components/ThoughtsBoard/v2/graphqlPersistenceAdapter';
import type { BoardElementOpInput } from '@/src/gql/graphql';

export type StarterTemplateId =
  | 'engineering-architecture'
  | 'product-launch'
  | 'second-brain';

export type StarterKanbanColumnKey =
  | 'todo'
  | 'in_progress'
  | 'in_review'
  | 'completed';

export type StarterTicketPriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface StarterTemplateMeta {
  readonly id: StarterTemplateId;
  readonly title: string;
  readonly tagline: string;
  readonly badge?: string;
  readonly accentColor: string;
  readonly defaultProjectName: string;
  readonly highlights: readonly string[];
}

export interface StarterFolderSpec {
  readonly key: string;
  readonly name: string;
  readonly parentKey?: string;
}

export type StarterInlineToken =
  | string
  | { readonly bold: string }
  | { readonly code: string }
  | { readonly mention: string };

export type StarterBlockSpec =
  | {
      readonly kind: 'heading';
      readonly level: 1 | 2 | 3;
      readonly content: readonly StarterInlineToken[];
    }
  | {
      readonly kind: 'paragraph';
      readonly content: readonly StarterInlineToken[];
    }
  | {
      readonly kind: 'bullet';
      readonly content: readonly StarterInlineToken[];
    }
  | {
      readonly kind: 'check';
      readonly checked?: boolean;
      readonly content: readonly StarterInlineToken[];
    }
  | {
      readonly kind: 'code';
      readonly language: string;
      readonly code: string;
    };

export interface StarterDocumentSpec {
  readonly key: string;
  readonly name: string;
  readonly folderKey: string | null;
  readonly blocks: readonly StarterBlockSpec[];
}

export interface StarterTicketSpec {
  readonly title: string;
  readonly description: string;
  readonly priority: StarterTicketPriority;
  readonly column: StarterKanbanColumnKey;
  readonly dueInDays?: number;
  readonly linkedDocKeys: readonly string[];
}

export interface StarterTemplateDefinition {
  readonly meta: StarterTemplateMeta;
  readonly initialDocumentKey: string;
  readonly folders: readonly StarterFolderSpec[];
  readonly documents: readonly StarterDocumentSpec[];
  readonly tickets: readonly StarterTicketSpec[];
}

export interface StarterDocumentRef {
  readonly id: string;
  readonly name: string;
}

export interface BlockNoteInlineText {
  readonly type: 'text';
  readonly text: string;
  readonly styles: Readonly<Record<string, boolean>>;
}

export interface BlockNoteDocumentMention {
  readonly type: 'documentMention';
  readonly props: {
    readonly documentId: string;
    readonly documentName: string;
  };
}

export type BlockNoteInlineNode = BlockNoteInlineText | BlockNoteDocumentMention;

export interface BlockNoteBlock {
  readonly id: string;
  readonly type:
    | 'heading'
    | 'paragraph'
    | 'bulletListItem'
    | 'checkListItem'
    | 'codeBlock';
  readonly props: Readonly<Record<string, string | number | boolean>>;
  readonly content: readonly BlockNoteInlineNode[];
  readonly children: readonly BlockNoteBlock[];
}

const INDEX_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function indexAt(step: number): string {
  const ch = INDEX_CHARS[step];
  if (ch !== undefined) {
    return `a${ch}`;
  }
  return `z${step.toString(36).padStart(2, '0')}`;
}

function resolveInlineToken(
  token: StarterInlineToken,
  currentDocId: string | undefined,
  docMap: ReadonlyMap<string, StarterDocumentRef>,
  linkedIds: Set<string>,
): BlockNoteInlineNode {
  if (typeof token === 'string') {
    return { type: 'text', text: token, styles: {} };
  }
  if ('bold' in token) {
    return { type: 'text', text: token.bold, styles: { bold: true } };
  }
  if ('code' in token) {
    return { type: 'text', text: token.code, styles: { code: true } };
  }
  const target = docMap.get(token.mention);
  if (!target) {
    return { type: 'text', text: token.mention, styles: { bold: true } };
  }
  if (target.id !== currentDocId) {
    linkedIds.add(target.id);
  }
  return {
    type: 'documentMention',
    props: {
      documentId: target.id,
      documentName: target.name,
    },
  };
}

function buildBlockNoteBlock(
  id: string,
  spec: StarterBlockSpec,
  currentDocId: string | undefined,
  docMap: ReadonlyMap<string, StarterDocumentRef>,
  linkedIds: Set<string>,
): BlockNoteBlock {
  if (spec.kind === 'code') {
    return {
      id,
      type: 'codeBlock',
      props: { language: spec.language },
      content: [{ type: 'text', text: spec.code, styles: {} }],
      children: [],
    };
  }
  const content = spec.content.map((token) =>
    resolveInlineToken(token, currentDocId, docMap, linkedIds),
  );
  if (spec.kind === 'heading') {
    return {
      id,
      type: 'heading',
      props: { level: spec.level },
      content,
      children: [],
    };
  }
  if (spec.kind === 'check') {
    return {
      id,
      type: 'checkListItem',
      props: { checked: Boolean(spec.checked) },
      content,
      children: [],
    };
  }
  return {
    id,
    type: spec.kind === 'bullet' ? 'bulletListItem' : 'paragraph',
    props: {},
    content,
    children: [],
  };
}

export function resolveDocumentBlocks(
  docKey: string,
  blocks: readonly StarterBlockSpec[],
  docMap: ReadonlyMap<string, StarterDocumentRef>,
): { readonly content: BlockNoteBlock[]; readonly linkedDocIds: string[] } {
  const linkedIds = new Set<string>();
  const currentDocId = docMap.get(docKey)?.id;
  const content = blocks.map((spec, idx) =>
    buildBlockNoteBlock(
      `${docKey}-blk-${idx + 1}`,
      spec,
      currentDocId,
      docMap,
      linkedIds,
    ),
  );
  return {
    content,
    linkedDocIds: Array.from(linkedIds),
  };
}

const COLUMN_MATCHERS: Readonly<
  Record<
    StarterKanbanColumnKey,
    {
      readonly prefix: string;
      readonly names: readonly string[];
      readonly fallbackIndex: number;
    }
  >
> = {
  todo: { prefix: 'col_todo_', names: ['todo', 'to do', 'backlog'], fallbackIndex: 0 },
  in_progress: {
    prefix: 'col_inp_',
    names: ['in progress', 'doing', 'active'],
    fallbackIndex: 1,
  },
  in_review: {
    prefix: 'col_rev_',
    names: ['in review', 'review', 'qa'],
    fallbackIndex: 2,
  },
  completed: {
    prefix: 'col_cmp_',
    names: ['completed', 'done', 'finished'],
    fallbackIndex: 3,
  },
};

export function resolveKanbanColumnId(
  columnKey: StarterKanbanColumnKey,
  columns: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly position: number;
  }>,
): string | undefined {
  if (columns.length === 0) {
    return undefined;
  }
  const matcher = COLUMN_MATCHERS[columnKey];
  const byPrefix = columns.find((col) => col.id.startsWith(matcher.prefix));
  if (byPrefix) {
    return byPrefix.id;
  }
  const byName = columns.find((col) =>
    matcher.names.includes(col.name.trim().toLowerCase()),
  );
  if (byName) {
    return byName.id;
  }
  const sorted = [...columns].sort((a, b) => a.position - b.position);
  const clampedIndex = Math.min(matcher.fallbackIndex, sorted.length - 1);
  return sorted[clampedIndex]?.id;
}

interface BoundArrowOptions {
  readonly fromSide: AnchorSide;
  readonly toSide: AnchorSide;
  readonly stroke: string;
  readonly label?: string;
}

function createBoundArrow(
  id: string,
  index: string,
  fromEl: CanvasElement,
  toEl: CanvasElement,
  opts: BoundArrowOptions,
): CanvasElement {
  const start = getElementSidePoint(fromEl, opts.fromSide, 6);
  const end = getElementSidePoint(toEl, opts.toSide, 6);
  return createArrowElement({
    id,
    x: start.x,
    y: start.y,
    width: Math.max(20, Math.abs(end.x - start.x)),
    height: Math.max(20, Math.abs(end.y - start.y)),
    index,
    points: [
      { x: 0, y: 0 },
      { x: end.x - start.x, y: end.y - start.y },
    ],
    routing: 'curved',
    startBinding: {
      elementId: fromEl.id,
      focus: 0,
      gap: 6,
      side: opts.fromSide,
    },
    endBinding: {
      elementId: toEl.id,
      focus: 0,
      gap: 6,
      side: opts.toSide,
    },
    startArrowhead: 'none',
    endArrowhead: 'arrow',
    style: {
      stroke: opts.stroke,
      strokeWidth: 2.2,
    },
    label: opts.label,
  });
}

function buildEngineeringBoard(prefix: string): CanvasElement[] {
  const edgeLayer = createContainerElement({
    id: `${prefix}-c-edge`,
    x: 80,
    y: 80,
    width: 660,
    height: 320,
    index: indexAt(0),
    label: 'Edge & Realtime Layer',
    style: { stroke: '#6155f5', fill: 'rgba(97, 85, 245, 0.08)' },
  });
  const storageLayer = createContainerElement({
    id: `${prefix}-c-storage`,
    x: 840,
    y: 80,
    width: 660,
    height: 320,
    index: indexAt(1),
    label: 'Storage & Local-First Sync',
    style: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.08)' },
  });
  const apiGateway = createCardElement({
    id: `${prefix}-gateway`,
    parentId: edgeLayer.id,
    x: 112,
    y: 162,
    width: 268,
    height: 196,
    index: indexAt(2),
    title: 'API Gateway & Auth',
    text: 'GraphQL + Better Auth sessions\n10,000 req/min Redis buckets\nGraceful fail-open circuit breaker',
    style: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.12)' },
  });
  const collabRooms = createCardElement({
    id: `${prefix}-collab`,
    parentId: edgeLayer.id,
    x: 438,
    y: 162,
    width: 268,
    height: 196,
    index: indexAt(3),
    title: 'Realtime Collab Rooms',
    text: 'Direct-DOM 60fps drag updates\nAdaptive 28–65ms jitter buffer\nServer clientId echo suppression',
    style: { stroke: '#6155f5', fill: 'rgba(97, 85, 245, 0.12)' },
  });
  const cloudDb = createCardElement({
    id: `${prefix}-postgres`,
    parentId: storageLayer.id,
    x: 872,
    y: 162,
    width: 268,
    height: 196,
    index: indexAt(4),
    title: 'Encrypted Postgres + Blobs',
    text: 'AES-256-GCM per-tenant DEKs\nSigned Supabase / local blobs\nUnified Trash & retention cron',
    style: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.12)' },
  });
  const desktopSqlite = createCardElement({
    id: `${prefix}-sqlite`,
    parentId: storageLayer.id,
    x: 1198,
    y: 162,
    width: 268,
    height: 196,
    index: indexAt(5),
    title: 'Desktop SQLite + Vault',
    text: 'Offline-first WAL SQLite engine\nObsidian-compatible .md mirror\nLocal MCP server on port 47321',
    style: { stroke: '#3b82f6', fill: 'rgba(59, 130, 246, 0.12)' },
  });
  const redisCache = createShapeElement('diamond', {
    id: `${prefix}-redis`,
    x: 220,
    y: 480,
    width: 220,
    height: 120,
    index: indexAt(6),
    label: 'Redis Cache\n< 15ms p99?',
    style: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.12)' },
  });
  const sentryBox = createShapeElement('rect', {
    id: `${prefix}-sentry`,
    x: 640,
    y: 490,
    width: 300,
    height: 100,
    index: indexAt(7),
    label: 'Sentry Telemetry\nTraces · Errors · Replay',
    style: { stroke: '#ef4444', fill: 'rgba(239, 68, 68, 0.12)', roundness: 12 },
  });

  return [
    edgeLayer,
    storageLayer,
    apiGateway,
    collabRooms,
    cloudDb,
    desktopSqlite,
    redisCache,
    sentryBox,
    createBoundArrow(`${prefix}-a1`, indexAt(8), apiGateway, collabRooms, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#6155f5',
      label: 'WS upgrade',
    }),
    createBoundArrow(`${prefix}-a2`, indexAt(9), collabRooms, cloudDb, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#10b981',
      label: 'Flush ops',
    }),
    createBoundArrow(`${prefix}-a3`, indexAt(10), cloudDb, desktopSqlite, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#3b82f6',
      label: 'Delta sync',
    }),
    createBoundArrow(`${prefix}-a4`, indexAt(11), apiGateway, redisCache, {
      fromSide: 'bottom',
      toSide: 'top',
      stroke: '#f59e0b',
      label: 'Rate limit',
    }),
    createBoundArrow(`${prefix}-a5`, indexAt(12), collabRooms, sentryBox, {
      fromSide: 'bottom',
      toSide: 'top',
      stroke: '#ef4444',
      label: 'Spans & logs',
    }),
  ];
}

function buildProductLaunchBoard(prefix: string): CanvasElement[] {
  const prep = createContainerElement({
    id: `${prefix}-c-prep`,
    x: 100,
    y: 100,
    width: 680,
    height: 300,
    index: indexAt(0),
    label: 'Pre-Launch Prep',
    style: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.08)' },
  });
  const channels = createContainerElement({
    id: `${prefix}-c-channels`,
    x: 860,
    y: 100,
    width: 360,
    height: 300,
    index: indexAt(1),
    label: 'Launch Day Channels',
    style: { stroke: '#6155f5', fill: 'rgba(97, 85, 245, 0.08)' },
  });
  const heroCard = createCardElement({
    id: `${prefix}-hero`,
    parentId: prep.id,
    x: 132,
    y: 174,
    width: 280,
    height: 184,
    index: indexAt(2),
    title: 'Hero & Demo Video',
    text: 'Capture 60s product tour\nShow live canvas + graph jump\nUpdate OG preview & landing hero',
    style: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.12)' },
  });
  const docsCard = createCardElement({
    id: `${prefix}-docs`,
    parentId: prep.id,
    x: 462,
    y: 174,
    width: 280,
    height: 184,
    index: indexAt(3),
    title: 'Docs & Changelog',
    text: 'Publish v1.0 changelog notes\nVerify Download page detection\nTest Open Beta feedback flow',
    style: { stroke: '#3b82f6', fill: 'rgba(59, 130, 246, 0.12)' },
  });
  const launchCard = createCardElement({
    id: `${prefix}-channels`,
    parentId: channels.id,
    x: 900,
    y: 174,
    width: 280,
    height: 184,
    index: indexAt(4),
    title: 'Product Hunt & Show HN',
    text: 'Founder story + architecture notes\nRespond to early comments live\nTriage beta bugs via Sentry',
    style: { stroke: '#6155f5', fill: 'rgba(97, 85, 245, 0.12)' },
  });

  return [
    prep,
    channels,
    heroCard,
    docsCard,
    launchCard,
    createBoundArrow(`${prefix}-a1`, indexAt(5), heroCard, docsCard, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#10b981',
      label: 'Embed assets',
    }),
    createBoundArrow(`${prefix}-a2`, indexAt(6), docsCard, launchCard, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#6155f5',
      label: 'Go live',
    }),
  ];
}

function buildSecondBrainBoard(prefix: string): CanvasElement[] {
  const explore = createContainerElement({
    id: `${prefix}-c-explore`,
    x: 120,
    y: 100,
    width: 1040,
    height: 310,
    index: indexAt(0),
    label: 'Active Exploration',
    style: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.08)' },
  });
  const question = createCardElement({
    id: `${prefix}-question`,
    parentId: explore.id,
    x: 158,
    y: 176,
    width: 280,
    height: 186,
    index: indexAt(1),
    title: 'Core Question',
    text: 'How do evergreen notes compound\ninto concrete shipped projects\nwithout inbox overload?',
    style: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.12)' },
  });
  const insights = createCardElement({
    id: `${prefix}-insights`,
    parentId: explore.id,
    x: 498,
    y: 176,
    width: 280,
    height: 186,
    index: indexAt(2),
    title: 'Key Insights',
    text: 'Link ideas in context as you write\nKeep one weekly focus index\nArchive stale threads ruthlessly',
    style: { stroke: '#3b82f6', fill: 'rgba(59, 130, 246, 0.12)' },
  });
  const experiments = createCardElement({
    id: `${prefix}-experiments`,
    parentId: explore.id,
    x: 838,
    y: 176,
    width: 280,
    height: 186,
    index: indexAt(3),
    title: 'Next Experiments',
    text: 'Draft weekly synthesis every Friday\nTurn top highlight into a task\nReview Knowledge Graph orphans',
    style: { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.12)' },
  });

  return [
    explore,
    question,
    insights,
    experiments,
    createBoundArrow(`${prefix}-a1`, indexAt(4), question, insights, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#f59e0b',
      label: 'Distill',
    }),
    createBoundArrow(`${prefix}-a2`, indexAt(5), insights, experiments, {
      fromSide: 'right',
      toSide: 'left',
      stroke: '#10b981',
      label: 'Ship weekly',
    }),
  ];
}

export function buildStarterBoardElements(
  id: StarterTemplateId,
  idPrefix?: string,
): CanvasElement[] {
  const prefix = idPrefix ?? `seed-${id}-${Date.now().toString(36)}`;
  if (id === 'product-launch') {
    return buildProductLaunchBoard(prefix);
  }
  if (id === 'second-brain') {
    return buildSecondBrainBoard(prefix);
  }
  return buildEngineeringBoard(prefix);
}

export function buildStarterBoardOps(
  id: StarterTemplateId,
  idPrefix?: string,
): BoardElementOpInput[] {
  return buildStarterBoardElements(id, idPrefix).map(
    canvasElementToBoardElementOpInput,
  );
}

const ENGINEERING_TEMPLATE: StarterTemplateDefinition = {
  meta: {
    id: 'engineering-architecture',
    title: 'Engineering Architecture',
    tagline:
      'Cross-linked RFCs, system topology canvas, runbooks, and sprint tickets across every column.',
    badge: 'Recommended',
    accentColor: '#6155f5',
    defaultProjectName: 'Logyx Engine',
    highlights: [
      '3 folders · 6 linked RFC & architecture docs',
      'Full Thoughts Board diagram with bound arrows',
      '5 Kanban tickets across all 4 columns',
    ],
  },
  initialDocumentKey: 'readme',
  folders: [
    { key: 'architecture', name: 'Architecture' },
    { key: 'rfcs', name: 'Specs & RFCs' },
    { key: 'runbooks', name: 'Runbooks' },
  ],
  documents: [
    {
      key: 'readme',
      name: 'README — System Overview',
      folderKey: null,
      blocks: [
        { kind: 'heading', level: 1, content: ['Logyx Engine — System Overview'] },
        {
          kind: 'paragraph',
          content: [
            'Welcome to your interactive starter workspace. Every document, diagram, and ticket below is connected so you can jump seamlessly across ',
            { bold: 'Editor → Knowledge Graph → Thoughts Board → Kanban' },
            '.',
          ],
        },
        { kind: 'heading', level: 2, content: ['Explore the Connected Specs'] },
        {
          kind: 'bullet',
          content: [{ bold: 'Topology & security: ' }, { mention: 'arch-rfc' }],
        },
        {
          kind: 'bullet',
          content: [{ bold: 'Edge throttling & auth: ' }, { mention: 'api-gateway' }],
        },
        {
          kind: 'bullet',
          content: [{ bold: '60fps multiplayer presence: ' }, { mention: 'collab-engine' }],
        },
        {
          kind: 'bullet',
          content: [{ bold: 'Offline SQLite & vault sync: ' }, { mention: 'sync-protocol' }],
        },
        {
          kind: 'bullet',
          content: [{ bold: 'On-call triage guide: ' }, { mention: 'incident-runbook' }],
        },
        { kind: 'heading', level: 2, content: ['Quick-Start Checklist'] },
        {
          kind: 'check',
          checked: true,
          content: ['Seeded linked RFCs, folders, canvas diagram, and Kanban sprint'],
        },
        {
          kind: 'check',
          checked: false,
          content: ['Open Knowledge Graph view to inspect bidirectional links'],
        },
        {
          kind: 'check',
          checked: false,
          content: ['Open Thoughts Board to drag cards and watch curved arrows follow'],
        },
        {
          kind: 'code',
          language: 'typescript',
          code: `export interface WorkspaceTopology {\n  gateway: 'edge-token-bucket';\n  realtime: 'graphql-ws-rooms';\n  encryption: 'aes-256-gcm-per-tenant';\n  localEngine: 'sqlite-wal + obsidian-vault';\n}`,
        },
      ],
    },
    {
      key: 'arch-rfc',
      name: 'System Architecture RFC',
      folderKey: 'rfcs',
      blocks: [
        { kind: 'heading', level: 1, content: ['System Architecture RFC'] },
        {
          kind: 'paragraph',
          content: [
            'All Web, Desktop, and MCP agent traffic enters through the edge tier before splitting between transactional GraphQL APIs and stateful WebSocket collaboration rooms.',
          ],
        },
        { kind: 'heading', level: 2, content: ['Core Boundaries'] },
        {
          kind: 'bullet',
          content: [
            'Request admission and rate limiting are specified in ',
            { mention: 'api-gateway' },
            '.',
          ],
        },
        {
          kind: 'bullet',
          content: [
            'Low-latency cursor and element broadcasts live in ',
            { mention: 'collab-engine' },
            '.',
          ],
        },
        {
          kind: 'bullet',
          content: [
            'Offline-first mutations replicate cleanly via ',
            { mention: 'sync-protocol' },
            '.',
          ],
        },
        { kind: 'heading', level: 2, content: ['Encryption Model'] },
        {
          kind: 'paragraph',
          content: [
            'Each workspace receives a wrapped Data Encryption Key (DEK) using ',
            { code: 'AES-256-GCM' },
            '. Plaintext never rests in Postgres or object storage blobs.',
          ],
        },
      ],
    },
    {
      key: 'api-gateway',
      name: 'API Gateway & Rate Limiter',
      folderKey: 'rfcs',
      blocks: [
        { kind: 'heading', level: 1, content: ['API Gateway & Rate Limiter Spec'] },
        {
          kind: 'paragraph',
          content: [
            'Enforces per-tenant token buckets (',
            { bold: '10,000 req/min burst cap' },
            ') while keeping latency predictable under bursty collaboration traffic.',
          ],
        },
        {
          kind: 'code',
          language: 'typescript',
          code: `export async function enforceTenantLimit(tenantId: string): Promise<boolean> {\n  const result = await redisBucket.consume(tenantId, { cap: 10_000, timeoutMs: 15 });\n  if (result.timedOut) return true; // Fail-open circuit breaker\n  return result.allowed;\n}`,
        },
        { kind: 'heading', level: 2, content: ['Design Decisions'] },
        {
          kind: 'check',
          checked: true,
          content: ['Validate Better Auth sessions before WebSocket upgrade'],
        },
        {
          kind: 'check',
          checked: false,
          content: ['Fail-open to in-memory limiter if Redis p99 exceeds 15ms'],
        },
        {
          kind: 'paragraph',
          content: [
            'Part of ',
            { mention: 'arch-rfc' },
            '. Follow ',
            { mention: 'incident-runbook' },
            ' when circuit-breaker alerts fire.',
          ],
        },
      ],
    },
    {
      key: 'collab-engine',
      name: 'Realtime Collaboration Engine',
      folderKey: 'architecture',
      blocks: [
        { kind: 'heading', level: 1, content: ['Realtime Collaboration Engine'] },
        {
          kind: 'paragraph',
          content: [
            'Drives instant cursors, live chat bubbles, and zero-jank element dragging across browsers and Tauri Desktop windows.',
          ],
        },
        { kind: 'heading', level: 2, content: ['Key Optimizations'] },
        {
          kind: 'bullet',
          content: ['Direct-DOM ', { code: 'translate3d' }, ' drag updates with zero React re-renders'],
        },
        {
          kind: 'bullet',
          content: ['Single-stage adaptive jitter buffer (', { code: '28–65ms' }, ') for smooth remote motion'],
        },
        {
          kind: 'bullet',
          content: ['Server-side ', { code: 'clientId' }, ' echo suppression to prevent snap-backs'],
        },
        {
          kind: 'paragraph',
          content: [
            'Relies on ',
            { mention: 'arch-rfc' },
            ' for room scaling and commits final state through ',
            { mention: 'sync-protocol' },
            '.',
          ],
        },
      ],
    },
    {
      key: 'sync-protocol',
      name: 'Local-First Sync Protocol',
      folderKey: 'architecture',
      blocks: [
        { kind: 'heading', level: 1, content: ['Local-First Sync Protocol'] },
        {
          kind: 'paragraph',
          content: [
            'Every local write commits synchronously to SQLite (WAL mode) and appends a typed mutation record to the outbox for delta replication.',
          ],
        },
        { kind: 'heading', level: 2, content: ['Conflict Resolution'] },
        {
          kind: 'bullet',
          content: ['Field-level last-write-wins clocks for element geometry, text, and style'],
        },
        {
          kind: 'bullet',
          content: ['Two-way Obsidian-compatible Markdown vault mirroring in ', { code: 'vault.rs' }],
        },
        {
          kind: 'paragraph',
          content: [
            'Coordinates with ',
            { mention: 'collab-engine' },
            ' when live subscriptions are active. Overview: ',
            { mention: 'readme' },
            '.',
          ],
        },
      ],
    },
    {
      key: 'incident-runbook',
      name: 'Production Incident Runbook',
      folderKey: 'runbooks',
      blocks: [
        { kind: 'heading', level: 1, content: ['Production Incident Runbook'] },
        {
          kind: 'paragraph',
          content: [
            'Step-by-step response checklist when latency spikes or Sentry error rates cross alert thresholds.',
          ],
        },
        { kind: 'heading', level: 2, content: ['First 5 Minutes'] },
        {
          kind: 'check',
          checked: false,
          content: ['Check /health endpoint and database connection pool saturation'],
        },
        {
          kind: 'check',
          checked: false,
          content: ['Inspect top Sentry trace spans and grouped exceptions'],
        },
        {
          kind: 'check',
          checked: false,
          content: ['Confirm Redis circuit breaker fail-open status per ', { mention: 'api-gateway' }],
        },
        {
          kind: 'paragraph',
          content: ['Return to ', { mention: 'readme' }, ' for service ownership links.'],
        },
      ],
    },
  ],
  tickets: [
    {
      title: 'Wire Redis token-bucket rate limiter middleware',
      description:
        'Implement per-tenant token buckets and 15ms p99 fail-open fallback.\n\n- [ ] Add Redis Lua script\n- [ ] Emit limiter metrics to Sentry spans',
      priority: 'HIGH',
      column: 'todo',
      dueInDays: 4,
      linkedDocKeys: ['api-gateway'],
    },
    {
      title: 'Add Sentry release commit tracking in CI',
      description:
        'Create releases and associate commits on tagged pushes so incident triage shows suspected commits immediately.',
      priority: 'MEDIUM',
      column: 'todo',
      dueInDays: 7,
      linkedDocKeys: ['incident-runbook'],
    },
    {
      title: 'Tune adaptive jitter buffer for cross-region drags',
      description:
        'Validate smooth remote board element drags between US-West and EU clients using Flight Recorder traces.',
      priority: 'URGENT',
      column: 'in_progress',
      dueInDays: 2,
      linkedDocKeys: ['collab-engine'],
    },
    {
      title: 'Verify offline vault merge on Desktop reconnect',
      description:
        'Edit mirrored Markdown files offline, reconnect sync, and confirm clean LWW convergence without duplicate entries.',
      priority: 'HIGH',
      column: 'in_review',
      dueInDays: 1,
      linkedDocKeys: ['sync-protocol'],
    },
    {
      title: "Ship unified versioned changelog & What's New toast",
      description:
        'Synced all 7 workspace manifests, added static /changelog page, and surfaced release notes inside Settings.',
      priority: 'MEDIUM',
      column: 'completed',
      linkedDocKeys: ['readme'],
    },
  ],
};

const PRODUCT_LAUNCH_TEMPLATE: StarterTemplateDefinition = {
  meta: {
    id: 'product-launch',
    title: 'Product Launch Hub',
    tagline:
      'Coordinated launch plan, messaging guide, demo script, beta feedback log, and sprint board.',
    accentColor: '#10b981',
    defaultProjectName: 'v1.0 Launch',
    highlights: [
      '2 folders · 4 cross-linked launch docs',
      'GTM prep & channels Thoughts Board',
      '4 Kanban tickets across all 4 columns',
    ],
  },
  initialDocumentKey: 'launch-plan',
  folders: [
    { key: 'strategy', name: 'Strategy' },
    { key: 'assets', name: 'Launch Assets' },
  ],
  documents: [
    {
      key: 'launch-plan',
      name: 'Launch Master Plan',
      folderKey: null,
      blocks: [
        { kind: 'heading', level: 1, content: ['Launch Master Plan'] },
        {
          kind: 'paragraph',
          content: [
            'Central hub coordinating messaging, launch assets, and open beta readiness across every channel.',
          ],
        },
        { kind: 'heading', level: 2, content: ['Launch Briefs'] },
        { kind: 'bullet', content: [{ mention: 'messaging' }] },
        { kind: 'bullet', content: [{ mention: 'demo-script' }] },
        { kind: 'bullet', content: [{ mention: 'beta-feedback' }] },
        { kind: 'heading', level: 2, content: ['Launch Gate'] },
        { kind: 'check', checked: true, content: ['Changelog & download page live'] },
        { kind: 'check', checked: false, content: ['Record 60-second demo video'] },
        { kind: 'check', checked: false, content: ['Refresh landing hero & OG image'] },
      ],
    },
    {
      key: 'messaging',
      name: 'Messaging & Positioning',
      folderKey: 'strategy',
      blocks: [
        { kind: 'heading', level: 1, content: ['Messaging & Positioning'] },
        {
          kind: 'paragraph',
          content: [
            { bold: 'Core promise: ' },
            'Local-first engineering workspace connecting rich docs, knowledge graphs, infinite canvases, and Kanban.',
          ],
        },
        {
          kind: 'paragraph',
          content: ['Feeds directly into ', { mention: 'demo-script' }, ' and ', { mention: 'launch-plan' }, '.'],
        },
      ],
    },
    {
      key: 'beta-feedback',
      name: 'Beta User Feedback Log',
      folderKey: 'strategy',
      blocks: [
        { kind: 'heading', level: 1, content: ['Beta User Feedback Log'] },
        { kind: 'bullet', content: ['Love instant switch between Editor, Graph, and Kanban'] },
        { kind: 'bullet', content: ['Requested starter templates with realistic cross-linked content'] },
        { kind: 'paragraph', content: ['Review against ', { mention: 'launch-plan' }, ' before launch day.'] },
      ],
    },
    {
      key: 'demo-script',
      name: 'Demo Video & Hero Script',
      folderKey: 'assets',
      blocks: [
        { kind: 'heading', level: 1, content: ['Demo Video & Hero Script'] },
        { kind: 'check', checked: false, content: ['0:00–0:10 — Open seeded Engineering Architecture README'] },
        { kind: 'check', checked: false, content: ['0:10–0:25 — Click inline mention pill and jump to Knowledge Graph'] },
        { kind: 'check', checked: false, content: ['0:25–0:45 — Pan Thoughts Board diagram and drag a bound card'] },
        { kind: 'check', checked: false, content: ['0:45–0:60 — Move a linked Kanban ticket to Completed'] },
        { kind: 'paragraph', content: ['Aligned with ', { mention: 'messaging' }, '.'] },
      ],
    },
  ],
  tickets: [
    {
      title: 'Publish Show HN & Product Hunt launch post',
      description: 'Share architecture story, open-source repo link, and interactive demo clip.',
      priority: 'HIGH',
      column: 'todo',
      dueInDays: 5,
      linkedDocKeys: ['launch-plan'],
    },
    {
      title: 'Record 60s demo video and export hero frame',
      description: 'Use the Engineering Architecture starter template for crisp visuals across all views.',
      priority: 'URGENT',
      column: 'in_progress',
      dueInDays: 2,
      linkedDocKeys: ['demo-script'],
    },
    {
      title: 'Audit headline copy against beta tester quotes',
      description: 'Verify homepage promise matches top recurring beta feedback themes.',
      priority: 'MEDIUM',
      column: 'in_review',
      dueInDays: 1,
      linkedDocKeys: ['messaging', 'beta-feedback'],
    },
    {
      title: 'Enable public /changelog and Download OS detection',
      description: 'Confirmed macOS (Apple Silicon/Intel), Windows, and Linux auto-detection.',
      priority: 'MEDIUM',
      column: 'completed',
      linkedDocKeys: ['launch-plan'],
    },
  ],
};

const SECOND_BRAIN_TEMPLATE: StarterTemplateDefinition = {
  meta: {
    id: 'second-brain',
    title: 'Personal Second Brain',
    tagline:
      'Clean knowledge index, reading highlights, weekly focus log, idea vault, and exploration map.',
    accentColor: '#f59e0b',
    defaultProjectName: 'Second Brain',
    highlights: [
      '2 folders · 4 interconnected note pages',
      'Idea synthesis Thoughts Board map',
      '4 personal tasks across all 4 columns',
    ],
  },
  initialDocumentKey: 'home-index',
  folders: [
    { key: 'notes', name: 'Notes' },
    { key: 'projects', name: 'Projects' },
  ],
  documents: [
    {
      key: 'home-index',
      name: 'Home — Knowledge Index',
      folderKey: null,
      blocks: [
        { kind: 'heading', level: 1, content: ['Home — Knowledge Index'] },
        {
          kind: 'paragraph',
          content: [
            'Your starting map of content. Link notes together organically as your ideas grow.',
          ],
        },
        { kind: 'bullet', content: [{ bold: 'This week: ' }, { mention: 'weekly-log' }] },
        { kind: 'bullet', content: [{ bold: 'Highlights: ' }, { mention: 'reading-notes' }] },
        { kind: 'bullet', content: [{ bold: 'Experiments: ' }, { mention: 'idea-vault' }] },
      ],
    },
    {
      key: 'weekly-log',
      name: 'Weekly Focus & Daily Log',
      folderKey: 'notes',
      blocks: [
        { kind: 'heading', level: 1, content: ['Weekly Focus & Daily Log'] },
        { kind: 'check', checked: true, content: ['Pick top 3 outcomes for the week'] },
        { kind: 'check', checked: false, content: ['Link at least 2 insights from ', { mention: 'reading-notes' }] },
        { kind: 'check', checked: false, content: ['Promote one spark from ', { mention: 'idea-vault' }] },
      ],
    },
    {
      key: 'reading-notes',
      name: 'Book & Paper Highlights',
      folderKey: 'notes',
      blocks: [
        { kind: 'heading', level: 1, content: ['Book & Paper Highlights'] },
        {
          kind: 'paragraph',
          content: [
            'Capture atomic takeaways in your own words and link them back to ',
            { mention: 'home-index' },
            '.',
          ],
        },
      ],
    },
    {
      key: 'idea-vault',
      name: 'Side Project Ideas',
      folderKey: 'projects',
      blocks: [
        { kind: 'heading', level: 1, content: ['Side Project Ideas'] },
        { kind: 'bullet', content: ['Local-first habit & energy tracker exported as Markdown'] },
        { kind: 'bullet', content: ['Weekly synthesis generator connected via MCP'] },
        { kind: 'paragraph', content: ['Reviewed every Friday in ', { mention: 'weekly-log' }, '.'] },
      ],
    },
  ],
  tickets: [
    {
      title: 'Synthesize top 5 highlights from current reading',
      description: 'Condense chapter notes into linked evergreen summaries.',
      priority: 'LOW',
      column: 'todo',
      dueInDays: 5,
      linkedDocKeys: ['reading-notes'],
    },
    {
      title: 'Draft Friday weekly review template',
      description: 'Set up recurring checklist connecting daily notes and project milestones.',
      priority: 'MEDIUM',
      column: 'in_progress',
      dueInDays: 2,
      linkedDocKeys: ['weekly-log'],
    },
    {
      title: 'Rank next quarter side project ideas',
      description: 'Pick one focused weekend prototype from the idea vault.',
      priority: 'MEDIUM',
      column: 'in_review',
      dueInDays: 3,
      linkedDocKeys: ['idea-vault'],
    },
    {
      title: 'Create home knowledge index map',
      description: 'Initial map of content connecting Notes and Projects.',
      priority: 'LOW',
      column: 'completed',
      linkedDocKeys: ['home-index'],
    },
  ],
};

export const STARTER_TEMPLATES: readonly StarterTemplateDefinition[] = [
  ENGINEERING_TEMPLATE,
  PRODUCT_LAUNCH_TEMPLATE,
  SECOND_BRAIN_TEMPLATE,
];

export function getStarterTemplate(
  id: StarterTemplateId,
): StarterTemplateDefinition {
  return (
    STARTER_TEMPLATES.find((template) => template.meta.id === id) ??
    ENGINEERING_TEMPLATE
  );
}
