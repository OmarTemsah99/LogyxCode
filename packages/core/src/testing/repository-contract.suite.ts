import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { UploadContext, UploadType } from '../domain/entities.js';
import type { CoreRepositories, UnitOfWork } from '../ports/persistence.port.js';

export interface RepositoryContractFixture {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  seedWorkspace(seed: {
    workspaceId: string;
    projectId: string;
    folderId?: string;
    userId: string;
    role?: string;
  }): Promise<void>;
  dispose(): Promise<void>;
}

export function defineRepositoryContractTests(
  suiteName: string,
  createFixture: () => Promise<RepositoryContractFixture>,
): void {
  describe(`${suiteName} – Repository Contract`, () => {
    let fixture: RepositoryContractFixture;
    const workspaceId = 'ws_contract_1';
    const projectId = 'proj_contract_1';
    const folderId = 'folder_contract_1';
    const userId = 'user_contract_1';

    beforeEach(async () => {
      fixture = await createFixture();
      await fixture.seedWorkspace({
        workspaceId,
        projectId,
        folderId,
        userId,
        role: 'owner',
      });
    });

    afterEach(async () => {
      await fixture.dispose();
    });

    it('creates, updates, soft-deletes, filters, and restores documents', async () => {
      const created = await fixture.repos.documents.create({
        name: 'Spec Doc',
        content: [{ id: 'b1', type: 'paragraph', content: [] }],
        rawContent: 'Spec text',
        authorId: userId,
        projectId,
        folderId,
      });

      expect(created.id).toBeTruthy();
      expect(created.sid).toBeGreaterThan(0);
      expect(created.version).toBe(1);

      const listed = await fixture.repos.documents.list({
        workspaceId,
        projectId,
        includeContent: false,
      });
      expect(listed).toHaveLength(1);
      expect(listed[0]?.id).toBe(created.id);

      const updated = await fixture.repos.documents.update(created.id, {
        name: 'Renamed Doc',
        version: 2,
      });
      expect(updated.name).toBe('Renamed Doc');
      expect(updated.version).toBe(2);

      const deletedAt = new Date('2026-01-02T00:00:00.000Z');
      await fixture.repos.documents.softDelete(created.id, deletedAt);

      expect(await fixture.repos.documents.findById(created.id)).toBeNull();
      expect(
        await fixture.repos.documents.findById(created.id, { includeDeleted: true }),
      ).not.toBeNull();
      expect(
        await fixture.repos.documents.listDeletedByWorkspace(
          workspaceId,
          new Date('2026-01-01T00:00:00.000Z'),
        ),
      ).toHaveLength(1);

      await fixture.repos.documents.restore(created.id);
      expect(await fixture.repos.documents.findById(created.id)).not.toBeNull();
    });

    it('records and purges DocumentOperations', async () => {
      const doc = await fixture.repos.documents.create({
        name: 'Ops Doc',
        content: [],
        authorId: userId,
        projectId,
      });

      await fixture.repos.documents.createOperations([
        {
          docId: doc.id,
          blockId: 'b1',
          userId,
          opType: 'insert',
          beforeData: null,
          afterData: { id: 'b1' },
        },
      ]);

      const ops = await fixture.repos.documents.listOperations(doc.id);
      expect(ops).toHaveLength(1);
      expect(ops[0]?.opType).toBe('insert');

      const purged = await fixture.repos.documents.purgeExpiredOperations(
        new Date(Date.now() + 60_000),
      );
      expect(purged).toBe(1);
      expect(await fixture.repos.documents.listOperations(doc.id)).toHaveLength(0);
    });

    it('replaces DocumentLinks and queries backlinks & outgoing links', async () => {
      const docA = await fixture.repos.documents.create({
        name: 'Doc A',
        authorId: userId,
        projectId,
      });
      const docB = await fixture.repos.documents.create({
        name: 'Doc B',
        authorId: userId,
        projectId,
      });
      const docC = await fixture.repos.documents.create({
        name: 'Doc C',
        authorId: userId,
        projectId,
      });

      await fixture.repos.documents.replaceLinks(docA.id, projectId, [docB.id, docC.id], []);
      expect(await fixture.repos.documents.listLinksBySource(docA.id)).toHaveLength(2);
      expect(await fixture.repos.documents.listOutgoingLinkDocuments(docA.id)).toHaveLength(2);
      expect((await fixture.repos.documents.listBacklinkDocuments(docB.id))[0]?.id).toBe(docA.id);

      await fixture.repos.documents.replaceLinks(docA.id, projectId, [], [docB.id]);
      expect(await fixture.repos.documents.listLinksBySource(docA.id)).toHaveLength(1);
      expect(await fixture.repos.documents.listBacklinkDocuments(docB.id)).toHaveLength(0);
    });

    it('creates, lists, and deletes Bookmarks', async () => {
      const doc = await fixture.repos.documents.create({
        name: 'Bookmarked Doc',
        authorId: userId,
        projectId,
      });

      const bookmark = await fixture.repos.bookmarks.create({
        userId,
        documentId: doc.id,
        projectId,
      });
      expect(bookmark.documentId).toBe(doc.id);

      const found = await fixture.repos.bookmarks.findByUserAndDocument(userId, doc.id);
      expect(found?.id).toBe(bookmark.id);

      const list = await fixture.repos.bookmarks.listByUser(userId, projectId);
      expect(list).toHaveLength(1);
      expect(list[0]?.document?.id).toBe(doc.id);

      await fixture.repos.bookmarks.deleteById(bookmark.id);
      expect(await fixture.repos.bookmarks.findByUserAndDocument(userId, doc.id)).toBeNull();
    });

    it('manages Uploads lifecycle including soft delete, restore, size sum, and hard delete', async () => {
      const doc = await fixture.repos.documents.create({
        name: 'Asset Doc',
        authorId: userId,
        projectId,
      });
      const upload = await fixture.repos.uploads.create({
        id: `up_custom_${userId}`,
        key: `${userId}/file.png`,
        url: 'https://storage.test/file.png',
        filename: 'file.png',
        mimeType: 'image/png',
        size: 1024,
        type: UploadType.IMAGE,
        context: UploadContext.EDITOR_INLINE,
        uploadedBy: userId,
        documentId: doc.id,
        projectId,
      });

      expect(upload.id).toBe(`up_custom_${userId}`);
      expect((await fixture.repos.uploads.findByKey(`${userId}/file.png`))?.id).toBe(upload.id);
      const patched = await fixture.repos.uploads.update(upload.id, {
        url: 'https://storage.test/file-v2.png',
      });
      expect(patched.url).toBe('https://storage.test/file-v2.png');

      expect(await fixture.repos.uploads.sumActiveSizeByWorkspace(workspaceId)).toBe(1024);
      expect(await fixture.repos.uploads.listByDocument(doc.id)).toHaveLength(1);
      expect(await fixture.repos.uploads.listByProject(projectId)).toHaveLength(1);
      expect(await fixture.repos.uploads.listInlineByDocument(doc.id)).toHaveLength(1);

      await fixture.repos.uploads.softDelete(upload.id, new Date('2026-01-03T00:00:00.000Z'));
      expect(await fixture.repos.uploads.findById(upload.id)).toBeNull();
      expect(await fixture.repos.uploads.findByKey(`${userId}/file.png`)).toBeNull();
      expect(
        (await fixture.repos.uploads.findByKey(`${userId}/file.png`, { includeDeleted: true }))?.id,
      ).toBe(upload.id);
      expect(await fixture.repos.uploads.sumActiveSizeByWorkspace(workspaceId)).toBe(0);
      expect(await fixture.repos.uploads.listDeletedByWorkspace(workspaceId)).toHaveLength(1);

      await fixture.repos.uploads.restore(upload.id);
      expect(await fixture.repos.uploads.findById(upload.id)).not.toBeNull();

      await fixture.repos.uploads.hardDelete(upload.id);
      expect(
        await fixture.repos.uploads.findById(upload.id, { includeDeleted: true }),
      ).toBeNull();
    });

    it('rolls back changes when UnitOfWork throws', async () => {
      const doc = await fixture.repos.documents.create({
        name: 'Tx Doc',
        authorId: userId,
        projectId,
      });

      await expect(
        fixture.unitOfWork.run(async (tx) => {
          await tx.documents.update(doc.id, { name: 'Should Roll Back', version: 2 });
          await tx.documents.createOperations([
            {
              docId: doc.id,
              blockId: 'b_rollback',
              userId,
              opType: 'insert',
              beforeData: null,
              afterData: { id: 'b_rollback' },
            },
          ]);
          throw new Error('Force rollback');
        }),
      ).rejects.toThrow('Force rollback');

      const reloaded = await fixture.repos.documents.findById(doc.id);
      expect(reloaded?.name).toBe('Tx Doc');
      expect(reloaded?.version).toBe(1);
      expect(await fixture.repos.documents.listOperations(doc.id)).toHaveLength(0);
    });
  });
}
