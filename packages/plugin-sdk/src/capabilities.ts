import type { PluginCapability } from '@logyx/core';

export type CapabilityRiskLevel = 'low' | 'medium' | 'high';
export type CapabilityCategory = 'data' | 'platform' | 'security';

export interface CapabilityMetadata {
  readonly id: PluginCapability;
  readonly label: string;
  readonly description: string;
  readonly risk: CapabilityRiskLevel;
  readonly category: CapabilityCategory;
}

export const ALL_PLUGIN_CAPABILITIES = [
  'persistence:uploads',
  'persistence:bookmarks',
  'persistence:documents',
  'persistence:users',
  'persistence:api-keys',
  'persistence:organizations',
  'persistence:projects',
  'persistence:folders',
  'persistence:thoughts-boards',
  'persistence:board-elements',
  'persistence:fokeras',
  'persistence:thought-bubbles',
  'persistence:kanban',
  'persistence:notifications',
  'persistence:search',
  'persistence:sync',
  'persistence:workspace',
  'persistence:uow',
  'blobs',
  'mail',
  'events',
  'docFormat',
  'crypto',
  'storage',
  'outbox',
  'search',
  'notifications',
  'hooks',
  'commands:invoke',
  'queries:invoke',
] as const satisfies readonly PluginCapability[];

export const PLUGIN_CAPABILITY_METADATA: Readonly<
  Record<PluginCapability, CapabilityMetadata>
> = {
  'persistence:uploads': {
    id: 'persistence:uploads',
    label: 'Uploads metadata',
    description: 'Read and modify attachment records inside your workspace.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:bookmarks': {
    id: 'persistence:bookmarks',
    label: 'Bookmarks',
    description: 'Read and toggle bookmarked documents.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:documents': {
    id: 'persistence:documents',
    label: 'Documents',
    description: 'Read, create, and update project documents and links.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:users': {
    id: 'persistence:users',
    label: 'User profiles',
    description: 'Read or update user account records.',
    risk: 'high',
    category: 'security',
  },
  'persistence:api-keys': {
    id: 'persistence:api-keys',
    label: 'API keys',
    description: 'Read or manage workspace API keys.',
    risk: 'high',
    category: 'security',
  },
  'persistence:organizations': {
    id: 'persistence:organizations',
    label: 'Organizations & members',
    description: 'Read or manage workspace organizations and memberships.',
    risk: 'high',
    category: 'security',
  },
  'persistence:projects': {
    id: 'persistence:projects',
    label: 'Projects',
    description: 'Read and manage projects inside your workspace.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:folders': {
    id: 'persistence:folders',
    label: 'Folders',
    description: 'Read and manage document folder hierarchies.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:thoughts-boards': {
    id: 'persistence:thoughts-boards',
    label: 'Thoughts Boards',
    description: 'Read and update canvas board records.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:board-elements': {
    id: 'persistence:board-elements',
    label: 'Canvas elements',
    description: 'Read and mutate visual canvas shapes, arrows, and cards.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:fokeras': {
    id: 'persistence:fokeras',
    label: 'Fokeras',
    description: 'Read and modify legacy canvas Fokera nodes.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:thought-bubbles': {
    id: 'persistence:thought-bubbles',
    label: 'Thought bubbles',
    description: 'Read and modify canvas thought bubble clusters.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:kanban': {
    id: 'persistence:kanban',
    label: 'Kanban boards & tickets',
    description: 'Read and update columns, tickets, comments, and links.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:notifications': {
    id: 'persistence:notifications',
    label: 'Notifications store',
    description: 'Read and update notification records.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:search': {
    id: 'persistence:search',
    label: 'Search repository',
    description: 'Query full-text search indexes and entity batches.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:sync': {
    id: 'persistence:sync',
    label: 'Sync ledger & records',
    description: 'Access sync cursors, changes, and raw plugin record tables.',
    risk: 'high',
    category: 'security',
  },
  'persistence:workspace': {
    id: 'persistence:workspace',
    label: 'Workspace bundle',
    description: 'Legacy broad access to projects, folders, orgs, and users.',
    risk: 'medium',
    category: 'data',
  },
  'persistence:uow': {
    id: 'persistence:uow',
    label: 'Database transactions',
    description: 'Run atomic multi-repository transactions (still guard-scoped).',
    risk: 'medium',
    category: 'data',
  },
  blobs: {
    id: 'blobs',
    label: 'File storage (blobs)',
    description: 'Read, write, and delete raw binary attachment files.',
    risk: 'high',
    category: 'security',
  },
  mail: {
    id: 'mail',
    label: 'Email delivery',
    description: 'Send outbound transactional emails via the configured mail port.',
    risk: 'high',
    category: 'security',
  },
  events: {
    id: 'events',
    label: 'Event bus',
    description: 'Publish and subscribe to runtime domain events.',
    risk: 'medium',
    category: 'platform',
  },
  docFormat: {
    id: 'docFormat',
    label: 'Document formatting',
    description: 'Convert between Markdown and BlockNote document structures.',
    risk: 'low',
    category: 'platform',
  },
  crypto: {
    id: 'crypto',
    label: 'Encryption keys',
    description: 'Encrypt or decrypt tenant data using the workspace crypto port.',
    risk: 'high',
    category: 'security',
  },
  storage: {
    id: 'storage',
    label: 'Isolated plugin storage',
    description: 'Persist data strictly inside this plugin’s own workspace namespace.',
    risk: 'low',
    category: 'platform',
  },
  outbox: {
    id: 'outbox',
    label: 'Sync outbox',
    description: 'Append outbound synchronization mutations to the local outbox.',
    risk: 'medium',
    category: 'platform',
  },
  search: {
    id: 'search',
    label: 'Search index helper',
    description: 'Query the active search index adapter.',
    risk: 'low',
    category: 'platform',
  },
  notifications: {
    id: 'notifications',
    label: 'Dispatch notifications',
    description: 'Send in-app notifications to workspace members.',
    risk: 'medium',
    category: 'platform',
  },
  hooks: {
    id: 'hooks',
    label: 'Lifecycle hooks',
    description: 'Observe commands and queries before, after, or on error.',
    risk: 'medium',
    category: 'platform',
  },
  'commands:invoke': {
    id: 'commands:invoke',
    label: 'Invoke other commands',
    description: 'Execute registered write commands belonging to other plugins.',
    risk: 'high',
    category: 'security',
  },
  'queries:invoke': {
    id: 'queries:invoke',
    label: 'Invoke other queries',
    description: 'Execute registered read queries belonging to other plugins.',
    risk: 'medium',
    category: 'platform',
  },
};

export function getCapabilityMetadata(
  capability: PluginCapability,
): CapabilityMetadata {
  return PLUGIN_CAPABILITY_METADATA[capability];
}

export interface CapabilityRiskSummary {
  readonly highestRisk: CapabilityRiskLevel;
  readonly counts: Record<CapabilityRiskLevel, number>;
}

export function summarizeCapabilityRisk(
  permissions: readonly PluginCapability[],
): CapabilityRiskSummary {
  const counts: Record<CapabilityRiskLevel, number> = {
    low: 0,
    medium: 0,
    high: 0,
  };
  for (const cap of new Set(permissions)) {
    counts[PLUGIN_CAPABILITY_METADATA[cap].risk] += 1;
  }
  const highestRisk: CapabilityRiskLevel =
    counts.high > 0 ? 'high' : counts.medium > 0 ? 'medium' : 'low';
  return { highestRisk, counts };
}
