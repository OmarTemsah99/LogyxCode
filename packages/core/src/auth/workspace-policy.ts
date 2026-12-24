import type { ActorContext } from './actor-context.js';
import type { DocumentEntity, ProjectSummary } from '../domain/entities.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../errors/domain-errors.js';
import type {
  MembershipReadPort,
  ProjectReadPort,
} from '../ports/workspace-read.port.js';
import type { DocumentRepository } from '../ports/document.repository.js';

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

export const ROLE_HIERARCHY: Readonly<Record<WorkspaceRole, number>> = {
  owner: 4,
  admin: 3,
  member: 2,
  viewer: 1,
};

export function isWorkspaceRole(
  role: string | null | undefined,
): role is WorkspaceRole {
  return (
    role === 'owner' ||
    role === 'admin' ||
    role === 'member' ||
    role === 'viewer'
  );
}

export function normalizeWorkspaceRole(
  role: string | null | undefined,
): WorkspaceRole {
  if (role === undefined || role === null || role === '') {
    return 'member';
  }
  if (isWorkspaceRole(role)) {
    return role;
  }
  return 'viewer';
}

export function hasMinimumRole(
  actualRole: string | null | undefined,
  requiredRole: WorkspaceRole,
): boolean {
  const normalized = normalizeWorkspaceRole(actualRole);
  return ROLE_HIERARCHY[normalized] >= ROLE_HIERARCHY[requiredRole];
}

export function canAuthorOrAdminAct(
  actualRole: string | null | undefined,
  userId: string,
  authorId: string | null | undefined,
): boolean {
  if (hasMinimumRole(actualRole, 'admin')) {
    return true;
  }
  if (
    normalizeWorkspaceRole(actualRole) === 'member' &&
    Boolean(authorId) &&
    authorId === userId
  ) {
    return true;
  }
  return false;
}

export async function assertWorkspaceRole(
  memberships: MembershipReadPort,
  organizationId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
  options?: { unauthorizedOnMissing?: boolean; forbiddenMessage?: string },
): Promise<WorkspaceRole> {
  if (actor.readOnly && minRole !== 'viewer') {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }

  const member = await memberships.findMember(organizationId, actor.userId);
  if (!member) {
    const message = 'Unauthorized: You are not a member of this workspace';
    if (options?.unauthorizedOnMissing === false) {
      throw new ForbiddenError(message);
    }
    throw new UnauthorizedError(message);
  }

  if (!hasMinimumRole(member.role, minRole)) {
    throw new ForbiddenError(
      options?.forbiddenMessage ??
        `Forbidden: Requires at least '${minRole}' role in this workspace`,
    );
  }

  return normalizeWorkspaceRole(member.role);
}

export async function assertProjectAccess(
  projects: ProjectReadPort,
  memberships: MembershipReadPort,
  projectId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
  options?: { forbiddenMessage?: string; unauthorizedOnMissing?: boolean },
): Promise<{ project: ProjectSummary; role: WorkspaceRole }> {
  const project = await projects.findById(projectId);
  if (!project) {
    throw new NotFoundError('Project not found');
  }

  const role = await assertWorkspaceRole(
    memberships,
    project.organizationId,
    actor,
    minRole,
    options,
  );
  return { project, role };
}

export interface DocumentAccessResult {
  document: DocumentEntity;
  project: ProjectSummary;
  role: WorkspaceRole;
}

export async function assertDocumentAccess(
  documents: DocumentRepository,
  projects: ProjectReadPort,
  memberships: MembershipReadPort,
  documentId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
  options?: { includeDeleted?: boolean; forbiddenMessage?: string },
): Promise<DocumentAccessResult> {
  const document = await documents.findById(documentId, {
    includeDeleted: options?.includeDeleted ?? true,
  });
  if (!document) {
    throw new NotFoundError('Document not found');
  }

  const { project, role } = await assertProjectAccess(
    projects,
    memberships,
    document.projectId,
    actor,
    minRole,
    { forbiddenMessage: options?.forbiddenMessage },
  );
  return { document, project, role };
}
