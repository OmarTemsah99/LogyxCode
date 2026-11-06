'use client';

import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useWorkspace } from '../components/workspace-context';
import { useSession } from '../lib/auth-client';
import { GetWorkspaceMembersDocument } from '../src/gql/graphql';

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface WorkspacePermissions {
  readonly role: WorkspaceRole | null;
  readonly loading: boolean;
  readonly isOwner: boolean;
  readonly isAdmin: boolean;
  readonly isMember: boolean;
  readonly isViewer: boolean;
  readonly canEditContent: boolean;
  readonly canManageProjects: boolean;
  readonly canManageMembers: boolean;
  readonly canViewTrash: boolean;
  readonly canPurgeTrash: boolean;
  readonly canDeleteItem: (authorId?: string | null) => boolean;
  readonly canShareDocument: (authorId?: string | null) => boolean;
}

export function normalizeRole(rawRole?: string | null): WorkspaceRole | null {
  if (!rawRole) return null;
  if (
    rawRole === 'owner' ||
    rawRole === 'admin' ||
    rawRole === 'member' ||
    rawRole === 'viewer'
  ) {
    return rawRole;
  }
  return 'viewer';
}

export function resolveWorkspacePermissions(
  role: WorkspaceRole | null,
  currentUserId?: string | null,
  loading = false,
): WorkspacePermissions {
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';
  const isMember = role === 'member';
  const isViewer = role === 'viewer';

  const canEditContent = isOwner || isAdmin || isMember;
  const canManageProjects = isOwner || isAdmin;
  const canManageMembers = isOwner || isAdmin;
  const canViewTrash = isOwner || isAdmin;
  const canPurgeTrash = isOwner;

  const canDeleteItem = (authorId?: string | null): boolean => {
    if (isOwner || isAdmin) return true;
    if (isMember && Boolean(currentUserId) && authorId === currentUserId) {
      return true;
    }
    return false;
  };

  const canShareDocument = (authorId?: string | null): boolean => {
    if (isOwner || isAdmin) return true;
    if (isMember && Boolean(currentUserId) && authorId === currentUserId) {
      return true;
    }
    return false;
  };

  return {
    role,
    loading,
    isOwner,
    isAdmin,
    isMember,
    isViewer,
    canEditContent,
    canManageProjects,
    canManageMembers,
    canViewTrash,
    canPurgeTrash,
    canDeleteItem,
    canShareDocument,
  };
}

export function useWorkspacePermissions(
  overrideWorkspaceId?: string | null,
): WorkspacePermissions {
  const { workspaceId: contextWorkspaceId, loading: workspaceLoading } =
    useWorkspace();
  const { data: session, isPending: sessionLoading } = useSession();

  const targetWorkspaceId =
    overrideWorkspaceId !== undefined ? overrideWorkspaceId : contextWorkspaceId;

  const { data: membersData, loading: membersLoading } = useQuery(
    GetWorkspaceMembersDocument,
    {
      variables: { workspaceId: targetWorkspaceId ?? '' },
      skip: !targetWorkspaceId,
    },
  );

  const currentUserId = session?.user?.id ?? null;

  const role = useMemo((): WorkspaceRole | null => {
    if (!currentUserId || !membersData?.workspaceMembers) return null;
    const member = membersData.workspaceMembers.find(
      (m) => m.userId === currentUserId,
    );
    return normalizeRole(member?.role);
  }, [currentUserId, membersData]);

  const loading = workspaceLoading || sessionLoading || membersLoading;

  return useMemo(
    () => resolveWorkspacePermissions(role, currentUserId, loading),
    [role, currentUserId, loading],
  );
}
