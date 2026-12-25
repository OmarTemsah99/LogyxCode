import {
  computeSha256Hex,
  type MarketplacePluginEntry,
  type PluginSafetyAdvisory,
} from '@logyx/plugin-sdk';
import {
  DAILY_STANDUP_MANIFEST,
  DOC_STATS_MANIFEST,
  SPRINT_CHANGELOG_MANIFEST,
} from './manifest.js';

export const DAILY_STANDUP_BUNDLE_SOURCE = `export default function createPlugin(sdk) {
  const { z, defineLogyxPlugin } = sdk;
  const PLUGIN_ID = 'community.daily-standup';
  const NAMESPACE = 'runs';
  const STATE_KEY = 'state';
  const MAX_RECENT = 10;

  function resolveWs(explicit, actor) {
    const ws = explicit || (actor && actor.activeOrganizationId) || null;
    if (!ws) throw new Error('A workspaceId is required to run Daily Standup Generator.');
    return ws;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') {
      return { runCount: 0, ticketsMovedCount: 0, lastGeneratedAt: null, recentRuns: [] };
    }
    return {
      runCount: typeof raw.runCount === 'number' ? raw.runCount : 0,
      ticketsMovedCount: typeof raw.ticketsMovedCount === 'number' ? raw.ticketsMovedCount : 0,
      lastGeneratedAt: typeof raw.lastGeneratedAt === 'string' ? raw.lastGeneratedAt : null,
      recentRuns: Array.isArray(raw.recentRuns) ? raw.recentRuns.slice(0, MAX_RECENT) : [],
    };
  }

  function classify(colName, status) {
    const token = (colName + ' ' + status).toLowerCase();
    if (token.includes('complete') || token.includes('done') || token.includes('shipped') || token.includes('col_cmp_')) return 'completed';
    if (token.includes('progress') || token.includes('review') || token.includes('doing') || token.includes('col_inp_') || token.includes('col_rev_')) return 'in_progress';
    return 'todo';
  }

  function bullets(items) {
    return items.length === 0 ? '- _None_' : items.map((item) => '- ' + item).join('\\n');
  }

  function toBlocks(markdown) {
    return markdown.split('\\n').filter((line) => line.trim().length > 0).map((line, i) => {
      if (line.startsWith('## ')) {
        return { id: 'standup-h2-' + i, type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: line.slice(3).trim(), styles: {} }], children: [] };
      }
      if (line.startsWith('# ')) {
        return { id: 'standup-h1-' + i, type: 'heading', props: { level: 1 }, content: [{ type: 'text', text: line.slice(2).trim(), styles: {} }], children: [] };
      }
      if (line.startsWith('- ')) {
        return { id: 'standup-li-' + i, type: 'bulletListItem', props: {}, content: [{ type: 'text', text: line.slice(2).trim(), styles: {} }], children: [] };
      }
      return { id: 'standup-p-' + i, type: 'paragraph', props: {}, content: [{ type: 'text', text: line, styles: {} }], children: [] };
    });
  }

  async function buildDigest(ctx, projectId) {
    const [project, columns, tickets] = await Promise.all([
      ctx.adapters.repos.projects.findById(projectId),
      ctx.adapters.repos.kanbanColumns.listByProject(projectId),
      ctx.adapters.repos.kanbanTickets.listByProject(projectId),
    ]);
    const colMap = new Map(columns.map((c) => [c.id, c.name]));
    const completed = [];
    const inProgress = [];
    const todo = [];
    for (const ticket of tickets) {
      const bucket = classify(colMap.get(ticket.status) || '', ticket.status);
      const label = '[' + ticket.priority + '] ' + ticket.title;
      if (bucket === 'completed') completed.push(label);
      else if (bucket === 'in_progress') inProgress.push(label);
      else todo.push(label);
    }
    const dateLabel = ctx.adapters.clock.now().toISOString().slice(0, 10);
    const projectName = (project && project.name) || projectId;
    const markdown = [
      '# Daily Standup — ' + projectName + ' (' + dateLabel + ')',
      '',
      '## Completed',
      bullets(completed),
      '',
      '## In Progress & Review',
      bullets(inProgress),
      '',
      '## Up Next (Todo)',
      bullets(todo),
    ].join('\\n');
    return {
      projectId,
      projectName,
      dateLabel,
      markdown,
      summary: {
        completedCount: completed.length,
        inProgressCount: inProgress.length,
        todoCount: todo.length,
        totalTickets: tickets.length,
      },
    };
  }

  return defineLogyxPlugin({
    id: PLUGIN_ID,
    name: 'Daily Standup Generator',
    version: '1.1.0',
    description: 'Generates structured daily standup Markdown digests from Kanban columns and tickets, tracks ticket movement hooks, and optionally saves reports as project documents.',
    author: 'LogyxCode Community',
    source: 'marketplace',
    permissions: ['persistence:documents', 'persistence:kanban', 'persistence:projects', 'storage', 'hooks'],
    setup(ctx) {
      const scope = (workspaceId) => ({ workspaceId, pluginId: PLUGIN_ID, namespace: NAMESPACE });

      ctx.registerQuery({
        name: 'standup.preview',
        inputSchema: z.object({ workspaceId: z.string().min(1).optional(), projectId: z.string().min(1) }),
        handler: async (input, actor) => {
          const wsId = resolveWs(input.workspaceId, actor);
          const [digest, raw] = await Promise.all([
            buildDigest(ctx, input.projectId),
            ctx.adapters.storage.get(scope(wsId), STATE_KEY),
          ]);
          const state = normalizeState(raw);
          const uiView = {
            kind: 'logyx.ui.view.v1',
            title: 'Daily Standup — ' + digest.projectName,
            subtitle: digest.dateLabel + ' • ' + digest.summary.totalTickets + ' ticket(s)',
            metrics: [
              { label: 'Completed', value: digest.summary.completedCount, tone: 'success' },
              { label: 'In Progress', value: digest.summary.inProgressCount, tone: 'warning' },
              { label: 'Todo', value: digest.summary.todoCount, tone: 'default' },
              { label: 'Tickets Moved', value: state.ticketsMovedCount, hint: state.runCount + ' run(s)' },
            ],
            markdown: digest.markdown,
            actions: [
              {
                id: 'standup-save-doc',
                label: 'Save as Document',
                actionKind: 'command',
                actionName: 'standup.generate',
                input: { projectId: input.projectId, createDocument: true },
                variant: 'solid',
                requiresProject: true,
              },
              {
                id: 'standup-refresh',
                label: 'Refresh Preview',
                actionKind: 'query',
                actionName: 'standup.preview',
                input: { projectId: input.projectId },
                variant: 'outline',
                requiresProject: true,
              },
            ],
            emptyMessage: 'No Kanban tickets found in this project.',
          };
          return { ...digest, runCount: state.runCount, ticketsMovedCount: state.ticketsMovedCount, uiView };
        },
      });

      ctx.registerQuery({
        name: 'standup.history',
        inputSchema: z.object({ workspaceId: z.string().min(1).optional() }),
        handler: async (input, actor) => {
          const wsId = resolveWs(input.workspaceId, actor);
          const raw = await ctx.adapters.storage.get(scope(wsId), STATE_KEY);
          return normalizeState(raw);
        },
      });

      ctx.registerCommand({
        name: 'standup.generate',
        inputSchema: z.object({
          workspaceId: z.string().min(1).optional(),
          projectId: z.string().min(1),
          title: z.string().trim().min(1).max(160).optional(),
          createDocument: z.boolean().optional(),
        }),
        handler: async (input, actor) => {
          const wsId = resolveWs(input.workspaceId, actor);
          const digest = await buildDigest(ctx, input.projectId);
          const generatedAt = ctx.adapters.clock.now().toISOString();
          const title = input.title || ('Daily Standup — ' + digest.projectName + ' (' + digest.dateLabel + ')');
          let documentId = null;
          if (input.createDocument !== false) {
            const doc = await ctx.adapters.repos.documents.create({
              id: ctx.adapters.ids.cuid(),
              name: title,
              projectId: input.projectId,
              authorId: actor.userId,
              rawContent: digest.markdown,
              content: toBlocks(digest.markdown),
            });
            documentId = doc.id;
          }
          const current = normalizeState(await ctx.adapters.storage.get(scope(wsId), STATE_KEY));
          const nextState = {
            runCount: current.runCount + 1,
            ticketsMovedCount: current.ticketsMovedCount,
            lastGeneratedAt: generatedAt,
            recentRuns: [{
              generatedAt,
              projectId: input.projectId,
              title,
              documentId,
              completedCount: digest.summary.completedCount,
              inProgressCount: digest.summary.inProgressCount,
              todoCount: digest.summary.todoCount,
            }, ...current.recentRuns].slice(0, MAX_RECENT),
          };
          await ctx.adapters.storage.set(scope(wsId), STATE_KEY, nextState);
          const uiView = {
            kind: 'logyx.ui.view.v1',
            title,
            subtitle: documentId
              ? 'Saved to project • Run #' + nextState.runCount
              : 'Generated preview • Run #' + nextState.runCount,
            metrics: [
              { label: 'Completed', value: digest.summary.completedCount, tone: 'success' },
              { label: 'In Progress', value: digest.summary.inProgressCount, tone: 'warning' },
              { label: 'Todo', value: digest.summary.todoCount, tone: 'default' },
              { label: 'Total Runs', value: nextState.runCount },
            ],
            markdown: digest.markdown,
            ...(documentId ? { openDocumentId: documentId } : {}),
          };
          return { documentId, title, markdown: digest.markdown, summary: digest.summary, runCount: nextState.runCount, generatedAt, uiView };
        },
      });

      ctx.registerHook('after:kanban.moveTicket', async (event) => {
        const wsId = event.actor && event.actor.activeOrganizationId;
        if (!wsId) return;
        try {
          const current = normalizeState(await ctx.adapters.storage.get(scope(wsId), STATE_KEY));
          await ctx.adapters.storage.set(scope(wsId), STATE_KEY, {
            ...current,
            ticketsMovedCount: current.ticketsMovedCount + 1,
          });
        } catch {
          // Do not interrupt core ticket moves.
        }
      });
    },
  });
}
`;

