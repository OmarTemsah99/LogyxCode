import { TicketPriority } from '@/src/gql/graphql';

export interface PlaygroundColumn {
  id: string;
  name: string;
  color: string;
}

export interface PlaygroundMember {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: string;
}

export interface PlaygroundLinkedItem {
  id: string;
  title: string;
  kind: 'doc' | 'fokera';
  meta: string;
}

export interface PlaygroundAttachment {
  id: string;
  filename: string;
  mimeType: string;
  url: string;
  sizeLabel: string;
}

export interface PlaygroundComment {
  id: string;
  authorId: string;
  content: string;
  createdAt: Date;
}

export interface PlaygroundTicket {
  id: string;
  key: string;
  title: string;
  description: string;
  status: string;
  priority: TicketPriority;
  assigneeIds: string[];
  dueDate: string; // YYYY-MM-DD or ''
  watcherIds: string[];
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
  linkedItems: PlaygroundLinkedItem[];
  attachments: PlaygroundAttachment[];
  comments: PlaygroundComment[];
}

export const PLAYGROUND_PROJECT_NAME = 'Core Platform';

export const PLAYGROUND_CURRENT_USER_ID = 'mem-alex';

export const PLAYGROUND_COLUMNS: readonly PlaygroundColumn[] = [
  { id: 'col-todo', name: 'Todo', color: '#94a3b8' },
  { id: 'col-progress', name: 'In Progress', color: '#3b82f6' },
  { id: 'col-review', name: 'In Review', color: '#a855f7' },
  { id: 'col-done', name: 'Completed', color: '#10b981' },
];

export const PLAYGROUND_MEMBERS: readonly PlaygroundMember[] = [
  {
    id: 'mem-alex',
    name: 'Alex Rivera',
    email: 'alex@logyxcode.dev',
    initials: 'AR',
    role: 'Staff Engineer',
  },
  {
    id: 'mem-maya',
    name: 'Maya Chen',
    email: 'maya@logyxcode.dev',
    initials: 'MC',
    role: 'Frontend Lead',
  },
  {
    id: 'mem-omar',
    name: 'Omar Temsah',
    email: 'omar@logyxcode.dev',
    initials: 'OT',
    role: 'Founder',
  },
  {
    id: 'mem-nadia',
    name: 'Nadia Hassan',
    email: 'nadia@logyxcode.dev',
    initials: 'NH',
    role: 'Product Designer',
  },
];

export const AVAILABLE_PLAYGROUND_LINKS: readonly PlaygroundLinkedItem[] = [
  {
    id: 'doc-auth-rfc',
    title: 'Auth Token Rotation RFC v2',
    kind: 'doc',
    meta: 'Engineering Specs',
  },
  {
    id: 'doc-sync-spec',
    title: 'Local-First Delta Sync Protocol',
    kind: 'doc',
    meta: 'Architecture',
  },
  {
    id: 'doc-mcp-guide',
    title: 'Desktop MCP Integration Runbook',
    kind: 'doc',
    meta: 'Guides & Runbooks',
  },
  {
    id: 'fok-oauth',
    title: 'OAuth Flow Sequence Canvas',
    kind: 'fokera',
    meta: 'Team Thoughts',
  },
  {
    id: 'fok-kanban-ux',
    title: 'Kanban Triage Wireframes',
    kind: 'fokera',
    meta: 'Team Thoughts',
  },
];

