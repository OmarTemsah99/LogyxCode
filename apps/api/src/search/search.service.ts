import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma8Service } from '../prisma8.service.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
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

function toIsoDateString(
  val: string | number | Date | null | undefined,
): string {
  if (!val) return new Date().toISOString();
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma8: Prisma8Service) {}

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
    const memberships = await this.prisma8.orm.public.Member.where({
      userId,
    }).all();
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

    if (workspaceId && !orgIds.includes(workspaceId)) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }

    const targetOrgIds = workspaceId ? [workspaceId] : orgIds;
    if (targetOrgIds.length === 0) {
      return [];
    }

    const queryLower = query.toLowerCase();
    const results: SearchResult[] = [];

    type ProjectRef = { organizationId?: string | null };
    type FolderSearchRow = {
      id: string;
      name: string;
      projectId: string;
      updatedAt?: string | Date | null;
      project?: ProjectRef | null;
    };
    type DocumentSearchRow = {
      id: string;
      name: string;
      rawContent?: string | null;
      projectId?: string;
      updatedAt?: string | Date | null;
      project?: ProjectRef | null;
    };
    type TicketSearchRow = {
      id: string;
      title: string;
      status: string;
      priority: string;
      projectId: string;
      updatedAt?: string | Date | null;
      project?: ProjectRef | null;
    };
    type FokeraSearchRow = {
      id: string;
      name?: string | null;
      updatedAt?: string | Date | null;
      thoughtsBoard?: { projectId?: string | null } | null;
    };

    // Projects
    if (!type || type === 'project') {
      const projects = await this.prisma8.orm.public.Project.where((p) =>
        and(
          p.name.ilike(`%${query}%`),
          p.deletedAt.isNull(),
          p.organizationId.in(targetOrgIds),
        ),
      )
        .limit(maxResults)
        .all();

      for (const p of projects) {
        if (!p.organizationId || targetOrgIds.includes(p.organizationId)) {
          results.push({
            id: p.id,
            type: 'project',
            title: p.name,
            excerpt: p.name,
            updatedAt: toIsoDateString(p.updatedAt),
          });
        }
      }
    }

    // Folders
    if (!type || type === 'folder') {
      const folders = (await (
        this.prisma8.orm.public.Folder.where((f) =>
          and(
            f.name.ilike(`%${query}%`),
            f.deletedAt.isNull(),
            f.project.some((p) => p.organizationId.in(targetOrgIds)),
          ),
        ) as unknown as {
          include: (rel: 'project') => {
            limit: (n: number) => { all: () => Promise<FolderSearchRow[]> };
          };
        }
      )
        .include('project')
        .limit(maxResults)
        .all()) || [];

      for (const f of folders) {
        if (
          !f.project ||
          targetOrgIds.includes(f.project.organizationId as string)
        ) {
          results.push({
            id: f.id,
            type: 'folder',
            title: f.name,
            excerpt: f.name,
            projectId: f.projectId,
            updatedAt: toIsoDateString(f.updatedAt),
          });
        }
      }
    }

    // Documents
    if (!type || type === 'document') {
      const docs = (await (
        this.prisma8.orm.public.Document.where((d) =>
          and(
            d.deletedAt.isNull(),
            or(d.name.ilike(`%${query}%`), d.rawContent.ilike(`%${query}%`)),
            d.project.some((p) => p.organizationId.in(targetOrgIds)),
          ),
        ) as unknown as {
          include: (rel: 'project') => {
            orderBy: (
              fn: (d: { updatedAt: { desc: () => unknown } }) => unknown,
            ) => {
              limit: (n: number) => { all: () => Promise<DocumentSearchRow[]> };
            };
          };
        }
      )
        .include('project')
        .orderBy((d) => d.updatedAt.desc())
        .limit(maxResults)
        .all()) || [];

      for (const d of docs) {
        if (
          !d.project ||
          targetOrgIds.includes(d.project.organizationId as string)
        ) {
          results.push({
            id: d.id,
            type: 'document',
            title: d.name,
            excerpt: d.name.toLowerCase().includes(queryLower)
              ? d.name
              : this.excerpt(d.rawContent, query),
            projectId: d.projectId,
            updatedAt: toIsoDateString(d.updatedAt),
          });
        }
      }
    }

    // Tickets
    if (!type || type === 'ticket') {
      const tickets = (await (
        this.prisma8.orm.public.KanbanTicket.where((t) =>
          and(
            t.title.ilike(`%${query}%`),
            t.project.some((p) => p.organizationId.in(targetOrgIds)),
          ),
        ) as unknown as {
          include: (rel: 'project') => {
            orderBy: (
              fn: (t: { updatedAt: { desc: () => unknown } }) => unknown,
            ) => {
              limit: (n: number) => { all: () => Promise<TicketSearchRow[]> };
            };
          };
        }
      )
        .include('project')
        .orderBy((t) => t.updatedAt.desc())
        .limit(maxResults)
        .all()) || [];

      for (const t of tickets) {
        if (
          !t.project ||
          targetOrgIds.includes(t.project.organizationId as string)
        ) {
          results.push({
            id: t.id,
            type: 'ticket',
            title: t.title,
            excerpt: `[${t.status}] [${t.priority}] ${t.title}`,
            projectId: t.projectId,
            status: t.status,
            priority: t.priority,
            updatedAt: toIsoDateString(t.updatedAt),
          });
        }
      }
    }

    // Fokeras
    if (!type || type === 'fokera') {
      const fokeras = (await (
        this.prisma8.orm.public.Fokera.where((f) =>
          and(
            f.name.ilike(`%${query}%`),
            f.thoughtsBoard.some((tb) =>
              tb.project.some((p) => p.organizationId.in(targetOrgIds)),
            ),
          ),
        ) as unknown as {
          include: (rel: 'thoughtsBoard') => {
            limit: (n: number) => { all: () => Promise<FokeraSearchRow[]> };
          };
        }
      )
        .include('thoughtsBoard')
        .limit(maxResults)
        .all()) || [];

      for (const f of fokeras) {
        results.push({
          id: f.id,
          type: 'fokera',
          title: f.name ?? '(untitled fokera)',
          excerpt: f.name ?? '',
          projectId: f.thoughtsBoard?.projectId ?? undefined,
          updatedAt: toIsoDateString(f.updatedAt),
        });
      }
    }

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
        const org = await this.prisma8.orm.public.Organization.first({
          id: hint,
        });
        return org ? { id: org.id, name: org.name } : null;
      }
      const bySlug = await this.prisma8.orm.public.Organization.where(
        (o) => and(o.id.in(targetOrgIds), o.slug.ilike(hint)),
      ).first();
      if (bySlug) return { id: bySlug.id, name: bySlug.name };

      const byName = await this.prisma8.orm.public.Organization.where(
        (o) => and(o.id.in(targetOrgIds), o.name.ilike(`%${hint}%`)),
      ).first();
      return byName ? { id: byName.id, name: byName.name } : null;
    }

    if (type === 'project') {
      if (looksLikeId(hint)) {
        const project = await this.prisma8.orm.public.Project.where((p) =>
          and(
            p.id.eq(hint),
            p.organizationId.in(targetOrgIds),
            p.deletedAt.isNull(),
          ),
        ).first();
        return project ? { id: project.id, name: project.name } : null;
      }
      const project = await this.prisma8.orm.public.Project.where((p) =>
        and(
          p.organizationId.in(targetOrgIds),
          p.name.ilike(`%${hint}%`),
          p.deletedAt.isNull(),
        ),
      ).first();
      return project ? { id: project.id, name: project.name } : null;
    }

    if (type === 'document') {
      if (looksLikeId(hint)) {
        const doc: any = await (
          this.prisma8.orm.public.Document.where((d) =>
            and(d.id.eq(hint), d.deletedAt.isNull()),
          ) as any
        )
          .include('project')
          .first();
        if (
          doc &&
          (!doc.project ||
            targetOrgIds.includes(doc.project.organizationId as string))
        ) {
          return { id: doc.id, name: doc.name };
        }
        return null;
      }
      const docs: any[] = await (
        this.prisma8.orm.public.Document.where((d) =>
          and(d.name.ilike(`%${hint}%`), d.deletedAt.isNull()),
        ) as any
      )
        .include('project')
        .orderBy((d: any) => d.updatedAt.desc())
        .all();
      const match = docs.find(
        (d: any) =>
          (!d.project ||
            targetOrgIds.includes(d.project.organizationId as string)) &&
          (!projectId || d.projectId === projectId),
      );
      return match ? { id: match.id, name: match.name } : null;
    }

    if (type === 'ticket') {
      if (looksLikeId(hint)) {
        const ticket: any = await (
          this.prisma8.orm.public.KanbanTicket.where({ id: hint }) as any
        )
          .include('project')
          .first();
        if (
          ticket &&
          (!ticket.project ||
            targetOrgIds.includes(ticket.project.organizationId as string))
        ) {
          return { id: ticket.id, name: ticket.title };
        }
        return null;
      }
      const tickets: any[] = await (
        this.prisma8.orm.public.KanbanTicket.where((t) =>
          t.title.ilike(`%${hint}%`),
        ) as any
      )
        .include('project')
        .orderBy((t: any) => t.updatedAt.desc())
        .all();
      const match = tickets.find(
        (t: any) =>
          (!t.project ||
            targetOrgIds.includes(t.project.organizationId as string)) &&
          (!projectId || t.projectId === projectId),
      );
      return match ? { id: match.id, name: match.title } : null;
    }

    if (type === 'folder') {
      if (looksLikeId(hint)) {
        const folder: any = await (
          this.prisma8.orm.public.Folder.where((f) =>
            and(f.id.eq(hint), f.deletedAt.isNull()),
          ) as any
        )
          .include('project')
          .first();
        if (
          folder &&
          (!folder.project ||
            targetOrgIds.includes(folder.project.organizationId as string))
        ) {
          return { id: folder.id, name: folder.name };
        }
        return null;
      }
      const folders: any[] = await (
        this.prisma8.orm.public.Folder.where((f) =>
          and(f.name.ilike(`%${hint}%`), f.deletedAt.isNull()),
        ) as any
      )
        .include('project')
        .orderBy((f: any) => f.updatedAt.desc())
        .all();
      const match = folders.find(
        (f: any) =>
          (!f.project ||
            targetOrgIds.includes(f.project.organizationId as string)) &&
          (!projectId || f.projectId === projectId),
      );
      return match ? { id: match.id, name: match.name } : null;
    }

    return null;
  }

  async buildWorkspaceContext(userId: string): Promise<WorkspaceContextType> {
    const latestSession = await this.prisma8.orm.public.Session.where({
      userId,
    })
      .orderBy((s: any) => s.updatedAt.desc())
      .first();

    let activeWorkspace: ActiveWorkspace | null = null;

    if (latestSession?.activeOrganizationId) {
      const org = await this.prisma8.orm.public.Organization.first({
        id: latestSession.activeOrganizationId,
      });
      if (org) {
        activeWorkspace = { id: org.id, name: org.name, slug: org.slug };
      }
    }

    if (!activeWorkspace) {
      const firstMembership: any = await (
        this.prisma8.orm.public.Member.where({ userId }) as any
      )
        .include('organization')
        .first();
      if (firstMembership?.organization) {
        const org = firstMembership.organization;
        activeWorkspace = { id: org.id, name: org.name, slug: org.slug };
      }
    }

    const orgIds = await this.getUserOrgIds(userId);

    const recentDocs: any[] = await (
      this.prisma8.orm.public.Document.where((d) =>
        and(
          d.deletedAt.isNull(),
          or(d.authorId.eq(userId), d.updatedBy.eq(userId)),
        ),
      ) as any
    )
      .include('project')
      .orderBy((d: any) => d.updatedAt.desc())
      .limit(10)
      .all();

    const filteredDocs = recentDocs.filter(
      (d: any) =>
        !d.project || orgIds.includes(d.project.organizationId as string),
    );

    const recentTickets: any[] = await (
      this.prisma8.orm.public.KanbanTicket.where((t) =>
        t.authorId.eq(userId),
      ) as any
    )
      .include('project')
      .orderBy((t: any) => t.updatedAt.desc())
      .limit(10)
      .all();

    const filteredTickets = recentTickets.filter(
      (t: any) =>
        !t.project || orgIds.includes(t.project.organizationId as string),
    );

    const recent: RecentItem[] = [
      ...filteredDocs.map((d: any) => ({
        id: d.id,
        type: 'document',
        title: d.name,
        updatedAt: toIsoDateString(d.updatedAt as string | Date),
      })),
      ...filteredTickets.map((t: any) => ({
        id: t.id,
        type: 'ticket',
        title: t.title,
        updatedAt: toIsoDateString(t.updatedAt as string | Date),
      })),
    ]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 15);

    const bookmarks: any[] = await (
      this.prisma8.orm.public.Bookmark.where({ userId }) as any
    )
      .include('document')
      .orderBy((b: any) => b.createdAt.desc())
      .limit(10)
      .all();

    const pinned: PinnedItem[] = bookmarks
      .filter((b: any) => b.document && b.document.deletedAt === null)
      .map((b: any) => ({
        id: b.document.id,
        type: 'document',
        title: b.document.name,
      }));

    return { active_workspace: activeWorkspace, recent, pinned };
  }
}