export const DOC_STATS_BUNDLE_SOURCE = `export default function createPlugin(sdk) {
  const { z, defineLogyxPlugin } = sdk;
  const PLUGIN_ID = 'community.doc-stats';

  function resolveWs(explicit, actor) {
    const ws = explicit || (actor && actor.activeOrganizationId) || null;
    if (!ws) throw new Error('A workspaceId is required to compute document stats.');
    return ws;
  }

  function countWords(text) {
    if (typeof text !== 'string' || text.trim().length === 0) return 0;
    return text.trim().split(/\\s+/).length;
  }

  async function computeStats(ctx, workspaceId, projectId) {
    const [projects, docs] = await Promise.all([
      ctx.adapters.repos.projects.list(workspaceId),
      ctx.adapters.repos.documents.list({ workspaceId, ...(projectId ? { projectId } : {}), includeContent: true }),
    ]);
    let totalWords = 0;
    let publicDocs = 0;
    let latestUpdatedAt = null;
    for (const doc of docs) {
      totalWords += countWords(doc.rawContent || '');
      if (doc.isPublic) publicDocs += 1;
      const iso = doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || '');
      if (iso && (!latestUpdatedAt || iso > latestUpdatedAt)) latestUpdatedAt = iso;
    }
    return {
      workspaceId,
      projectId: projectId || null,
      projectCount: projects.length,
      documentCount: docs.length,
      publicDocumentCount: publicDocs,
      totalWords,
      averageWordsPerDoc: docs.length > 0 ? Math.round(totalWords / docs.length) : 0,
      latestUpdatedAt,
    };
  }

  function buildMetrics(stats) {
    return [
      { label: 'Documents', value: stats.documentCount },
      { label: 'Total Words', value: stats.totalWords },
      { label: 'Avg Words / Doc', value: stats.averageWordsPerDoc },
      { label: 'Public Docs', value: stats.publicDocumentCount, tone: stats.publicDocumentCount > 0 ? 'success' : 'default' },
    ];
  }

  return defineLogyxPlugin({
    id: PLUGIN_ID,
    name: 'Workspace Doc Stats',
    version: '1.1.0',
    description: 'Computes document counts, word counts, and freshness metrics across workspace projects with zero write access to core documents.',
    author: 'LogyxCode Community',
    source: 'marketplace',
    permissions: ['persistence:documents', 'persistence:projects', 'storage'],
    setup(ctx) {
      ctx.registerQuery({
        name: 'docStats.summary',
        inputSchema: z.object({ workspaceId: z.string().min(1).optional(), projectId: z.string().min(1).optional() }),
        handler: async (input, actor) => {
          const wsId = resolveWs(input.workspaceId, actor);
          const stats = await computeStats(ctx, wsId, input.projectId);
          const uiView = {
            kind: 'logyx.ui.view.v1',
            title: 'Workspace Doc Stats',
            subtitle: stats.projectId
              ? 'Project scope: ' + stats.projectId
              : stats.projectCount + ' project(s) across workspace',
            metrics: buildMetrics(stats),
            actions: [
              {
                id: 'doc-stats-snapshot',
                label: 'Save Snapshot',
                actionKind: 'command',
                actionName: 'docStats.snapshot',
                input: stats.projectId ? { projectId: stats.projectId } : {},
                variant: 'solid',
              },
            ],
            emptyMessage: 'No documents found in this scope.',
          };
          return { ...stats, uiView };
        },
      });

      ctx.registerCommand({
        name: 'docStats.snapshot',
        inputSchema: z.object({ workspaceId: z.string().min(1).optional(), projectId: z.string().min(1).optional() }),
        handler: async (input, actor) => {
          const wsId = resolveWs(input.workspaceId, actor);
          const stats = await computeStats(ctx, wsId, input.projectId);
          const capturedAt = ctx.adapters.clock.now().toISOString();
          const record = { ...stats, capturedAt };
          await ctx.adapters.storage.set(
            { workspaceId: wsId, pluginId: PLUGIN_ID, namespace: 'snapshots' },
            capturedAt,
            record,
          );
          const uiView = {
            kind: 'logyx.ui.view.v1',
            title: 'Doc Stats Snapshot Saved',
            subtitle: 'Captured at ' + capturedAt,
            metrics: buildMetrics(stats),
          };
          return { ...record, uiView };
        },
      });
    },
  });
}
`;