function svgPreviewDataUri(label: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" rx="12" fill="#181820"/><rect x="16" y="16" width="288" height="24" rx="6" fill="#252532"/><circle cx="32" cy="28" r="5" fill="${accent}"/><rect x="46" y="24" width="120" height="8" rx="4" fill="#62627a"/><rect x="16" y="54" width="188" height="106" rx="8" fill="#1f1f2a" stroke="#323242"/><rect x="218" y="54" width="86" height="106" rx="8" fill="#1f1f2a" stroke="${accent}" stroke-opacity="0.55"/><text x="160" y="112" text-anchor="middle" fill="#ececf2" font-family="ui-sans-serif,system-ui" font-size="13" font-weight="600">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const NOW = Date.now();
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const INITIAL_PLAYGROUND_TICKETS: PlaygroundTicket[] = [
  {
    id: 'tkt-oauth-rotation',
    key: 'COR-104',
    title: 'Implement OAuth Token Rotation with Grace Window',
    description: [
      '## Context',
      'Desktop and MCP clients need **zero-downtime refresh token rotation** without invalidating concurrent tabs.',
      '',
      '### Acceptance Criteria',
      '- [x] Add `30s` reuse grace window on Better Auth session rotation',
      '- [ ] Persist rotated token lineage hash in SQLite vault',
      '- [ ] Emit audit notification on replay outside grace window',
      '',
      '> Reference [Auth Token Rotation RFC](https://logyxcode.dev/docs) before modifying bearer guards.',
      '',
      '```ts',
      'const graceMs = 30_000;',
      'if (now - rotatedAt <= graceMs) return activeTokenPair;',
      '```',
    ].join('\n'),
    status: 'col-progress',
    priority: TicketPriority.High,
    assigneeIds: ['mem-alex', 'mem-maya'],
    dueDate: new Date(NOW + 2 * DAY).toISOString().slice(0, 10),
    watcherIds: ['mem-alex', 'mem-omar'],
    authorId: 'mem-omar',
    createdAt: new Date(NOW - 3 * DAY),
    updatedAt: new Date(NOW - 2 * HOUR),
    linkedItems: [
      AVAILABLE_PLAYGROUND_LINKS[0]!,
      AVAILABLE_PLAYGROUND_LINKS[3]!,
    ],
    attachments: [
      {
        id: 'att-seq',
        filename: 'oauth-rotation-flow.svg',
        mimeType: 'image/svg+xml',
        url: svgPreviewDataUri('OAuth Grace Window', '#3b82f6'),
        sizeLabel: '18 KB',
      },
    ],
    comments: [
      {
        id: 'cmt-1',
        authorId: 'mem-maya',
        content:
          'Confirmed two parallel GraphQL tabs trigger simultaneous refreshes on wake-from-sleep. The 30s grace window resolves it cleanly.',
        createdAt: new Date(NOW - 5 * HOUR),
      },
      {
        id: 'cmt-2',
        authorId: 'mem-omar',
        content: 'Make sure replay alerts also show up in Notifications.',
        createdAt: new Date(NOW - 1 * HOUR),
      },
    ],
  },
  {
    id: 'tkt-side-peek',
    key: 'COR-105',
    title: 'Design Switchable Ticket Detail Peek Modes',
    description: [
      'Compare **Linear Split**, **Notion/Plane Side Peek**, and **Hybrid** layouts before rewriting production `TicketDialog`.',
      '',
      '- [x] Prototype all 3 directions in `/playground/tickets`',
      '- [ ] Pick winning default for Kanban vs Command Palette',
      '- [ ] Verify keyboard flow (`s`, `p`, `a`, `d`, `w`, `j`, `k`, `Esc`)',
    ].join('\n'),
    status: 'col-review',
    priority: TicketPriority.Medium,
    assigneeIds: ['mem-nadia'],
    dueDate: new Date(NOW + 4 * DAY).toISOString().slice(0, 10),
    watcherIds: ['mem-alex', 'mem-nadia', 'mem-maya'],
    authorId: 'mem-nadia',
    createdAt: new Date(NOW - 2 * DAY),
    updatedAt: new Date(NOW - 40 * 60_000),
    linkedItems: [AVAILABLE_PLAYGROUND_LINKS[4]!],
    attachments: [
      {
        id: 'att-wire',
        filename: 'side-peek-layout.svg',
        mimeType: 'image/svg+xml',
        url: svgPreviewDataUri('Side Peek Wireframe', '#a855f7'),
        sizeLabel: '24 KB',
      },
    ],
    comments: [
      {
        id: 'cmt-3',
        authorId: 'mem-alex',
        content: 'Hybrid gives us rapid board triage plus a roomy 70/30 modal for long RFC-linked tickets.',
        createdAt: new Date(NOW - 35 * 60_000),
      },
    ],
  },
  {
    id: 'tkt-redis-cache',
    key: 'COR-106',
    title: 'Batch Delta Sync Compression for Offline Desktop',
    description: [
      'Reduce initial cloud pull latency by gzip-compressing batched block operations.',
      '',
      '- [ ] Add `Accept-Encoding` negotiation on sync route',
      '- [ ] Add regression benchmark (< 250ms for 50 docs)',
    ].join('\n'),
    status: 'col-todo',
    priority: TicketPriority.Urgent,
    assigneeIds: ['mem-alex'],
    dueDate: new Date(NOW + 1 * DAY).toISOString().slice(0, 10),
    watcherIds: ['mem-omar'],
    authorId: 'mem-alex',
    createdAt: new Date(NOW - 1 * DAY),
    updatedAt: new Date(NOW - 6 * HOUR),
    linkedItems: [AVAILABLE_PLAYGROUND_LINKS[1]!],
    attachments: [],
    comments: [],
  },
  {
    id: 'tkt-mcp-audit',
    key: 'COR-107',
    title: 'Verify Desktop Loopback MCP Tool Schemas',
    description: [
      'All **51 local MCP tools** passed contract checks against Zod 4 schemas.',
      '',
      '- [x] Validate `create_document` Markdown normalization',
      '- [x] Confirm API key SHA-256 lookup guard',
    ].join('\n'),
    status: 'col-done',
    priority: TicketPriority.Low,
    assigneeIds: ['mem-omar'],
    dueDate: '',
    watcherIds: ['mem-omar'],
    authorId: 'mem-omar',
    createdAt: new Date(NOW - 5 * DAY),
    updatedAt: new Date(NOW - 12 * HOUR),
    linkedItems: [AVAILABLE_PLAYGROUND_LINKS[2]!],
    attachments: [],
    comments: [],
  },
];
