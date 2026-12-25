import type { PluginManifest } from '@logyx/plugin-sdk';

export const DAILY_STANDUP_PLUGIN_ID = 'community.daily-standup';
export const DOC_STATS_PLUGIN_ID = 'community.doc-stats';
export const SPRINT_CHANGELOG_PLUGIN_ID = 'community.sprint-changelog';

export const DAILY_STANDUP_MANIFEST: PluginManifest = {
  id: DAILY_STANDUP_PLUGIN_ID,
  name: 'Daily Standup Generator',
  version: '1.1.0',
  description:
    'Generates structured daily standup Markdown digests from Kanban columns and tickets, tracks ticket movement hooks, and optionally saves reports as project documents.',
  author: 'LogyxCode Community',
  category: 'productivity',
  homepage: 'https://logyxcode.dev/docs/plugins',
  permissions: [
    'persistence:documents',
    'persistence:kanban',
    'persistence:projects',
    'storage',
    'hooks',
  ],
  entry: './entry.js',
  uiContributions: [
    {
      id: 'standup-kanban-header',
      slot: 'kanban-header',
      label: 'Daily Standup',
      tooltip: 'Preview a daily standup digest for this project',
      icon: 'clipboard-list',
      actionKind: 'query',
      actionName: 'standup.preview',
      requiresProject: true,
    },
    {
      id: 'standup-command-palette',
      slot: 'command-palette',
      label: 'Daily Standup Digest',
      tooltip: 'Generate a standup preview from Kanban tickets',
      icon: 'clipboard-list',
      actionKind: 'query',
      actionName: 'standup.preview',
      requiresProject: true,
    },
  ],
  queries: [
    {
      name: 'standup.preview',
      label: 'Preview Standup',
      description:
        'Generate a live standup digest from the selected project without creating a document.',
      kind: 'query',
      fields: [
        {
          key: 'projectId',
          label: 'Project',
          type: 'projectId',
          required: true,
        },
      ],
    },
    {
      name: 'standup.history',
      label: 'View Run History',
      description:
        'Inspect persisted standup run counts and ticket movement activity in isolated plugin storage.',
      kind: 'query',
      fields: [],
    },
  ],
  commands: [
    {
      name: 'standup.generate',
      label: 'Generate Standup Document',
      description:
        'Save a formatted Daily Standup document into the project and record the run in plugin storage.',
      kind: 'command',
      fields: [
        {
          key: 'projectId',
          label: 'Project',
          type: 'projectId',
          required: true,
        },
        {
          key: 'title',
          label: 'Document Title (optional)',
          type: 'string',
          required: false,
          placeholder: 'Daily Standup — YYYY-MM-DD',
        },
        {
          key: 'createDocument',
          label: 'Save as project document',
          type: 'boolean',
          defaultValue: true,
        },
      ],
    },
  ],
};

export const DOC_STATS_MANIFEST: PluginManifest = {
  id: DOC_STATS_PLUGIN_ID,
  name: 'Workspace Doc Stats',
  version: '1.1.0',
  description:
    'Computes document counts, word counts, and freshness metrics across workspace projects with zero write access to core documents.',
  author: 'LogyxCode Community',
  category: 'knowledge',
  homepage: 'https://logyxcode.dev/docs/plugins',
  permissions: ['persistence:documents', 'persistence:projects', 'storage'],
  entry: './entry.js',
  uiContributions: [
    {
      id: 'doc-stats-workspace-header',
      slot: 'workspace-header',
      label: 'Doc Stats',
      tooltip: 'View workspace document and word count statistics',
      icon: 'bar-chart-3',
      actionKind: 'query',
      actionName: 'docStats.summary',
    },
    {
      id: 'doc-stats-document-toolbar',
      slot: 'document-toolbar',
      label: 'Doc Stats',
      tooltip: 'View document metrics for the active project',
      icon: 'bar-chart-3',
      actionKind: 'query',
      actionName: 'docStats.summary',
      requiresDocument: true,
    },
    {
      id: 'doc-stats-command-palette',
      slot: 'command-palette',
      label: 'Workspace Doc Stats',
      tooltip: 'Compute document counts, word counts, and freshness metrics',
      icon: 'bar-chart-3',
      actionKind: 'query',
      actionName: 'docStats.summary',
    },
  ],
  queries: [
    {
      name: 'docStats.summary',
      label: 'Compute Summary',
      description:
        'Calculate live document and word count statistics for the active workspace or project.',
      kind: 'query',
      fields: [
        {
          key: 'projectId',
          label: 'Project (optional)',
          type: 'projectId',
          required: false,
        },
      ],
    },
  ],
  commands: [
    {
      name: 'docStats.snapshot',
      label: 'Save Stats Snapshot',
      description:
        'Record the latest document metrics snapshot in isolated plugin storage.',
      kind: 'command',
      fields: [
        {
          key: 'projectId',
          label: 'Project (optional)',
          type: 'projectId',
          required: false,
        },
      ],
    },
  ],
};

export const SPRINT_CHANGELOG_MANIFEST: PluginManifest = {
  id: SPRINT_CHANGELOG_PLUGIN_ID,
  name: 'Sprint Changelog Builder',
  version: '1.0.0',
  description:
    'Builds draft release notes from completed Kanban tickets and optionally publishes them as a project document.',
  author: 'Community Contributor',
  category: 'productivity',
  homepage: 'https://logyxcode.dev/docs/plugins',
  permissions: [
    'persistence:kanban',
    'persistence:projects',
    'persistence:documents',
  ],
  entry: './entry.js',
  uiContributions: [
    {
      id: 'changelog-kanban-header',
      slot: 'kanban-header',
      label: 'Release Notes',
      tooltip: 'Build sprint changelog from completed tickets',
      icon: 'git-branch',
      actionKind: 'query',
      actionName: 'changelog.preview',
      requiresProject: true,
    },
    {
      id: 'changelog-command-palette',
      slot: 'command-palette',
      label: 'Build Sprint Changelog',
      tooltip: 'Preview release notes from completed Kanban tickets',
      icon: 'git-branch',
      actionKind: 'query',
      actionName: 'changelog.preview',
      requiresProject: true,
    },
  ],
  queries: [
    {
      name: 'changelog.preview',
      label: 'Preview Changelog',
      description:
        'Preview draft release notes compiled from completed Kanban tickets.',
      kind: 'query',
      fields: [
        {
          key: 'projectId',
          label: 'Project',
          type: 'projectId',
          required: true,
        },
      ],
    },
  ],
  commands: [
    {
      name: 'changelog.publish',
      label: 'Publish Release Notes',
      description:
        'Save the generated sprint changelog as a document in the selected project.',
      kind: 'command',
      fields: [
        {
          key: 'projectId',
          label: 'Project',
          type: 'projectId',
          required: true,
        },
        {
          key: 'title',
          label: 'Document Title (optional)',
          type: 'string',
          required: false,
          placeholder: 'Release Notes — YYYY-MM-DD',
        },
      ],
    },
  ],
};