export const SPRINT_CHANGELOG_BUNDLE_SOURCE = `export default function createPlugin(sdk) {
  const { z, defineLogyxPlugin } = sdk;
  const PLUGIN_ID = 'community.sprint-changelog';

  function resolveWs(explicit, actor) {
    const ws = explicit || (actor && actor.activeOrganizationId) || null;
    if (!ws) throw new Error('A workspaceId is required to build a sprint changelog.');
    return ws;
  }

  function isCompleted(colName, status) {
    const token = (colName + ' ' + status).toLowerCase();
    return token.includes('complete') || token.includes('done') || token.includes('shipped') || token.includes('col_cmp_');
  }

  function toBlocks(markdown) {
    return markdown.split('\\n').filter((line) => line.trim().length > 0).map((line, i) => {
      if (line.startsWith('## ')) {
        return { id: 'changelog-h2-' + i, type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: line.slice(3).trim(), styles: {} }], children: [] };
      }
      if (line.startsWith('# ')) {
        return { id: 'changelog-h1-' + i, type: 'heading', props: { level: 1 }, content: [{ type: 'text', text: line.slice(2).trim(), styles: {} }], children: [] };
      }
      if (line.startsWith('- ')) {
        return { id: 'changelog-li-' + i, type: 'bulletListItem', props: {}, content: [{ type: 'text', text: line.slice(2).trim(), styles: {} }], children: [] };
      }
      return { id: 'changelog-p-' + i, type: 'paragraph', props: {}, content: [{ type: 'text', text: line, styles: {} }], children: [] };
    });
  }

  async function buildChangelog(ctx, projectId) {
    const [project, columns, tickets] = await Promise.all([
      ctx.adapters.repos.projects.findById(projectId),
      ctx.adapters.repos.kanbanColumns.listByProject(projectId),
      ctx.adapters.repos.kanbanTickets.listByProject(projectId),
    ]);
    const colMap = new Map(columns.map((c) => [c.id, c.name]));
    const shipped = tickets.filter((t) => isCompleted(colMap.get(t.status) || '', t.status));
    const dateLabel = ctx.adapters.clock.now().toISOString().slice(0, 10);
    const projectName = (project && project.name) || projectId;
    const lines = shipped.length === 0
      ? ['- _No completed tickets yet_']
      : shipped.map((t) => '- [' + t.priority + '] ' + t.title);
    const markdown = [
      '# Release Notes — ' + projectName + ' (' + dateLabel + ')',
      '',
      '## Shipped',
      lines.join('\\n'),
    ].join('\\n');
    const items = shipped.map((t) => ({
      id: t.id,
      title: t.title,
      badge: t.priority,
    }));
    return {
      projectId,
      projectName,
      dateLabel,
      shippedCount: shipped.length,
      remainingCount: tickets.length - shipped.length,
      totalTickets: tickets.length,
      markdown,
      items,
    };
  }

  return defineLogyxPlugin({
    id: PLUGIN_ID,
    name: 'Sprint Changelog Builder',
    version: '1.0.0',
    description: 'Builds draft release notes from completed Kanban tickets and optionally publishes them as a project document.',
    author: 'Community Contributor',
    source: 'marketplace',
    permissions: ['persistence:kanban', 'persistence:projects', 'persistence:documents'],
    setup(ctx) {
      ctx.registerQuery({
        name: 'changelog.preview',
        inputSchema: z.object({ workspaceId: z.string().min(1).optional(), projectId: z.string().min(1) }),
        handler: async (input, actor) => {
          resolveWs(input.workspaceId, actor);
          const data = await buildChangelog(ctx, input.projectId);
          const uiView = {
            kind: 'logyx.ui.view.v1',
            title: 'Release Notes — ' + data.projectName,
            subtitle: data.dateLabel + ' • ' + data.shippedCount + ' shipped item(s)',
            metrics: [
              { label: 'Shipped', value: data.shippedCount, tone: data.shippedCount > 0 ? 'success' : 'default' },
              { label: 'Remaining', value: data.remainingCount, tone: 'warning' },
              { label: 'Total Tickets', value: data.totalTickets },
            ],
            markdown: data.markdown,
            items: data.items,
            actions: [
              {
                id: 'changelog-publish-doc',
                label: 'Publish Release Notes',
                actionKind: 'command',
                actionName: 'changelog.publish',
                input: { projectId: input.projectId },
                variant: 'solid',
                requiresProject: true,
              },
            ],
            emptyMessage: 'No completed tickets ready for release notes.',
          };
          return {
            projectId: data.projectId,
            projectName: data.projectName,
            dateLabel: data.dateLabel,
            shippedCount: data.shippedCount,
            totalTickets: data.totalTickets,
            markdown: data.markdown,
            uiView,
          };
        },
      });

      ctx.registerCommand({
        name: 'changelog.publish',
        inputSchema: z.object({
          workspaceId: z.string().min(1).optional(),
          projectId: z.string().min(1),
          title: z.string().trim().min(1).max(160).optional(),
        }),
        handler: async (input, actor) => {
          resolveWs(input.workspaceId, actor);
          const data = await buildChangelog(ctx, input.projectId);
          const publishedAt = ctx.adapters.clock.now().toISOString();
          const title = input.title || ('Release Notes — ' + data.projectName + ' (' + data.dateLabel + ')');
          const doc = await ctx.adapters.repos.documents.create({
            id: ctx.adapters.ids.cuid(),
            name: title,
            projectId: input.projectId,
            authorId: actor.userId,
            rawContent: data.markdown,
            content: toBlocks(data.markdown),
          });
          const uiView = {
            kind: 'logyx.ui.view.v1',
            title,
            subtitle: 'Published on ' + data.dateLabel,
            metrics: [
              { label: 'Shipped', value: data.shippedCount, tone: data.shippedCount > 0 ? 'success' : 'default' },
              { label: 'Remaining', value: data.remainingCount, tone: 'warning' },
              { label: 'Total Tickets', value: data.totalTickets },
            ],
            markdown: data.markdown,
            items: data.items,
            openDocumentId: doc.id,
          };
          return {
            documentId: doc.id,
            title,
            shippedCount: data.shippedCount,
            markdown: data.markdown,
            publishedAt,
            uiView,
          };
        },
      });
    },
  });
}
`;

