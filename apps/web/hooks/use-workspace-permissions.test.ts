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

jest.mock('../components/workspace-context', () => ({
  useWorkspace: () => mockUseWorkspace(),
}));

jest.mock('../lib/auth-client', () => ({
  useSession: () => mockUseSession(),
}));

jest.mock('@apollo/client/react', () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
}));

describe('use-workspace-permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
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
});
