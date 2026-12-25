import {
  createPluginRuntimeSdk,
  type ActorContext,
  type LogyxPlugin,
  type PluginRuntimeSdk,
  type PluginSetupContext,
  type PluginUiView,
} from '@logyx/plugin-sdk';
import { DAILY_STANDUP_MANIFEST, DAILY_STANDUP_PLUGIN_ID } from './manifest.js';

const STORAGE_NAMESPACE = 'runs';
const STATE_KEY = 'state';
const MAX_RECENT_RUNS = 10;

interface StandupRunRecord {
  readonly generatedAt: string;
  readonly projectId: string;
  readonly title: string;
  readonly documentId: string | null;
  readonly completedCount: number;
  readonly inProgressCount: number;
  readonly todoCount: number;
}

interface StandupPluginState {
  readonly runCount: number;
  readonly ticketsMovedCount: number;
  readonly lastGeneratedAt: string | null;
  readonly recentRuns: readonly StandupRunRecord[];
}

interface StandupDigest {
  readonly projectId: string;
  readonly projectName: string;
  readonly dateLabel: string;
  readonly markdown: string;
  readonly summary: {
    readonly completedCount: number;
    readonly inProgressCount: number;
    readonly todoCount: number;
    readonly totalTickets: number;
  };
}

function emptyState(): StandupPluginState {
  return {
    runCount: 0,
    ticketsMovedCount: 0,
    lastGeneratedAt: null,
    recentRuns: [],
  };
}

function resolveWorkspaceId(
  explicit: string | undefined,
  actor: ActorContext | null,
): string {
  const wsId = explicit ?? actor?.activeOrganizationId ?? null;
  if (!wsId) {
    throw new Error('A workspaceId is required to run Daily Standup Generator.');
  }
  return wsId;
}

function normalizeState(raw: unknown): StandupPluginState {
  if (!raw || typeof raw !== 'object') {
    return emptyState();
  }
  const rec = raw as Record<string, unknown>;
  const recentRuns = Array.isArray(rec.recentRuns)
    ? (rec.recentRuns as StandupRunRecord[]).slice(0, MAX_RECENT_RUNS)
    : [];
  return {
    runCount: typeof rec.runCount === 'number' ? rec.runCount : 0,
    ticketsMovedCount:
      typeof rec.ticketsMovedCount === 'number' ? rec.ticketsMovedCount : 0,
    lastGeneratedAt:
      typeof rec.lastGeneratedAt === 'string' ? rec.lastGeneratedAt : null,
    recentRuns,
  };
}

function classifyColumn(
  columnName: string,
  statusKey: string,
): 'completed' | 'in_progress' | 'todo' {
  const token = `${columnName} ${statusKey}`.toLowerCase();
  if (
    token.includes('complete') ||
    token.includes('done') ||
    token.includes('shipped') ||
    token.includes('col_cmp_')
  ) {
    return 'completed';
  }
  if (
    token.includes('progress') ||
    token.includes('review') ||
    token.includes('doing') ||
    token.includes('col_inp_') ||
    token.includes('col_rev_')
  ) {
    return 'in_progress';
  }
  return 'todo';
}

function formatBulletList(items: readonly string[]): string {
  if (items.length === 0) {
    return '- _None_';
  }
  return items.map((title) => `- ${title}`).join('\n');
}

function toBlockNoteBlocks(markdown: string): Array<Record<string, unknown>> {
  return markdown
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line, index) => {
      if (line.startsWith('## ')) {
        return {
          id: `standup-h2-${index}`,
          type: 'heading',
          props: { level: 2 },
          content: [{ type: 'text', text: line.slice(3).trim(), styles: {} }],
          children: [],
        };
      }
      if (line.startsWith('# ')) {
        return {
          id: `standup-h1-${index}`,
          type: 'heading',
          props: { level: 1 },
          content: [{ type: 'text', text: line.slice(2).trim(), styles: {} }],
          children: [],
        };
      }
      if (line.startsWith('- ')) {
        return {
          id: `standup-li-${index}`,
          type: 'bulletListItem',
          props: {},
          content: [{ type: 'text', text: line.slice(2).trim(), styles: {} }],
          children: [],
        };
      }
      return {
        id: `standup-p-${index}`,
        type: 'paragraph',
        props: {},
        content: [{ type: 'text', text: line, styles: {} }],
        children: [],
      };
    });
}