export const CURATED_MARKETPLACE_CATALOG: readonly MarketplacePluginEntry[] = [
  {
    manifest: DAILY_STANDUP_MANIFEST,
    tagline:
      'Turn your Kanban board into a ready-to-share daily standup report in one click.',
    highlights: [
      'Groups Completed, In Progress, Review, and Todo tickets automatically',
      'Listens to after:kanban.moveTicket hooks to count daily ticket velocity',
      'Saves optional Markdown reports directly into your project docs',
    ],
    verified: true,
    verification: {
      status: 'verified',
      reviewedBy: 'LogyxCode Security Team',
      reviewedAt: '2026-12-26',
      sha256: computeSha256Hex(DAILY_STANDUP_BUNDLE_SOURCE),
    },
    bundleSource: DAILY_STANDUP_BUNDLE_SOURCE,
  },
  {
    manifest: DOC_STATS_MANIFEST,
    tagline:
      'Track workspace knowledge volume, word counts, and freshness without modifying docs.',
    highlights: [
      'Read-only analytics across all projects or a single project',
      'Stores timestamped snapshots inside isolated plugin storage',
      'Zero write access to core documents, Kanban, or API keys',
    ],
    verified: true,
    verification: {
      status: 'verified',
      reviewedBy: 'LogyxCode Security Team',
      reviewedAt: '2026-12-26',
      sha256: computeSha256Hex(DOC_STATS_BUNDLE_SOURCE),
    },
    bundleSource: DOC_STATS_BUNDLE_SOURCE,
  },
  {
    manifest: SPRINT_CHANGELOG_MANIFEST,
    tagline:
      'Draft release notes from completed Kanban tickets and publish them to project docs.',
    highlights: [
      'Compiles completed tickets into structured Markdown release notes',
      'Adds a Release Notes button directly to Kanban headers and command palette',
      'Community submission awaiting security team verification',
    ],
    verified: false,
    verification: {
      status: 'unverified',
      notes:
        'Community submission awaiting LogyxCode Security Team review.',
    },
    bundleSource: SPRINT_CHANGELOG_BUNDLE_SOURCE,
  },
];

export const PLUGIN_SAFETY_ADVISORIES: readonly PluginSafetyAdvisory[] = [
  {
    advisoryId: 'LYX-ADV-2026-001',
    pluginId: 'community.revoked-demo',
    affectedVersions: ['*'],
    severity: 'critical',
    reason:
      'Revoked by LogyxCode Security Team due to unauthorized data exfiltration attempt.',
    publishedAt: '2026-12-26',
  },
];
