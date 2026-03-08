import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ProjectContext {
  activeDocumentId?: string;
  activeAttachmentId?: string;
  splitDocumentId?: string;
  splitAttachmentId?: string;
}

interface WorkspaceContext {
  activeProjectId?: string;
}

interface NavigationState {
  activeWorkspaceId: string | null;
  workspaceContexts: Record<string, WorkspaceContext>;
  projectContexts: Record<string, ProjectContext>;

  // Actions
  setActiveWorkspace: (workspaceId: string) => void;
  setActiveProject: (workspaceId: string, projectId: string) => void;
  setProjectContext: (
    projectId: string,
    context: Partial<ProjectContext>,
  ) => void;
  clearProjectContext: (projectId: string) => void;
}

export const useNavigationStore = create<NavigationState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      workspaceContexts: {},
      projectContexts: {},

      setActiveWorkspace: (workspaceId) =>
        set({ activeWorkspaceId: workspaceId }),

      setActiveProject: (workspaceId, projectId) =>
        set((state) => ({
          workspaceContexts: {
            ...state.workspaceContexts,
            [workspaceId]: { activeProjectId: projectId },
          },
        })),

      setProjectContext: (projectId, context) =>
        set((state) => ({
          projectContexts: {
            ...state.projectContexts,
            [projectId]: {
              ...state.projectContexts[projectId],
              ...context,
            },
          },
        })),

      clearProjectContext: (projectId) =>
        set((state) => {
          const newContexts = { ...state.projectContexts };
          delete newContexts[projectId];
          return { projectContexts: newContexts };
        }),
    }),
    {
      name: 'logyxcode-navigation-storage',
    },
  ),
);
