import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  BoardType,
  CapabilityDeniedError,
  LogyxKernel,
  TicketPriority,
  UnauthorizedError,
  buildSearchExcerpt,
  createSearchPlugin,
  looksLikeResourceId,
  type ActorContext,
  type ResolvedWorkspaceResource,
  type WorkspaceContextSnapshot,
  type WorkspaceSearchResult,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const memberActor: ActorContext = {
  userId: 'user_1',
  activeOrganizationId: 'org_b',
  mode: 'cloud',
};
const lonelyActor: ActorContext = {
  userId: 'user_lonely',
  mode: 'cloud',
};

describe('Search helpers & SearchPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;
  const now = new Date('2026-01-01T00:00:00.000Z');
  let docAId = '';
  let deletedDocId = '';

  beforeEach(async () => {
    env = createInMemoryAdapters(now);
    env.state.users.set('user_1', {
      id: 'user_1',
      name: 'Searcher',
      email: 'searcher@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: now,
      updatedAt: now,
    });
    env.state.organizations.set('org_a', {
      id: 'org_a',
      name: 'Alpha Org',
      slug: 'alpha-org',
      logo: null,
      metadata: null,
      createdAt: now,
    });
    env.state.organizations.set('org_b', {
      id: 'org_b',
      name: 'Beta Org',
      slug: 'beta-org',
      logo: null,
      metadata: null,
      createdAt: now,
    });
    env.state.organizations.set('org_c', {
      id: 'org_c',
      name: 'Secret Org',
      slug: 'secret-org',
      logo: null,
      metadata: null,
      createdAt: now,
    });
    env.state.members.set('org_a:user_1', {
      id: 'm_a',
      organizationId: 'org_a',
      userId: 'user_1',
      role: 'owner',
      email: 'searcher@logyx.dev',
      createdAt: now,
    });
    env.state.members.set('org_b:user_1', {
      id: 'm_b',
      organizationId: 'org_b',
      userId: 'user_1',
      role: 'member',
      email: 'searcher@logyx.dev',
      createdAt: new Date('2026-01-01T00:05:00.000Z'),
    });
    env.state.projects.set('proj_a', {
      id: 'proj_a',
      name: 'Launch Project',
      organizationId: 'org_a',
      authorId: 'user_1',
      position: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    env.state.projects.set('proj_c', {
      id: 'proj_c',
      name: 'Launch Secret',
      organizationId: 'org_c',
      authorId: 'other',
      position: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const docA = await env.adapters.repos.documents.create({
      name: 'Launch Plan',
      rawContent: 'This document outlines the launch milestones for Q1',
      authorId: 'user_1',
      projectId: 'proj_a',
    });
    docAId = docA.id;

    const deletedDoc = await env.adapters.repos.documents.create({
      name: 'Deleted Pin',
      authorId: 'user_1',
      projectId: 'proj_a',
    });
    await env.adapters.repos.documents.softDelete(deletedDoc.id, now);
    deletedDocId = deletedDoc.id;

    await env.adapters.repos.bookmarks.create({
      userId: 'user_1',
      documentId: docAId,
      projectId: 'proj_a',
    });
    await env.adapters.repos.bookmarks.create({
      userId: 'user_1',
      documentId: deletedDocId,
      projectId: 'proj_a',
    });

    await env.adapters.repos.kanbanTickets.create({
      title: 'Launch Checklist',
      projectId: 'proj_a',
      authorId: 'user_1',
      status: 'todo',
      priority: TicketPriority.URGENT,
      position: 0,
    });

    const board = await env.adapters.repos.thoughtsBoards.create({
      type: BoardType.TEAM,
      projectId: 'proj_a',
    });
    await env.adapters.repos.fokeras.create({
      thoughtsBoardId: board.id,
      name: 'Launch Brainstorm',
      positionX: 0,
      positionY: 0,
    });

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createSearchPlugin());
    await kernel.boot();
  });

  it('matches ID heuristics and builds search excerpts cleanly', () => {
    expect(looksLikeResourceId('clh3j9k0m000108l25e8q4x7p')).toBe(true);
    expect(looksLikeResourceId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(looksLikeResourceId('AbCdEfGhIjKlMnOpQrStUvWxYz12')).toBe(true);
    expect(looksLikeResourceId('Launch Plan')).toBe(false);
    expect(looksLikeResourceId('short')).toBe(false);

    expect(buildSearchExcerpt(null, 'term')).toBe('');
    expect(buildSearchExcerpt('Short text without match', 'missing', 10)).toBe(
      'Short text',
    );
    const longText = `${'a'.repeat(60)}targetword${'b'.repeat(120)}`;
    const excerpt = buildSearchExcerpt(longText, 'targetword');
    expect(excerpt.startsWith('…')).toBe(true);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt).toContain('targetword');
    expect(buildSearchExcerpt('prefix targetword suffix', 'targetword')).toBe(
      'prefix targetword suffix',
    );
  });

  it('enforces workspace membership and supports search and resource resolution', async () => {
    await expect(
      kernel.executeQuery('search.workspace', { query: 'launch' }, null),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeQuery(
        'search.workspace',
        { query: 'launch', workspaceId: 'org_c' },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    expect(
      await kernel.executeQuery<WorkspaceSearchResult[]>(
        'search.workspace',
        { query: 'launch' },
        lonelyActor,
      ),
    ).toEqual([]);

    const hits = await kernel.executeQuery<WorkspaceSearchResult[]>(
      'search.workspace',
      { query: 'launch', workspaceId: 'org_a', limit: 10 },
      memberActor,
    );
    expect(hits).toHaveLength(4);
    expect(hits.some((h) => h.id === 'proj_c')).toBe(false);

    await expect(
      kernel.executeQuery(
        'search.resolveResource',
        { hint: 'alpha', type: 'workspace', workspaceId: 'org_c' },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    expect(
      await kernel.executeQuery(
        'search.resolveResource',
        { hint: 'alpha', type: 'workspace' },
        lonelyActor,
      ),
    ).toBeNull();

    const byName = await kernel.executeQuery<ResolvedWorkspaceResource | null>(
      'search.resolveResource',
      { hint: 'alpha-org', type: 'workspace' },
      memberActor,
    );
    expect(byName).toEqual({ id: 'org_a', name: 'Alpha Org' });

    const byId = await kernel.executeQuery<ResolvedWorkspaceResource | null>(
      'search.resolveResource',
      { hint: docAId, type: 'document' },
      memberActor,
    );
    expect(byId).toEqual({ id: docAId, name: 'Launch Plan' });
  });

  it('resolves workspace context with session -> actor activeOrganizationId -> first org fallback', async () => {
    // 1. Session activeOrganizationId takes precedence
    env.seedSession({
      id: 's_1',
      userId: 'user_1',
      activeOrganizationId: 'org_a',
      updatedAt: new Date('2026-01-01T02:00:00.000Z'),
    });
    const ctxFromSession = await kernel.executeQuery<WorkspaceContextSnapshot>(
      'search.workspaceContext',
      {},
      memberActor,
    );
    expect(ctxFromSession.active_workspace).toEqual({
      id: 'org_a',
      name: 'Alpha Org',
      slug: 'alpha-org',
    });
    expect(ctxFromSession.pinned).toEqual([
      { id: docAId, type: 'document', title: 'Launch Plan' },
    ]);
    expect(ctxFromSession.recent).toHaveLength(2);

    // 2. Fall back to actor.activeOrganizationId when no session exists
    env.state.sessions.clear();
    const ctxFromActor = await kernel.executeQuery<WorkspaceContextSnapshot>(
      'search.workspaceContext',
      {},
      memberActor,
    );
    expect(ctxFromActor.active_workspace).toEqual({
      id: 'org_b',
      name: 'Beta Org',
      slug: 'beta-org',
    });

    // 3. Fall back to first org when actor has non-member/missing activeOrganizationId
    const ctxFromFirst = await kernel.executeQuery<WorkspaceContextSnapshot>(
      'search.workspaceContext',
      {},
      { userId: 'user_1', activeOrganizationId: 'org_c', mode: 'cloud' },
    );
    expect(ctxFromFirst.active_workspace).toEqual({
      id: 'org_a',
      name: 'Alpha Org',
      slug: 'alpha-org',
    });

    // 4. Lonely user returns null active_workspace and empty arrays
    const lonelyCtx = await kernel.executeQuery<WorkspaceContextSnapshot>(
      'search.workspaceContext',
      {},
      lonelyActor,
    );
    expect(lonelyCtx).toEqual({
      active_workspace: null,
      recent: [],
      pinned: [],
    });
  });

  it('enforces persistence:search capability guard for workspaceSearch and entityBatch', async () => {
    const guardedKernel = new LogyxKernel(env.adapters);
    guardedKernel.registerPlugin({
      id: 'no.search.cap',
      name: 'No Search Cap',
      version: '0.1.0',
      permissions: [],
      setup(ctx) {
        expect(() => ctx.adapters.repos.workspaceSearch).toThrow(
          CapabilityDeniedError,
        );
        expect(() => ctx.adapters.repos.entityBatch).toThrow(
          CapabilityDeniedError,
        );
      },
    });
    await guardedKernel.boot();
  });
});
