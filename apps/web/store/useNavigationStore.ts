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

/**
 * useNavigationStore manages the global navigation state, including the active
 * workspace, project, and document-specific contexts.
 * 
 * It uses Zustand's persist middleware to keep the navigation state synchronized
 * with localStorage across page reloads.
 */
interface NavigationState {
  /** The currently selected workspace ID across the entire app. */
  activeWorkspaceId: string | null;
  /** Maps workspace IDs to their last-active project ID. */
  workspaceContexts: Record<string, WorkspaceContext>;
  /** Maps project IDs to their editor-level context (active/split documents). */
  projectContexts: Record<string, ProjectContext>;

  // Actions
  /** Sets the globally active workspace. */
  setActiveWorkspace: (workspaceId: string) => void;
  /** Sets the active project for a specific workspace. */
  setActiveProject: (workspaceId: string, projectId: string) => void;
  /** Updates the editor context (active documents, attachments) for a project. */
  setProjectContext: (
    projectId: string,
    context: Partial<ProjectContext>,
  ) => void;
  /** Clears navigation context for a specific project. */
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
