import { prisma } from './prisma.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ResolvedResource {
  id: string;
  type: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
  title: string;
}

export interface WorkspaceContext {
  active_workspace: { id: string; name: string; slug: string } | null;
  recent: Array<{
    id: string;
    type: 'document' | 'ticket';
    title: string;
    updatedAt: string;
  }>;
  pinned: Array<{ id: string; type: 'document'; title: string }>;
}

// ---------------------------------------------------------------------------
// CUID / UUID heuristic — used to decide whether to resolve or pass through
// ---------------------------------------------------------------------------

const CUID_RE = /^c[a-z0-9]{24,}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Better Auth IDs are 32-char alphanumeric strings */
const BETTER_AUTH_ID_RE = /^[A-Za-z0-9]{24,}$/;

/**
 * Returns true when the string looks like a database-generated identifier
 * (CUID, UUID, or Better Auth 32-char ID) — meaning it should NOT be resolved.
 */
export function looksLikeId(value: string): boolean {
  return CUID_RE.test(value) || UUID_RE.test(value) || BETTER_AUTH_ID_RE.test(value);
}

// ---------------------------------------------------------------------------
// Organization scope — ensures all lookups are bounded to the user's orgs
// ---------------------------------------------------------------------------

async function getUserOrgIds(userId: string): Promise<string[]> {
  const memberships = await prisma.member.findMany({
    where: { userId },
    select: { organizationId: true },
  });
  return memberships.map((m) => m.organizationId);
}

// ---------------------------------------------------------------------------
// Individual resolvers
// ---------------------------------------------------------------------------

export async function resolveWorkspace(
  hint: string,
  userId: string,
): Promise<{ id: string; name: string; slug: string } | null> {
  if (looksLikeId(hint)) {
    const org = await prisma.organization.findUnique({
      where: { id: hint },
      select: { id: true, name: true, slug: true },
    });
    return org;
  }

  const orgIds = await getUserOrgIds(userId);

  // Try slug match first (exact), then name (case-insensitive contains)
  const bySlug = await prisma.organization.findFirst({
    where: { id: { in: orgIds }, slug: { equals: hint, mode: 'insensitive' } },
    select: { id: true, name: true, slug: true },
  });
  if (bySlug) return bySlug;

  const byName = await prisma.organization.findFirst({
    where: {
      id: { in: orgIds },
      name: { contains: hint, mode: 'insensitive' },
    },
    select: { id: true, name: true, slug: true },
  });
  return byName;
}

export async function resolveProject(
  hint: string,
  userId: string,
  workspaceId?: string,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    const project = await prisma.project.findFirst({
      where: { id: hint, deletedAt: null },
      select: { id: true, name: true },
    });
    return project;
  }

  const orgIds = workspaceId
    ? [workspaceId]
    : await getUserOrgIds(userId);

  const project = await prisma.project.findFirst({
    where: {
      organizationId: { in: orgIds },
      name: { contains: hint, mode: 'insensitive' },
      deletedAt: null,
    },
    select: { id: true, name: true },
  });
  return project;
}

export async function resolveDocument(
  hint: string,
  userId: string,
  projectId?: string,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    const doc = await prisma.document.findFirst({
      where: { id: hint, deletedAt: null },
      select: { id: true, name: true },
    });
    return doc;
  }

  const orgIds = await getUserOrgIds(userId);
  const orgFilter = { project: { organizationId: { in: orgIds } } };

  const doc = await prisma.document.findFirst({
    where: {
      ...orgFilter,
      ...(projectId ? { projectId } : {}),
      name: { contains: hint, mode: 'insensitive' },
      deletedAt: null,
    },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, name: true },
  });
  return doc;
}

