import {
  createInMemoryAdapters,
  defineRepositoryContractTests,
  defineWave2aRepositoryContractTests,
  defineWave2bRepositoryContractTests,
  defineWave2cRepositoryContractTests,
  defineWave2dRepositoryContractTests,
  definePhase3SyncContractTests,
} from '../testing/index.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');

defineRepositoryContractTests('InMemory', async () => {
  const { state, adapters } = createInMemoryAdapters(BASE_TIME);
  return {
    repos: adapters.repos,
    unitOfWork: adapters.unitOfWork,
    async seedWorkspace({ workspaceId, projectId, folderId, userId, role = 'owner' }) {
      state.users.set(userId, {
        id: userId,
        name: 'Test User',
        email: 'test@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.members.set(`${workspaceId}:${userId}`, {
        id: `mem_${workspaceId}_${userId}`,
        organizationId: workspaceId,
        userId,
        role,
        email: 'test@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.projects.set(projectId, {
        id: projectId,
        name: 'Contract Project',
        organizationId: workspaceId,
        authorId: userId,
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
      if (folderId) {
        state.folders.set(folderId, {
          id: folderId,
          name: 'Contract Folder',
          projectId,
          authorId: userId,
          parentId: null,
          createdAt: BASE_TIME,
          updatedAt: BASE_TIME,
          deletedAt: null,
        });
      }
    },
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});

defineWave2aRepositoryContractTests('InMemory', async () => {
  const { state, adapters } = createInMemoryAdapters(BASE_TIME);
  return {
    repos: adapters.repos,
    unitOfWork: adapters.unitOfWork,
    async seedOrganizationsAndMembers({
      userId,
      otherUserId,
      orgAId,
      orgBId,
      orgACreatedAt,
      orgBCreatedAt,
      memberACreatedAt,
      memberBCreatedAt,
      otherMemberCreatedAt,
    }) {
      state.users.set(userId, {
        id: userId,
        name: 'Primary User',
        email: 'primary@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: orgACreatedAt,
        updatedAt: orgACreatedAt,
      });
      state.users.set(otherUserId, {
        id: otherUserId,
        name: 'Secondary User',
        email: 'secondary@logyx.dev',
        emailVerified: false,
        image: null,
        settings: null,
        createdAt: orgBCreatedAt,
        updatedAt: orgBCreatedAt,
      });
      state.organizations.set(orgAId, {
        id: orgAId,
        name: 'Org A',
        slug: 'org-a',
        logo: null,
        metadata: null,
        createdAt: orgACreatedAt,
      });
      state.organizations.set(orgBId, {
        id: orgBId,
        name: 'Org B',
        slug: 'org-b',
        logo: null,
        metadata: null,
        createdAt: orgBCreatedAt,
      });
      state.members.set(`${orgAId}:${userId}`, {
        id: `m_${orgAId}_${userId}`,
        organizationId: orgAId,
        userId,
        role: 'owner',
        email: 'primary@logyx.dev',
        createdAt: memberACreatedAt,
      });
      state.members.set(`${orgBId}:${userId}`, {
        id: `m_${orgBId}_${userId}`,
        organizationId: orgBId,
        userId,
        role: 'member',
        email: 'primary@logyx.dev',
        createdAt: memberBCreatedAt,
      });
      state.members.set(`${orgAId}:${otherUserId}`, {
        id: `m_${orgAId}_${otherUserId}`,
        organizationId: orgAId,
        userId: otherUserId,
        role: 'member',
        email: 'secondary@logyx.dev',
        createdAt: otherMemberCreatedAt,
      });
    },
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});

defineWave2bRepositoryContractTests('InMemory', async () => {
  const { state, adapters, advanceTime } = createInMemoryAdapters(BASE_TIME);
  return {
    repos: adapters.repos,
    unitOfWork: adapters.unitOfWork,
    advanceTime,
    async seedWorkspace({
      userId,
      otherUserId,
      orgAId,
      orgBId,
      projectA1Id,
      projectA2Id,
      projectB1Id,
    }) {
      state.users.set(userId, {
        id: userId,
        name: 'Board Owner',
        email: 'owner@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.users.set(otherUserId, {
        id: otherUserId,
        name: 'Other User',
        email: 'other@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.organizations.set(orgAId, {
        id: orgAId,
        name: 'Org A',
        slug: 'org-a',
        logo: null,
        metadata: null,
        createdAt: BASE_TIME,
      });
      state.organizations.set(orgBId, {
        id: orgBId,
        name: 'Org B',
        slug: 'org-b',
        logo: null,
        metadata: null,
        createdAt: BASE_TIME,
      });
      state.members.set(`${orgAId}:${userId}`, {
        id: `m_${orgAId}_${userId}`,
        organizationId: orgAId,
        userId,
        role: 'owner',
        email: 'owner@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.members.set(`${orgBId}:${otherUserId}`, {
        id: `m_${orgBId}_${otherUserId}`,
        organizationId: orgBId,
        userId: otherUserId,
        role: 'owner',
        email: 'other@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.projects.set(projectA1Id, {
        id: projectA1Id,
        name: 'Project A1',
        organizationId: orgAId,
        authorId: userId,
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
      state.projects.set(projectA2Id, {
        id: projectA2Id,
        name: 'Project A2',
        organizationId: orgAId,
        authorId: userId,
        position: 1,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
      state.projects.set(projectB1Id, {
        id: projectB1Id,
        name: 'Project B1',
        organizationId: orgBId,
        authorId: otherUserId,
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
    },
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});

defineWave2cRepositoryContractTests('InMemory', async () => {
  const { state, adapters, advanceTime } = createInMemoryAdapters(BASE_TIME);
  return {
    repos: adapters.repos,
    unitOfWork: adapters.unitOfWork,
    advanceTime,
    async seedKanbanWorkspace({
      userId,
      otherUserId,
      orgAId,
      projectA1Id,
      projectA2Id,
    }) {
      state.users.set(userId, {
        id: userId,
        name: 'Kanban Owner',
        email: 'kanban@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.users.set(otherUserId, {
        id: otherUserId,
        name: 'Kanban Teammate',
        email: 'teammate@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.organizations.set(orgAId, {
        id: orgAId,
        name: 'Org A',
        slug: 'org-a',
        logo: null,
        metadata: null,
        createdAt: BASE_TIME,
      });
      state.members.set(`${orgAId}:${userId}`, {
        id: `m_${orgAId}_${userId}`,
        organizationId: orgAId,
        userId,
        role: 'owner',
        email: 'kanban@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.members.set(`${orgAId}:${otherUserId}`, {
        id: `m_${orgAId}_${otherUserId}`,
        organizationId: orgAId,
        userId: otherUserId,
        role: 'member',
        email: 'teammate@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.projects.set(projectA1Id, {
        id: projectA1Id,
        name: 'Kanban Project A1',
        organizationId: orgAId,
        authorId: userId,
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
      state.projects.set(projectA2Id, {
        id: projectA2Id,
        name: 'Kanban Project A2',
        organizationId: orgAId,
        authorId: userId,
        position: 1,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
    },
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});

defineWave2dRepositoryContractTests('InMemory', async () => {
  const { state, adapters, advanceTime, seedSession } =
    createInMemoryAdapters(BASE_TIME);
  return {
    repos: adapters.repos,
    unitOfWork: adapters.unitOfWork,
    advanceTime,
    async seedWave2dWorkspace({
      userId,
      otherUserId,
      emailOnlyActorId,
      orgAId,
      orgBId,
      projectA1Id,
      projectA2Id,
      projectB1Id,
    }) {
      state.users.set(userId, {
        id: userId,
        name: 'Wave2D User',
        email: 'wave2d@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.users.set(otherUserId, {
        id: otherUserId,
        name: 'Wave2D Actor',
        email: 'actor@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.users.set(emailOnlyActorId, {
        id: emailOnlyActorId,
        name: null,
        email: 'emailonly@logyx.dev',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
      });
      state.organizations.set(orgAId, {
        id: orgAId,
        name: 'Alpha Workspace',
        slug: 'org-a',
        logo: null,
        metadata: null,
        createdAt: BASE_TIME,
      });
      state.organizations.set(orgBId, {
        id: orgBId,
        name: 'Beta Workspace',
        slug: 'org-b',
        logo: null,
        metadata: null,
        createdAt: BASE_TIME,
      });
      state.members.set(`${orgAId}:${userId}`, {
        id: `m_${orgAId}_${userId}`,
        organizationId: orgAId,
        userId,
        role: 'owner',
        email: 'wave2d@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.members.set(`${orgBId}:${otherUserId}`, {
        id: `m_${orgBId}_${otherUserId}`,
        organizationId: orgBId,
        userId: otherUserId,
        role: 'owner',
        email: 'actor@logyx.dev',
        createdAt: BASE_TIME,
      });
      state.projects.set(projectA1Id, {
        id: projectA1Id,
        name: 'Alpha Project A1',
        organizationId: orgAId,
        authorId: userId,
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
      state.projects.set(projectA2Id, {
        id: projectA2Id,
        name: 'Gamma Project A2',
        organizationId: orgAId,
        authorId: userId,
        position: 1,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
      state.projects.set(projectB1Id, {
        id: projectB1Id,
        name: 'Alpha Org B Project',
        organizationId: orgBId,
        authorId: otherUserId,
        position: 0,
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        deletedAt: null,
      });
    },
    async seedSession(session) {
      seedSession(session);
    },
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});

definePhase3SyncContractTests('InMemory', async () => {
  const { adapters, advanceTime } = createInMemoryAdapters(BASE_TIME);
  return {
    sync: adapters.repos.sync,
    pluginRecords: adapters.repos.pluginRecords,
    outbox: adapters.outbox,
    clock: adapters.clock,
    advanceTime,
    async dispose() {
      // No external resources to dispose for in-memory fixture.
    },
  };
});
