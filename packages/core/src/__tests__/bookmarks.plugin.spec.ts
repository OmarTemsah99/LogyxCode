import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  createBookmarksPlugin,
  type ActorContext,
  type BookmarkEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const memberActor: ActorContext = { userId: 'mem_1', activeOrganizationId: 'org_1', mode: 'cloud' };
const outsiderActor: ActorContext = { userId: 'out_1', mode: 'cloud' };

describe('BookmarksPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;
  let privateDocId: string;
  let publicDocId: string;

  beforeEach(async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    env = createInMemoryAdapters(now);
    env.state.projects.set('proj_1', {
      id: 'proj_1',
      name: 'Proj 1',
      organizationId: 'org_1',
      authorId: 'mem_1',
      position: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    env.state.members.set('org_1:mem_1', {
      id: 'm_1',
      organizationId: 'org_1',
      userId: 'mem_1',
      role: 'member',
      email: 'mem@logyx.dev',
      createdAt: now,
    });
    const priv = await env.adapters.repos.documents.create({
      name: 'Private',
      authorId: 'mem_1',
      projectId: 'proj_1',
    });
    const pub = await env.adapters.repos.documents.create({
      name: 'Public',
      authorId: 'mem_1',
      projectId: 'proj_1',
    });
    await env.adapters.repos.documents.update(pub.id, { isPublic: true, shareToken: 'tok_pub' });
    privateDocId = priv.id;
    publicDocId = pub.id;

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createBookmarksPlugin());
    await kernel.boot();
  });

  it('toggles bookmarks on private and public documents with authorization checks', async () => {
    await expect(
      kernel.executeCommand('bookmarks.toggle', { documentId: 'missing' }, memberActor),
    ).rejects.toThrow(NotFoundError);

    await expect(
      kernel.executeCommand('bookmarks.toggle', { documentId: privateDocId }, outsiderActor),
    ).rejects.toThrow(UnauthorizedError);

    const addedPub = await kernel.executeCommand<{ bookmarked: boolean }>(
      'bookmarks.toggle',
      { documentId: publicDocId },
      outsiderActor,
    );
    expect(addedPub).toEqual({ bookmarked: true });

    const added = await kernel.executeCommand<{ bookmarked: boolean }>(
      'bookmarks.toggle',
      { documentId: privateDocId },
      memberActor,
    );
    expect(added).toEqual({ bookmarked: true });
    expect(
      await kernel.executeQuery<boolean>('bookmarks.isBookmarked', { documentId: privateDocId }, memberActor),
    ).toBe(true);

    const list = await kernel.executeQuery<BookmarkEntity[]>(
      'bookmarks.listMine',
      { projectId: 'proj_1' },
      memberActor,
    );
    expect(list).toHaveLength(1);
    expect(list[0]?.document?.id).toBe(privateDocId);

    const removed = await kernel.executeCommand<{ bookmarked: boolean }>(
      'bookmarks.toggle',
      { documentId: privateDocId },
      memberActor,
    );
    expect(removed).toEqual({ bookmarked: false });
    expect(
      await kernel.executeQuery<boolean>('bookmarks.isBookmarked', { documentId: privateDocId }, memberActor),
    ).toBe(false);
  });
});
