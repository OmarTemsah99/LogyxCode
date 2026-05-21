import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { type RequestContext, type VerifiedToken } from '../lib/auth.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SearchResult {
  id: string;
  type: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
  title: string;
  excerpt: string;
  projectId?: string;
  status?: string;
  priority?: string;
  updatedAt?: string;
}

type AuthenticatedContext = RequestContext & { verifiedToken?: VerifiedToken };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function excerpt(text: string | null | undefined, query: string, len = 120): string {
  if (!text) return '';
  const lower = text.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return text.slice(0, len);
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + query.length + 80);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

async function getUserOrgIds(userId: string): Promise<string[]> {
  const memberships = await prisma.member.findMany({
    where: { userId },
    select: { organizationId: true },
  });
  return memberships.map((m) => m.organizationId);
}

// ---------------------------------------------------------------------------
// Tool definition
// ---------------------------------------------------------------------------

export const searchWorkspaceTool = {
  name: 'search_workspace',
  description:
    'Search across ALL resource types in a workspace (projects, folders, documents, tickets, fokeras). ' +
    'Returns matching results with UUID, type, title, and excerpt. ' +
    'Use this instead of navigating the tree with list_workspaces → list_projects → list_documents. ' +
    'Just describe what you want and get direct results in 1 call.',
  inputSchema: {
    query: z
      .string()
      .min(1)
      .describe('Natural language search query (e.g. "auth refactor ticket", "system architecture doc")'),
    workspaceId: z
      .string()
      .optional()
      .describe('Optional workspace ID to narrow search scope. If omitted, searches all user workspaces.'),
    type: z
      .enum(['project', 'folder', 'document', 'ticket', 'fokera'])
      .optional()
      .describe('Optional filter to a specific resource type'),
    limit: z
      .number()
      .min(1)
      .max(50)
      .optional()
      .describe('Max results to return (default: 20)'),
  },
  handler: async (
    args: {
      query: string;
      workspaceId?: string;
      type?: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
      limit?: number;
    },
    extra: AuthenticatedContext,
  ) => {
    const userId = extra.verifiedToken?.userId;
    if (!userId) {
      return {
        content: [{ type: 'text', text: 'Authentication required.' }],
      };
    }

    const maxResults = args.limit ?? 20;
    const orgIds = args.workspaceId
      ? [args.workspaceId]
      : await getUserOrgIds(userId);

    if (orgIds.length === 0) {
      return {
        content: [{ type: 'text', text: 'No workspaces found for this user.' }],
      };
    }

    const orgFilter = { organizationId: { in: orgIds } };
    const queryLower = args.query.toLowerCase();
    const results: SearchResult[] = [];

    // --- Projects ---
    if (!args.type || args.type === 'project') {
      const projects = await prisma.project.findMany({
        where: {
          ...orgFilter,
          name: { contains: args.query, mode: 'insensitive' },
          deletedAt: null,
        },
        take: maxResults,
        select: { id: true, name: true, updatedAt: true },
      });
      for (const p of projects) {
        results.push({
          id: p.id,
          type: 'project',
          title: p.name,
          excerpt: p.name,
          updatedAt: p.updatedAt.toISOString(),
        });
      }
    }

    // --- Folders ---
    if (!args.type || args.type === 'folder') {
      const folders = await prisma.folder.findMany({
        where: {
          project: orgFilter,
          name: { contains: args.query, mode: 'insensitive' },
          deletedAt: null,
        },
        take: maxResults,
        select: { id: true, name: true, projectId: true, updatedAt: true },
      });
      for (const f of folders) {
        results.push({
          id: f.id,
          type: 'folder',
          title: f.name,
          excerpt: f.name,
          projectId: f.projectId,
          updatedAt: f.updatedAt.toISOString(),
        });
      }
    }

    // --- Documents ---
    if (!args.type || args.type === 'document') {
      const docs = await prisma.document.findMany({
        where: {
          project: orgFilter,
          deletedAt: null,
          OR: [
            { name: { contains: args.query, mode: 'insensitive' } },
            { rawContent: { contains: args.query, mode: 'insensitive' } },
          ],
        },
        take: maxResults,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          rawContent: true,
          projectId: true,
          updatedAt: true,
        },
      });
      for (const d of docs) {
        results.push({
          id: d.id,
          type: 'document',
          title: d.name,
          excerpt: d.name.toLowerCase().includes(queryLower)
            ? d.name
            : excerpt(d.rawContent, args.query),
          projectId: d.projectId,
          updatedAt: d.updatedAt.toISOString(),
        });
      }
    }

    // --- Tickets ---
    if (!args.type || args.type === 'ticket') {
      const tickets = await prisma.kanbanTicket.findMany({
        where: {
          project: orgFilter,
          OR: [
            { title: { contains: args.query, mode: 'insensitive' } },
          ],
        },
        take: maxResults,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          projectId: true,
          updatedAt: true,
        },
      });
      for (const t of tickets) {
        results.push({
          id: t.id,
          type: 'ticket',
          title: t.title,
          excerpt: `[${t.status}] [${t.priority}] ${t.title}`,
          projectId: t.projectId,
          status: t.status,
          priority: t.priority,
          updatedAt: t.updatedAt.toISOString(),
        });
      }
    }

    // --- Fokeras ---
    if (!args.type || args.type === 'fokera') {
      const fokeras = await prisma.fokera.findMany({
        where: {
          thoughtsBoard: {
            project: orgFilter,
          },
          name: { contains: args.query, mode: 'insensitive' },
        },
        take: maxResults,
        select: {
          id: true,
          name: true,
          thoughtsBoard: { select: { projectId: true } },
          updatedAt: true,
        },
      });
      for (const f of fokeras) {
        results.push({
          id: f.id,
          type: 'fokera',
          title: f.name ?? '(untitled fokera)',
          excerpt: f.name ?? '',
          projectId: f.thoughtsBoard.projectId ?? undefined,
          updatedAt: f.updatedAt.toISOString(),
        });
      }
    }

    // Sort all results by updatedAt descending, then trim
    results.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    const trimmed = results.slice(0, maxResults);

    const text =
      trimmed.length > 0
        ? JSON.stringify(trimmed, null, 2)
        : `No results found for "${args.query}".`;

    return {
      content: [{ type: 'text', text }],
    };
  },
};
