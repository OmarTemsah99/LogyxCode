import {
  defaultAc,
  defaultRoles,
} from 'better-auth/plugins/organization/access';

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

export const viewerAc = defaultAc.newRole({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ['read'],
});

export const logyxAc = defaultAc;

export const logyxOrganizationRoles = {
  ...defaultRoles,
  viewer: viewerAc,
};
