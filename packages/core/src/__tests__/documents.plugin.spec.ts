import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ConflictError,
  LogyxKernel,
  UnauthorizedError,
  ValidationError,
  createDocumentsPlugin,
  createUploadsPlugin,
  type ActorContext,
  type DocumentEntity,
  type DocumentGraphEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const ownerActor: ActorContext = { userId: 'owner_1', name: 'Owner', activeOrganizationId: 'org_1', mode: 'cloud' };
const memberActor: ActorContext = { userId: 'mem_1', name: 'Member', activeOrganizationId: 'org_1', mode: 'cloud' };
const otherMemberActor: ActorContext = { userId: 'mem_2', name: 'Member 2', activeOrganizationId: 'org_1', mode: 'cloud' };
const viewerActor: ActorContext = { userId: 'view_1', name: 'Viewer', activeOrganizationId: 'org_1', mode: 'cloud' };

describe('DocumentsPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    env = createInMemoryAdapters(now);
    env.state.users.set('owner_1', { id: 'owner_1', name: 'Owner', email: 'owner@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.users.set('mem_1', { id: 'mem_1', name: 'Member', email: 'mem1@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.users.set('mem_2', { id: 'mem_2', name: 'Member 2', email: 'mem2@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.users.set('view_1', { id: 'view_1', name: 'Viewer', email: 'view@logyx.dev', emailVerified: true, image: null, settings: null, createdAt: now, updatedAt: now });
    env.state.members.set('org_1:owner_1', { id: 'm_owner', organizationId: 'org_1', userId: 'owner_1', role: 'owner', email: 'owner@logyx.dev', createdAt: now });
    env.state.members.set('org_1:mem_1', { id: 'm_mem1', organizationId: 'org_1', userId: 'mem_1', role: 'member', email: 'mem1@logyx.dev', createdAt: now });
    env.state.members.set('org_1:mem_2', { id: 'm_mem2', organizationId: 'org_1', userId: 'mem_2', role: 'member', email: 'mem2@logyx.dev', createdAt: now });
    env.state.members.set('org_1:view_1', { id: 'm_view', organizationId: 'org_1', userId: 'view_1', role: 'viewer', email: 'view@logyx.dev', createdAt: now });
    env.state.projects.set('proj_1', { id: 'proj_1', name: 'Proj 1', organizationId: 'org_1', authorId: 'owner_1', position: 0, createdAt: now, updatedAt: now, deletedAt: null });
    env.state.projects.set('proj_other', { id: 'proj_other', name: 'Proj Other', organizationId: 'org_other', authorId: 'other', position: 0, createdAt: now, updatedAt: now, deletedAt: null });

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createUploadsPlugin());
    kernel.registerPlugin(createDocumentsPlugin());
    await kernel.boot();
  });

  it('auto-names Untitled docs, syncs mention links, lists metadata, and publishes updates', async () => {
    const doc1 = await kernel.executeCommand<DocumentEntity>(
      'documents.create',
      { name: 'Untitled', rawContent: '# Hello', projectId: 'proj_1' },
      memberActor,
    );
    expect(doc1.name).toBe('Doc_1');
    expect(Array.isArray(doc1.content)).toBe(true);
    expect(env.state.notifications.some((n) => n.type === 'DOC_CREATED' && n.recipientId === 'owner_1')).toBe(true);

    const doc2 = await kernel.executeCommand<DocumentEntity>(
      'documents.create',
      {
        name: 'Untitled',
        content: [
          {
            id: 'p1',
            type: 'paragraph',
            content: [{ type: 'documentMention', props: { documentId: doc1.id, documentName: doc1.name } }],
          },
        ],
        projectId: 'proj_1',
      },
      memberActor,
    );
    expect(doc2.name).toBe('Doc_2');

    const backlinks = await kernel.executeQuery<DocumentEntity[]>(
      'documents.backlinks',
      { documentId: doc1.id },
      viewerActor,
    );
    expect(backlinks.map((d) => d.id)).toEqual([doc2.id]);

    const outgoing = await kernel.executeQuery<DocumentEntity[]>(
      'documents.outgoingLinks',
      { documentId: doc2.id },
      viewerActor,
    );
    expect(outgoing.map((d) => d.id)).toEqual([doc1.id]);

    const listedMeta = await kernel.executeQuery<DocumentEntity[]>(
      'documents.list',
      { workspaceId: 'org_1', projectId: 'proj_1', includeContent: false },
      viewerActor,
    );
    expect(listedMeta).toHaveLength(2);
    expect(listedMeta[0]?.content).toBeUndefined();

    const bySid = await kernel.executeQuery<DocumentEntity>(
      'documents.findBySid',
      { sid: doc1.sid },
      viewerActor,
    );
    expect(bySid.id).toBe(doc1.id);

    const updated = await kernel.executeCommand<DocumentEntity>(
      'documents.rename',
      { id: doc1.id, name: 'Renamed Spec' },
      memberActor,
    );
    expect(updated.name).toBe('Renamed Spec');
    expect(env.state.publishedEvents.some((e) => e.topic === 'documentUpdated')).toBe(true);
  });

  it('syncs document blocks atomically inside UnitOfWork with optimistic locking', async () => {
    const doc = await kernel.executeCommand<DocumentEntity>(
      'documents.create',
      {
        name: 'Collab',
        content: [{ id: 'b1', type: 'paragraph', text: 'v1' }],
        projectId: 'proj_1',
      },
      memberActor,
    );

    const synced = await kernel.executeCommand<DocumentEntity>(
      'documents.syncBlocks',
      {
        docId: doc.id,
        clientVersion: 1,
        changes: [
          { id: 'b1', type: 'paragraph', text: 'v2' },
          { id: 'b2', type: 'paragraph', text: 'new' },
          { id: 'b_nonexistent', _deleted: true },
        ],
      },
      memberActor,
    );
    expect(synced.version).toBe(2);
    expect(synced.content).toHaveLength(2);
    expect(await env.adapters.repos.documents.listOperations(doc.id)).toHaveLength(2);

    await expect(
      kernel.executeCommand(
        'documents.syncBlocks',
        { docId: doc.id, clientVersion: 1, changes: [{ id: 'b1', text: 'stale' }] },
        memberActor,
      ),
    ).rejects.toThrow(ConflictError);

    // Deleting b2 bumps version to 3
    const afterDelete = await kernel.executeCommand<DocumentEntity>(
      'documents.syncBlocks',
      { docId: doc.id, clientVersion: 2, changes: [{ id: 'b2', _deleted: true }] },
      memberActor,
    );
    expect(afterDelete.version).toBe(3);
    expect(afterDelete.content).toHaveLength(1);
  });

  it('enforces delete/restore/share policies, anonymous share read, graph cache, and purge', async () => {
    const doc = await kernel.executeCommand<DocumentEntity>(
      'documents.create',
      { name: 'Shareable', projectId: 'proj_1' },
      memberActor,
    );
    const foreignDoc = await env.adapters.repos.documents.create({
      name: 'Foreign',
      authorId: 'other',
      projectId: 'proj_other',
    });

    await expect(
      kernel.executeCommand(
        'documents.syncLinks',
        { sourceId: doc.id, projectId: 'proj_other', newTargetIds: [] },
        memberActor,
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      kernel.executeCommand(
        'documents.syncLinks',
        { sourceId: doc.id, projectId: 'proj_1', newTargetIds: [foreignDoc.id] },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);

    await expect(
      kernel.executeCommand('documents.generateShareLink', { id: doc.id }, otherMemberActor),
    ).rejects.toThrow(UnauthorizedError);

    const shareUrl = await kernel.executeCommand<string>(
      'documents.generateShareLink',
      { id: doc.id },
      memberActor,
    );
    const token = shareUrl.split('/').pop()!;
    expect(shareUrl).toBe(`https://app.test.logyx/share/${token}`);

    const publicDoc = await kernel.executeQuery<DocumentEntity | null>(
      'documents.publicByToken',
      { shareToken: token },
      null,
    );
    expect(publicDoc?.id).toBe(doc.id);

    await kernel.executeCommand('documents.revokeShareLink', { id: doc.id }, ownerActor);
    expect(
      await kernel.executeQuery<DocumentEntity | null>(
        'documents.publicByToken',
        { shareToken: token },
        null,
      ),
    ).toBeNull();

    const graph = await kernel.executeQuery<DocumentGraphEntity>(
      'documents.graph',
      { workspaceId: 'org_1', projectId: 'proj_1' },
      viewerActor,
    );
    expect(graph.nodes).toHaveLength(1);

    await expect(
      kernel.executeCommand('documents.softDelete', { id: doc.id }, otherMemberActor),
    ).rejects.toThrow(UnauthorizedError);
    await kernel.executeCommand('documents.softDelete', { id: doc.id }, memberActor);

    await expect(
      kernel.executeCommand('documents.restore', { id: doc.id }, memberActor),
    ).rejects.toThrow(UnauthorizedError);
    expect(
      await kernel.executeQuery<DocumentEntity[]>('documents.deleted', { workspaceId: 'org_1' }, ownerActor),
    ).toHaveLength(1);

    await kernel.executeCommand('documents.restore', { id: doc.id }, ownerActor);
    await kernel.executeCommand('documents.softDelete', { id: doc.id }, ownerActor);
    env.advanceTime(8 * 24 * 60 * 60 * 1000);
    expect(await kernel.executeCommand<number>('documents.purgeExpired', {}, ownerActor)).toBe(1);
  });

  it('normalizes markdown and JSON-array strings passed in content on create and update', async () => {
    const created = await kernel.executeCommand<DocumentEntity>(
      'documents.create',
      { name: 'Markdown In Content', content: '# Created Heading\n\nBody text', projectId: 'proj_1' },
      memberActor,
    );
    expect(Array.isArray(created.content)).toBe(true);
    expect((created.content as unknown[]).length).toBeGreaterThan(0);
    expect(created.rawContent).toBe('# Created Heading\n\nBody text');

    const updatedFromMd = await kernel.executeCommand<DocumentEntity>(
      'documents.update',
      { id: created.id, content: '# Updated Heading\n\nUpdated body' },
      memberActor,
    );
    expect(Array.isArray(updatedFromMd.content)).toBe(true);
    expect((updatedFromMd.content as unknown[]).length).toBeGreaterThan(0);
    expect(updatedFromMd.rawContent).toBe('# Updated Heading\n\nUpdated body');

    const jsonBlocks = [{ id: 'b_json', type: 'paragraph', content: [{ type: 'text', text: 'From JSON string' }] }];
    const updatedFromJson = await kernel.executeCommand<DocumentEntity>(
      'documents.update',
      { id: created.id, content: JSON.stringify(jsonBlocks) },
      memberActor,
    );
    expect(Array.isArray(updatedFromJson.content)).toBe(true);
    expect(updatedFromJson.content).toHaveLength(1);
    expect(typeof updatedFromJson.rawContent).toBe('string');
  });
});
