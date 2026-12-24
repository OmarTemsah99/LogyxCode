import {
  createInMemoryAdapters,
  defineRepositoryContractTests,
} from '../testing/index.js';

defineRepositoryContractTests('InMemory', async () => {
  const { state, adapters } = createInMemoryAdapters();
  return {
    repos: adapters.repos,
    unitOfWork: adapters.unitOfWork,
    async seedWorkspace({ workspaceId, projectId, folderId, userId, role = 'owner' }) {
      state.users.set(userId, { id: userId, name: 'Test User', email: 'test@logyx.dev' });
      state.members.set(`${workspaceId}:${userId}`, {
        organizationId: workspaceId,
        userId,
        role,
      });
      state.projects.set(projectId, {
        id: projectId,
        organizationId: workspaceId,
        authorId: userId,
      });
      if (folderId) {
        state.folders.set(folderId, {
          id: folderId,
          projectId,
          authorId: userId,
        });
      }
    },
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});