export async function resolveTicket(
  hint: string,
  userId: string,
  projectId?: string,
): Promise<{ id: string; title: string } | null> {
  if (looksLikeId(hint)) {
    const ticket = await prisma.kanbanTicket.findFirst({
      where: { id: hint },
      select: { id: true, title: true },
    });
    return ticket;
  }

  const orgIds = await getUserOrgIds(userId);
  const orgFilter = { project: { organizationId: { in: orgIds } } };

  const ticket = await prisma.kanbanTicket.findFirst({
    where: {
      ...orgFilter,
      ...(projectId ? { projectId } : {}),
      title: { contains: hint, mode: 'insensitive' },
    },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, title: true },
  });
  return ticket;
}

export async function resolveFolder(
  hint: string,
  userId: string,
  projectId?: string,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    const folder = await prisma.folder.findFirst({
      where: { id: hint, deletedAt: null },
      select: { id: true, name: true },
    });
    return folder;
  }

  const orgIds = await getUserOrgIds(userId);
  const orgFilter = { project: { organizationId: { in: orgIds } } };

  const folder = await prisma.folder.findFirst({
    where: {
      ...orgFilter,
      ...(projectId ? { projectId } : {}),
      name: { contains: hint, mode: 'insensitive' },
      deletedAt: null,
    },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, name: true },
  });
  return folder;
}

// ---------------------------------------------------------------------------
// Context builder — returns the session context map
// ---------------------------------------------------------------------------

export async function buildWorkspaceContext(
  userId: string,
): Promise<WorkspaceContext> {
  // 1. Determine active workspace
  const latestSession = await prisma.session.findFirst({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    select: { activeOrganizationId: true },
  });

  let activeWorkspace: WorkspaceContext['active_workspace'] = null;

  if (latestSession?.activeOrganizationId) {
    const org = await prisma.organization.findUnique({
      where: { id: latestSession.activeOrganizationId },
      select: { id: true, name: true, slug: true },
    });
    activeWorkspace = org;
  }

  // Fallback: use first membership
  if (!activeWorkspace) {
    const firstMembership = await prisma.member.findFirst({
      where: { userId },
      include: {
        organization: { select: { id: true, name: true, slug: true } },
      },
    });
    activeWorkspace = firstMembership?.organization ?? null;
  }

  const orgIds = await getUserOrgIds(userId);

  // 2. Recent documents — last 10 updated by this user
  const recentDocs = await prisma.document.findMany({
    where: {
      project: { organizationId: { in: orgIds } },
      deletedAt: null,
      OR: [{ authorId: userId }, { updatedBy: userId }],
    },
    orderBy: { updatedAt: 'desc' },
    take: 10,
    select: { id: true, name: true, updatedAt: true },
  });

  // 3. Recent tickets — last 10 touched by this user
  const recentTickets = await prisma.kanbanTicket.findMany({
    where: {
      project: { organizationId: { in: orgIds } },
      OR: [
        { authorId: userId },
        { assignees: { some: { userId } } },
      ],
    },
    orderBy: { updatedAt: 'desc' },
    take: 10,
    select: { id: true, title: true, updatedAt: true },
  });

  const recent: WorkspaceContext['recent'] = [
    ...recentDocs.map((d) => ({
      id: d.id,
      type: 'document' as const,
      title: d.name,
      updatedAt: d.updatedAt.toISOString(),
    })),
    ...recentTickets.map((t) => ({
      id: t.id,
      type: 'ticket' as const,
      title: t.title,
      updatedAt: t.updatedAt.toISOString(),
    })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 15);

  // 4. Pinned (bookmarked) documents
  const bookmarks = await prisma.bookmark.findMany({
    where: { userId },
    include: {
      document: { select: { id: true, name: true, deletedAt: true } },
    },
    take: 10,
    orderBy: { createdAt: 'desc' },
  });

  const pinned: WorkspaceContext['pinned'] = bookmarks
    .filter((b) => b.document.deletedAt === null)
    .map((b) => ({
      id: b.document.id,
      type: 'document' as const,
      title: b.document.name,
    }));

  return { active_workspace: activeWorkspace, recent, pinned };
}
