import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { PrismaService } from '../prisma.service.js';
import { SearchResult } from './entities/search-result.entity.js';
import {
  WorkspaceContextType,
  ActiveWorkspace,
  RecentItem,
  PinnedItem,
} from './entities/workspace-context.entity.js';
import { ResolvedResource } from './entities/resolved-resource.entity.js';

const CUID_RE = /^c[a-z0-9]{24,}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BETTER_AUTH_ID_RE = /^[A-Za-z0-9]{24,}$/;

function looksLikeId(value: string): boolean {
  return (
    CUID_RE.test(value) || UUID_RE.test(value) || BETTER_AUTH_ID_RE.test(value)
  );
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  private excerpt(
    text: string | null | undefined,
    query: string,
    len = 120,
  ): string {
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

  async getUserOrgIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.member.findMany({
      where: { userId },
      select: { organizationId: true },
    });
    return memberships.map((m) => m.organizationId);
  }

  async searchWorkspace(
    userId: string,
    query: string,
    workspaceId?: string,
    type?: string,
    limit?: number,
  ): Promise<SearchResult[]> {
    const maxResults = limit ?? 20;
    const orgIds = await this.getUserOrgIds(userId);

    if (workspaceId) {
      if (!orgIds.includes(workspaceId)) {
        throw new GraphQLError(
          'Unauthorized: You are not a member of this workspace',
          {
            extensions: { code: 'UNAUTHORIZED' },
          },
        );
      }
    }

    const targetOrgIds = workspaceId ? [workspaceId] : orgIds;

    if (targetOrgIds.length === 0) {
      return [];
    }

    const orgFilter = { organizationId: { in: targetOrgIds } };
    const queryLower = query.toLowerCase();
    const results: SearchResult[] = [];

    // --- Projects ---
    if (!type || type === 'project') {
      const projects = await this.prisma.project.findMany({
        where: {
          ...orgFilter,
          name: { contains: query, mode: 'insensitive' },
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
    if (!type || type === 'folder') {
      const folders = await this.prisma.folder.findMany({
        where: {
          project: orgFilter,
          name: { contains: query, mode: 'insensitive' },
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
    if (!type || type === 'document') {
      const docs = await this.prisma.document.findMany({
        where: {
          project: orgFilter,
          deletedAt: null,
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { rawContent: { contains: query, mode: 'insensitive' } },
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
            : this.excerpt(d.rawContent, query),
          projectId: d.projectId,
          updatedAt: d.updatedAt.toISOString(),
        });
      }
    }

    // --- Tickets ---
    if (!type || type === 'ticket') {
      const tickets = await this.prisma.kanbanTicket.findMany({
        where: {
          project: orgFilter,
          OR: [{ title: { contains: query, mode: 'insensitive' } }],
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
    if (!type || type === 'fokera') {
      const fokeras = await this.prisma.fokera.findMany({
        where: {
          thoughtsBoard: {
            project: orgFilter,
          },
          name: { contains: query, mode: 'insensitive' },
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
    results.sort((a, b) =>
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
    );
    return results.slice(0, maxResults);
  }

  async resolveResource(
    userId: string,
    hint: string,
    type: string,
    projectId?: string,
    workspaceId?: string,
  ): Promise<ResolvedResource | null> {
    const userOrgIds = await this.getUserOrgIds(userId);

    if (workspaceId && !userOrgIds.includes(workspaceId)) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    const targetOrgIds = workspaceId ? [workspaceId] : userOrgIds;

    if (targetOrgIds.length === 0) {
      return null;
    }

    if (type === 'workspace') {
      if (looksLikeId(hint)) {
        if (!targetOrgIds.includes(hint)) return null;
        const org = await this.prisma.organization.findUnique({
          where: { id: hint },
          select: { id: true, name: true },
        });
        return org ? { id: org.id, name: org.name } : null;
      }
      const bySlug = await this.prisma.organization.findFirst({
        where: {
          id: { in: targetOrgIds },
          slug: { equals: hint, mode: 'insensitive' },
        },
        select: { id: true, name: true },
      });
      if (bySlug) return bySlug;

      const byName = await this.prisma.organization.findFirst({
        where: {
          id: { in: targetOrgIds },
          name: { contains: hint, mode: 'insensitive' },
        },
        select: { id: true, name: true },
      });
      return byName;
    }

    if (type === 'project') {
      if (looksLikeId(hint)) {
        const project = await this.prisma.project.findFirst({
          where: {
            id: hint,
            organizationId: { in: targetOrgIds },
            deletedAt: null,
          },
          select: { id: true, name: true },
        });
        return project;
      }
      const project = await this.prisma.project.findFirst({
        where: {
          organizationId: { in: targetOrgIds },
          name: { contains: hint, mode: 'insensitive' },
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      return project;
    }

    if (type === 'document') {
      if (looksLikeId(hint)) {
        const doc = await this.prisma.document.findFirst({
          where: {
            id: hint,
            project: { organizationId: { in: targetOrgIds } },
            deletedAt: null,
          },
          select: { id: true, name: true },
        });
        return doc;
      }
      const doc = await this.prisma.document.findFirst({
        where: {
          project: { organizationId: { in: targetOrgIds } },
          ...(projectId ? { projectId } : {}),
          name: { contains: hint, mode: 'insensitive' },
          deletedAt: null,
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, name: true },
      });
      return doc;
    }

    if (type === 'ticket') {
      if (looksLikeId(hint)) {
        const ticket = await this.prisma.kanbanTicket.findFirst({
          where: {
            id: hint,
            project: { organizationId: { in: targetOrgIds } },
          },
          select: { id: true, title: true },
        });
        return ticket ? { id: ticket.id, name: ticket.title } : null;
      }
      const ticket = await this.prisma.kanbanTicket.findFirst({
        where: {
          project: { organizationId: { in: targetOrgIds } },
          ...(projectId ? { projectId } : {}),
          title: { contains: hint, mode: 'insensitive' },
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, title: true },
      });
      return ticket ? { id: ticket.id, name: ticket.title } : null;
    }

    if (type === 'folder') {
      if (looksLikeId(hint)) {
        const folder = await this.prisma.folder.findFirst({
          where: {
            id: hint,
            project: { organizationId: { in: targetOrgIds } },
            deletedAt: null,
          },
          select: { id: true, name: true },
        });
        return folder;
      }
      const folder = await this.prisma.folder.findFirst({
        where: {
          project: { organizationId: { in: targetOrgIds } },
          ...(projectId ? { projectId } : {}),
          name: { contains: hint, mode: 'insensitive' },
          deletedAt: null,
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, name: true },
      });
      return folder;
    }

    return null;
  }

  async buildWorkspaceContext(userId: string): Promise<WorkspaceContextType> {
    const latestSession = await this.prisma.session.findFirst({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { activeOrganizationId: true },
    });

    let activeWorkspace: ActiveWorkspace | null = null;

    if (latestSession?.activeOrganizationId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: latestSession.activeOrganizationId },
        select: { id: true, name: true, slug: true },
      });
      if (org) {
        activeWorkspace = { id: org.id, name: org.name, slug: org.slug };
      }
    }

    if (!activeWorkspace) {
      const firstMembership = await this.prisma.member.findFirst({
        where: { userId },
        // PERF: Replaced `include` with `select` to prevent overfetching Member fields.
        select: {
          organization: { select: { id: true, name: true, slug: true } },
        },
      });
      if (firstMembership?.organization) {
        const org = firstMembership.organization;
        activeWorkspace = { id: org.id, name: org.name, slug: org.slug };
      }
    }

    const orgIds = await this.getUserOrgIds(userId);

    const recentDocs = await this.prisma.document.findMany({
      where: {
        project: { organizationId: { in: orgIds } },
        deletedAt: null,
        OR: [{ authorId: userId }, { updatedBy: userId }],
      },
      orderBy: { updatedAt: 'desc' },
      take: 10,
      select: { id: true, name: true, updatedAt: true },
    });

    const recentTickets = await this.prisma.kanbanTicket.findMany({
      where: {
        project: { organizationId: { in: orgIds } },
        OR: [{ authorId: userId }, { assignees: { some: { userId } } }],
      },
      orderBy: { updatedAt: 'desc' },
      take: 10,
      select: { id: true, title: true, updatedAt: true },
    });

    const recent: RecentItem[] = [
      ...recentDocs.map((d) => ({
        id: d.id,
        type: 'document',
        title: d.name,
        updatedAt: d.updatedAt.toISOString(),
      })),
      ...recentTickets.map((t) => ({
        id: t.id,
        type: 'ticket',
        title: t.title,
        updatedAt: t.updatedAt.toISOString(),
      })),
    ]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 15);

    const bookmarks = await this.prisma.bookmark.findMany({
      where: { userId },
      // PERF: Replaced `include` with `select` to prevent overfetching Bookmark fields.
      select: {
        document: { select: { id: true, name: true, deletedAt: true } },
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
    });

    const pinned: PinnedItem[] = bookmarks
      .filter((b) => b.document.deletedAt === null)
      .map((b) => ({
        id: b.document.id,
        type: 'document',
        title: b.document.name,
      }));

    return { active_workspace: activeWorkspace, recent, pinned };
  }
}
