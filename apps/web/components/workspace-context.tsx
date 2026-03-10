'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { authClient } from '@/lib/auth-client';

interface WorkspaceContextValue {
  /** The active workspace (organization) ID. Null while loading. */
  workspaceId: string | null;
  /** Switch to a different workspace. */
  setWorkspaceId: (id: string) => void;
  /** Whether the initial workspace list is still loading. */
  loading: boolean;
  /** The user's list of organizations */
  organizations: {
    id: string;
    name: string;
    slug: string;
    logo?: string | null;
  }[];
  /** Refresh the organizations list */
  refreshOrganizations: () => Promise<void>;
}

/**
 * WorkspaceContext provides the globally active workspace (organization) for
 * the session. It handles workspace selection, persistence (via localStorage),
 * and syncs the list of user organizations from the auth client.
 */
const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspaceId: null,
  setWorkspaceId: () => {},
  loading: true,
  organizations: [],
  refreshOrganizations: async () => {},
});

const STORAGE_KEY = 'logyxcode_active_workspace';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaceId, setWorkspaceIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState<
    WorkspaceContextValue['organizations']
  >([]);

  // On mount, try to restore from localStorage, then fetch the user's
  // organizations to validate or fall back to the first one.
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const { data } = await authClient.organization.list();
        if (cancelled) return;

        const orgs = data ?? [];
        setOrganizations(orgs);

        if (orgs.length === 0) {
          setLoading(false);
          return;
        }

        const stored = localStorage.getItem(STORAGE_KEY);
        const isValid =
          stored && orgs.some((o: { id: string }) => o.id === stored);
        const firstOrgId = orgs[0]?.id ?? '';
        const activeId = isValid ? stored : firstOrgId;

        setWorkspaceIdState(activeId);
        if (!isValid) localStorage.setItem(STORAGE_KEY, activeId);
      } catch {
        // Silently fail — user might be logged out
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshOrganizations = useCallback(async () => {
    try {
      const { data } = await authClient.organization.list();
      setOrganizations(data ?? []);
    } catch (error) {
      console.error('Failed to refresh organizations', error);
    }
  }, []);

  const setWorkspaceId = useCallback((id: string) => {
    setWorkspaceIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        workspaceId,
        setWorkspaceId,
        loading,
        organizations,
        refreshOrganizations,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
