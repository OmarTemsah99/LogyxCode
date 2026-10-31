import { useNavigationStore } from './useNavigationStore';

describe('useNavigationStore', () => {
  beforeEach(() => {
    useNavigationStore.setState({
      activeWorkspaceId: null,
      workspaceContexts: {},
      projectContexts: {},
    });
  });

  it('should have correct initial state', () => {
    const state = useNavigationStore.getState();
    expect(state.activeWorkspaceId).toBeNull();
    expect(state.workspaceContexts).toEqual({});
    expect(state.projectContexts).toEqual({});
  });

  it('should set active workspace id', () => {
    useNavigationStore.getState().setActiveWorkspace('ws-1');
    expect(useNavigationStore.getState().activeWorkspaceId).toBe('ws-1');
  });

  it('should set active project for a workspace', () => {
    useNavigationStore.getState().setActiveProject('ws-1', 'proj-1');
    expect(useNavigationStore.getState().workspaceContexts['ws-1']).toEqual({
      activeProjectId: 'proj-1',
    });

    // Should preserve other workspaces
    useNavigationStore.getState().setActiveProject('ws-2', 'proj-2');
    expect(useNavigationStore.getState().workspaceContexts['ws-1']).toEqual({
      activeProjectId: 'proj-1',
    });
    expect(useNavigationStore.getState().workspaceContexts['ws-2']).toEqual({
      activeProjectId: 'proj-2',
    });
  });

  it('should set and merge project context', () => {
    useNavigationStore.getState().setProjectContext('proj-1', {
      activeDocumentId: 'doc-1',
    });

    expect(useNavigationStore.getState().projectContexts['proj-1']).toEqual({
      activeDocumentId: 'doc-1',
    });

    // Merge additional context without overwriting activeDocumentId
    useNavigationStore.getState().setProjectContext('proj-1', {
      splitDocumentId: 'doc-2',
      activeAttachmentId: 'att-1',
    });

    expect(useNavigationStore.getState().projectContexts['proj-1']).toEqual({
      activeDocumentId: 'doc-1',
      splitDocumentId: 'doc-2',
      activeAttachmentId: 'att-1',
    });
  });

  it('should clear project context for a specific project', () => {
    useNavigationStore.getState().setProjectContext('proj-1', {
      activeDocumentId: 'doc-1',
    });
    useNavigationStore.getState().setProjectContext('proj-2', {
      activeDocumentId: 'doc-2',
    });

    useNavigationStore.getState().clearProjectContext('proj-1');

    expect(useNavigationStore.getState().projectContexts['proj-1']).toBeUndefined();
    expect(useNavigationStore.getState().projectContexts['proj-2']).toEqual({
      activeDocumentId: 'doc-2',
    });
  });

  it('should handle clearing a non-existent project context gracefully', () => {
    useNavigationStore.getState().setProjectContext('proj-1', {
      activeDocumentId: 'doc-1',
    });

    expect(() => {
      useNavigationStore.getState().clearProjectContext('non-existent');
    }).not.toThrow();

    expect(useNavigationStore.getState().projectContexts['proj-1']).toEqual({
      activeDocumentId: 'doc-1',
    });
  });
});