async function readPluginState(
  ctx: PluginSetupContext,
  workspaceId: string,
): Promise<StandupPluginState> {
  const raw = await ctx.adapters.storage.get(
    {
      workspaceId,
      pluginId: DAILY_STANDUP_PLUGIN_ID,
      namespace: STORAGE_NAMESPACE,
    },
    STATE_KEY,
  );
  return normalizeState(raw);
}

async function writePluginState(
  ctx: PluginSetupContext,
  workspaceId: string,
  state: StandupPluginState,
): Promise<void> {
  await ctx.adapters.storage.set(
    {
      workspaceId,
      pluginId: DAILY_STANDUP_PLUGIN_ID,
      namespace: STORAGE_NAMESPACE,
    },
    STATE_KEY,
    state,
  );
}

async function buildStandupDigest(
  ctx: PluginSetupContext,
  projectId: string,
): Promise<StandupDigest> {
  const [project, columns, tickets] = await Promise.all([
    ctx.adapters.repos.projects.findById(projectId),
    ctx.adapters.repos.kanbanColumns.listByProject(projectId),
    ctx.adapters.repos.kanbanTickets.listByProject(projectId),
  ]);
  const columnNames = new Map<string, string>();
  for (const col of columns) {
    columnNames.set(col.id, col.name);
  }

  const completed: string[] = [];
  const inProgress: string[] = [];
  const todo: string[] = [];

  for (const ticket of tickets) {
    const colName = columnNames.get(ticket.status) ?? '';
    const bucket = classifyColumn(colName, ticket.status);
    const label = `[${ticket.priority}] ${ticket.title}`;
    if (bucket === 'completed') {
      completed.push(label);
    } else if (bucket === 'in_progress') {
      inProgress.push(label);
    } else {
      todo.push(label);
    }
  }

  const dateLabel = ctx.adapters.clock.now().toISOString().slice(0, 10);
  const projectName = project?.name ?? projectId;
  const markdown = [
    `# Daily Standup — ${projectName} (${dateLabel})`,
    '',
    '## Completed',
    formatBulletList(completed),
    '',
    '## In Progress & Review',
    formatBulletList(inProgress),
    '',
    '## Up Next (Todo)',
    formatBulletList(todo),
  ].join('\n');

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

export function createDailyStandupPlugin(
  sdk: PluginRuntimeSdk = createPluginRuntimeSdk(),
): LogyxPlugin {
  const { z, defineLogyxPlugin } = sdk;

  return defineLogyxPlugin({
    id: DAILY_STANDUP_MANIFEST.id,
    name: DAILY_STANDUP_MANIFEST.name,
    version: DAILY_STANDUP_MANIFEST.version,
    description: DAILY_STANDUP_MANIFEST.description,
    author: DAILY_STANDUP_MANIFEST.author,
    source: 'marketplace',
    permissions: DAILY_STANDUP_MANIFEST.permissions,
    setup(ctx) {
      ctx.registerQuery({
        name: 'standup.preview',
        inputSchema: z.object({
          workspaceId: z.string().min(1).optional(),
          projectId: z.string().min(1),
        }),
        handler: async (input, actor) => {
          const workspaceId = resolveWorkspaceId(input.workspaceId, actor);
          const [digest, state] = await Promise.all([
            buildStandupDigest(ctx, input.projectId),
            readPluginState(ctx, workspaceId),
          ]);
          const uiView: PluginUiView = {
            kind: 'logyx.ui.view.v1',
            title: `Daily Standup — ${digest.projectName}`,
            subtitle: `${digest.dateLabel} • ${digest.summary.totalTickets} ticket(s)`,
            metrics: [
              {
                label: 'Completed',
                value: digest.summary.completedCount,
                tone: 'success',
              },
              {
                label: 'In Progress',
                value: digest.summary.inProgressCount,
                tone: 'warning',
              },
              {
                label: 'Todo',
                value: digest.summary.todoCount,
                tone: 'default',
              },
              {
                label: 'Tickets Moved',
                value: state.ticketsMovedCount,
                hint: `${state.runCount} run(s)`,
              },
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
          return {
            ...digest,
            runCount: state.runCount,
            ticketsMovedCount: state.ticketsMovedCount,
            uiView,
          };
        },
      });

      ctx.registerQuery({
        name: 'standup.history',
        inputSchema: z.object({
          workspaceId: z.string().min(1).optional(),
        }),
        handler: async (input, actor) => {
          const workspaceId = resolveWorkspaceId(input.workspaceId, actor);
          return readPluginState(ctx, workspaceId);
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
          const workspaceId = resolveWorkspaceId(input.workspaceId, actor);
          const digest = await buildStandupDigest(ctx, input.projectId);
          const generatedAt = ctx.adapters.clock.now().toISOString();
          const title =
            input.title ?? `Daily Standup — ${digest.projectName} (${digest.dateLabel})`;
          const shouldCreate = input.createDocument ?? true;

          let documentId: string | null = null;
          if (shouldCreate) {
            const doc = await ctx.adapters.repos.documents.create({
              id: ctx.adapters.ids.cuid(),
              name: title,
              projectId: input.projectId,
              authorId: actor.userId,
              rawContent: digest.markdown,
              content: toBlockNoteBlocks(digest.markdown),
            });
            documentId = doc.id;
          }

          const current = await readPluginState(ctx, workspaceId);
          const nextRun: StandupRunRecord = {
            generatedAt,
            projectId: input.projectId,
            title,
            documentId,
            completedCount: digest.summary.completedCount,
            inProgressCount: digest.summary.inProgressCount,
            todoCount: digest.summary.todoCount,
          };
          const nextState: StandupPluginState = {
            runCount: current.runCount + 1,
            ticketsMovedCount: current.ticketsMovedCount,
            lastGeneratedAt: generatedAt,
            recentRuns: [nextRun, ...current.recentRuns].slice(
              0,
              MAX_RECENT_RUNS,
            ),
          };
          await writePluginState(ctx, workspaceId, nextState);

          const uiView: PluginUiView = {
            kind: 'logyx.ui.view.v1',
            title,
            subtitle: documentId
              ? `Saved to project • Run #${nextState.runCount}`
              : `Generated preview • Run #${nextState.runCount}`,
            metrics: [
              {
                label: 'Completed',
                value: digest.summary.completedCount,
                tone: 'success',
              },
              {
                label: 'In Progress',
                value: digest.summary.inProgressCount,
                tone: 'warning',
              },
              {
                label: 'Todo',
                value: digest.summary.todoCount,
                tone: 'default',
              },
              {
                label: 'Total Runs',
                value: nextState.runCount,
              },
            ],
            markdown: digest.markdown,
            ...(documentId ? { openDocumentId: documentId } : {}),
          };

          return {
            documentId,
            title,
            markdown: digest.markdown,
            summary: digest.summary,
            runCount: nextState.runCount,
            generatedAt,
            uiView,
          };
        },
      });

      ctx.registerHook('after:kanban.moveTicket', async (event) => {
        const workspaceId = event.actor?.activeOrganizationId;
        if (!workspaceId) {
          return;
        }
        try {
          const current = await readPluginState(ctx, workspaceId);
          await writePluginState(ctx, workspaceId, {
            ...current,
            ticketsMovedCount: current.ticketsMovedCount + 1,
          });
        } catch {
          // Never interrupt core Kanban mutations if plugin storage fails.
        }
      });
    },
  });
}
