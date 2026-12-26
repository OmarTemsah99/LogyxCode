/**
 * @jest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import {
  normalizeRole,
  resolveWorkspacePermissions,
  useWorkspacePermissions,
} from './use-workspace-permissions';

const mockUseWorkspace = jest.fn();
const mockUseSession = jest.fn();
const mockUseQuery = jest.fn();
const mockUseWorkspaceMode = jest.fn();

jest.mock('../components/workspace-context', () => ({
  useWorkspace: () => mockUseWorkspace(),
}));

jest.mock('../lib/auth-client', () => ({
  useSession: () => mockUseSession(),
}));

jest.mock('./use-workspace-mode', () => ({
  useWorkspaceMode: () => mockUseWorkspaceMode(),
}));

jest.mock('@apollo/client/react', () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
}));

describe('use-workspace-permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWorkspaceMode.mockReturnValue({
      isDesktop: false,
      isRemoteLinked: true,
      isCollaborative: true,
      serverUrl: null,
      cloudWorkspaceId: null,
      cloudUserId: null,
    });
  });

  it('normalizes valid and unknown roles accurately', () => {
    expect(normalizeRole('owner')).toBe('owner');
    expect(normalizeRole('admin')).toBe('admin');
    expect(normalizeRole('member')).toBe('member');
    expect(normalizeRole('viewer')).toBe('viewer');
    expect(normalizeRole('guest')).toBe('viewer');
    expect(normalizeRole(null)).toBeNull();
    expect(normalizeRole(undefined)).toBeNull();
  });

  it('grants full workspace capabilities including trash purge to owner', () => {
    const perms = resolveWorkspacePermissions('owner', 'u1');
    expect(perms.isOwner).toBe(true);
    expect(perms.canEditContent).toBe(true);
    expect(perms.canManageProjects).toBe(true);
    expect(perms.canManageMembers).toBe(true);
    expect(perms.canViewTrash).toBe(true);
    expect(perms.canPurgeTrash).toBe(true);
    expect(perms.canDeleteItem('u2')).toBe(true);
    expect(perms.canShareDocument('u2')).toBe(true);
  });

  it('grants admin management and trash restore but restricts permanent purge', () => {
    const perms = resolveWorkspacePermissions('admin', 'u1');
    expect(perms.isAdmin).toBe(true);
    expect(perms.canEditContent).toBe(true);
    expect(perms.canManageProjects).toBe(true);
    expect(perms.canManageMembers).toBe(true);
    expect(perms.canViewTrash).toBe(true);
    expect(perms.canPurgeTrash).toBe(false);
    expect(perms.canDeleteItem('u2')).toBe(true);
    expect(perms.canShareDocument('u2')).toBe(true);
  });

  it('allows member collaborative editing and self-authored deletion/sharing only', () => {
    const perms = resolveWorkspacePermissions('member', 'u1');
    expect(perms.isMember).toBe(true);
    expect(perms.canEditContent).toBe(true);
    expect(perms.canManageProjects).toBe(false);
    expect(perms.canManageMembers).toBe(false);
    expect(perms.canViewTrash).toBe(false);
    expect(perms.canPurgeTrash).toBe(false);
    expect(perms.canDeleteItem('u1')).toBe(true);
    expect(perms.canDeleteItem('u2')).toBe(false);
    expect(perms.canShareDocument('u1')).toBe(true);
    expect(perms.canShareDocument('u2')).toBe(false);
  });

  it('restricts viewer to read-only access across all capabilities', () => {
    const perms = resolveWorkspacePermissions('viewer', 'u1');
    expect(perms.isViewer).toBe(true);
    expect(perms.canEditContent).toBe(false);
    expect(perms.canManageProjects).toBe(false);
    expect(perms.canManageMembers).toBe(false);
    expect(perms.canViewTrash).toBe(false);
    expect(perms.canPurgeTrash).toBe(false);
    expect(perms.canDeleteItem('u1')).toBe(false);
    expect(perms.canShareDocument('u1')).toBe(false);
  });

  it('resolves role from workspaceMembers in useWorkspacePermissions hook', () => {
    mockUseWorkspace.mockReturnValue({ workspaceId: 'org-1', loading: false });
    mockUseSession.mockReturnValue({
      data: { user: { id: 'u-admin' } },
      isPending: false,
    });
    mockUseQuery.mockReturnValue({
      data: {
        workspaceMembers: [
          { id: 'm1', userId: 'u-admin', role: 'admin' },
          { id: 'm2', userId: 'u-viewer', role: 'viewer' },
        ],
      },
      loading: false,
    });

    const { result } = renderHook(() => useWorkspacePermissions());
    expect(result.current.role).toBe('admin');
    expect(result.current.isAdmin).toBe(true);
    expect(result.current.canViewTrash).toBe(true);
    expect(result.current.canPurgeTrash).toBe(false);
  });

  it('matches desktop cloudUserId against remote workspaceMembers and allows self-authored deletion for local or cloud ids', () => {
    mockUseWorkspace.mockReturnValue({ workspaceId: 'local_ws', loading: false });
    mockUseSession.mockReturnValue({
      data: { user: { id: 'local_owner' } },
      isPending: false,
    });
    mockUseWorkspaceMode.mockReturnValue({
      isDesktop: true,
      isRemoteLinked: true,
      isCollaborative: true,
      serverUrl: 'https://api.logyxcode.dev/graphql',
      cloudWorkspaceId: 'cloud_ws_1',
      cloudUserId: 'cloud_u_member',
    });
    mockUseQuery.mockReturnValue({
      data: {
        workspaceMembers: [
          { id: 'm1', userId: 'cloud_u_owner', role: 'owner' },
          { id: 'm2', userId: 'cloud_u_member', role: 'member' },
        ],
      },
      loading: false,
    });

    const { result } = renderHook(() => useWorkspacePermissions());
    expect(result.current.role).toBe('member');
    expect(result.current.isMember).toBe(true);
    expect(result.current.canDeleteItem('cloud_u_member')).toBe(true);
    expect(result.current.canDeleteItem('local_owner')).toBe(true);
    expect(result.current.canDeleteItem('cloud_u_owner')).toBe(false);
  });
});
