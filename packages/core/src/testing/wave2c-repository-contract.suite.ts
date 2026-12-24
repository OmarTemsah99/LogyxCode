import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import {
  BoardType,
  TicketPriority,
  UploadContext,
  UploadType,
} from '../domain/entities.js';
import type { CoreRepositories, UnitOfWork } from '../ports/persistence.port.js';

export interface Wave2cSeedData {
  userId: string;
  otherUserId: string;
  orgAId: string;
  projectA1Id: string;
  projectA2Id: string;
  documentId: string;
  fokeraId: string;
  uploadId: string;
}

export interface Wave2cRepositoryContractFixture {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  seedKanbanWorkspace(seed: Wave2cSeedData): Promise<void>;
  advanceTime?(ms: number): void;
  dispose(): Promise<void>;
}

export function defineWave2cRepositoryContractTests(
  suiteName: string,
  createFixture: () => Promise<Wave2cRepositoryContractFixture>,
): void {
  describe(`${suiteName} – Wave 2C Repository Contract`, () => {
    let fixture: Wave2cRepositoryContractFixture;
    const userId = 'u_w2c_1';
    const otherUserId = 'u_w2c_2';
    const orgAId = 'org_w2c_a';
    const projectA1Id = 'proj_w2c_a1';
    const projectA2Id = 'proj_w2c_a2';
    let documentId = '';
    let fokeraId = '';
    let uploadId = '';

    beforeEach(async () => {
      fixture = await createFixture();
      const seed: Wave2cSeedData = {
        userId,
        otherUserId,
        orgAId,
        projectA1Id,
        projectA2Id,
        documentId: 'doc_w2c_1',
        fokeraId: 'fok_w2c_1',
        uploadId: 'upl_w2c_1',
      };
      await fixture.seedKanbanWorkspace(seed);

      const doc = await fixture.repos.documents.create({
        name: 'Linked Spec',
        authorId: userId,
        projectId: projectA1Id,
      });
      documentId = doc.id;

      const board = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });
      const fokera = await fixture.repos.fokeras.create({
        id: 'fok_w2c_1',
        thoughtsBoardId: board.id,
        name: 'Linked Fokera',
        positionX: 0,
        positionY: 0,
      });
      fokeraId = fokera.id;

      const upload = await fixture.repos.uploads.create({
        key: `${userId}/ticket-file.png`,
        url: 'https://cdn.test/ticket-file.png',
        filename: 'ticket-file.png',
        mimeType: 'image/png',
        size: 128,
        type: UploadType.IMAGE,
        context: UploadContext.TICKET_ATTACHMENT,
        uploadedBy: userId,
        projectId: projectA1Id,
      });
      uploadId = upload.id;
    });

    afterEach(async () => {
      await fixture.dispose();
    });

    it('handles kanbanColumns CRUD, ordering, maxPosition, shiftPositions left/right, and delete cascade', async () => {
      expect(await fixture.repos.kanbanColumns.getMaxPosition(projectA1Id)).toBeNull();

      const c0 = await fixture.repos.kanbanColumns.create({
        id: `col_todo_${projectA1Id}`,
        name: 'Todo',
        projectId: projectA1Id,
        position: 0,
      });
      const c1 = await fixture.repos.kanbanColumns.create({
        name: 'Doing',
        projectId: projectA1Id,
        position: 1,
        color: '#112233',
      });
      const c2 = await fixture.repos.kanbanColumns.create({
        id: `col_cmp_${projectA1Id}`,
        name: 'Completed',
        projectId: projectA1Id,
        position: 2,
      });
      const otherProjCol = await fixture.repos.kanbanColumns.create({
        name: 'Other Project Col',
        projectId: projectA2Id,
        position: 0,
      });

      expect((await fixture.repos.kanbanColumns.findById(c1.id))?.color).toBe('#112233');
      expect(await fixture.repos.kanbanColumns.findById('missing_col')).toBeNull();
      expect(await fixture.repos.kanbanColumns.getMaxPosition(projectA1Id)).toBe(2);
      expect(await fixture.repos.kanbanColumns.listAll()).toHaveLength(4);

      const updated = await fixture.repos.kanbanColumns.update(c1.id, {
        name: 'In Progress',
        color: null,
      });
      expect(updated.name).toBe('In Progress');
      expect(updated.color).toBeNull();

      // Move c0 (0 -> 2): shift (0, 2] by -1
      await fixture.repos.kanbanColumns.shiftPositions(
        projectA1Id,
        { gt: 0, lte: 2 },
        -1,
      );
      await fixture.repos.kanbanColumns.update(c0.id, { position: 2 });
      const afterRightShift = await fixture.repos.kanbanColumns.listByProject(projectA1Id);
      expect(afterRightShift.map((c) => c.id)).toEqual([c1.id, c2.id, c0.id]);

      // Move c0 (2 -> 0): shift [0, 2) by +1
      await fixture.repos.kanbanColumns.shiftPositions(
        projectA1Id,
        { gte: 0, lt: 2 },
        1,
      );
      await fixture.repos.kanbanColumns.update(c0.id, { position: 0 });
      const afterLeftShift = await fixture.repos.kanbanColumns.listByProject(projectA1Id);
      expect(afterLeftShift.map((c) => c.id)).toEqual([c0.id, c1.id, c2.id]);
      expect((await fixture.repos.kanbanColumns.findById(otherProjCol.id))?.position).toBe(0);

      // Seed ticket + children in c1 and verify deleting c1 cascades
      const ticket = await fixture.repos.kanbanTickets.create({
        title: 'Cascade via Column',
        projectId: projectA1Id,
        authorId: userId,
        status: c1.id,
        position: 0,
      });
      await fixture.repos.ticketCollaboration.replaceAssignees(ticket.id, [userId]);
      const comment = await fixture.repos.ticketCollaboration.addComment({
        ticketId: ticket.id,
        authorId: userId,
        content: 'Will cascade',
      });
      await fixture.repos.ticketCollaboration.toggleWatcher(ticket.id, otherUserId);
      await fixture.repos.ticketLinks.addAttachment(ticket.id, uploadId);
      await fixture.repos.ticketLinks.linkDocument(ticket.id, documentId);
      await fixture.repos.ticketLinks.linkFokera(ticket.id, fokeraId);

      expect(await fixture.repos.kanbanColumns.delete(c1.id)).toBe(true);
      expect(await fixture.repos.kanbanColumns.delete('missing_col')).toBe(false);
      expect(await fixture.repos.kanbanTickets.findById(ticket.id)).toBeNull();
      expect(await fixture.repos.ticketCollaboration.findCommentById(comment.id)).toBeNull();
      expect(await fixture.repos.ticketCollaboration.findWatcherUserIds(ticket.id)).toEqual([]);
      expect(
        await fixture.repos.ticketCollaboration.findAssigneesByTicketIds([ticket.id]),
      ).toEqual([]);
    });

    it('handles kanbanTickets CRUD, JSON description, listByProject options, findByIdHydrated, and completed candidates', async () => {
      const colTodo = await fixture.repos.kanbanColumns.create({
        id: `col_todo_${projectA1Id}`,
        name: 'Todo',
        projectId: projectA1Id,
        position: 0,
      });
      const colDone = await fixture.repos.kanbanColumns.create({
        id: `col_done_${projectA1Id}`,
        name: 'Done',
        projectId: projectA1Id,
        position: 1,
      });
      await fixture.repos.kanbanColumns.create({
        id: `col_cmp_${projectA1Id}`,
        name: 'Completed',
        projectId: projectA1Id,
        position: 2,
      });

      expect(
        await fixture.repos.kanbanTickets.getMaxPosition(projectA1Id, colTodo.id),
      ).toBeNull();

      const dueDate = new Date('2026-06-15T00:00:00.000Z');
      const t1 = await fixture.repos.kanbanTickets.create({
        title: 'First Ticket',
        description: { blocks: [{ text: 'hello' }] },
        priority: TicketPriority.HIGH,
        position: 1,
        projectId: projectA1Id,
        authorId: userId,
        status: colTodo.id,
        dueDate,
      });
      const t0 = await fixture.repos.kanbanTickets.create({
        title: 'Zero Position Ticket',
        description: null,
        position: 0,
        projectId: projectA1Id,
        authorId: userId,
        status: colTodo.id,
      });
      const tDoneByCol = await fixture.repos.kanbanTickets.create({
        title: 'Done by Col',
        position: 0,
        projectId: projectA1Id,
        authorId: userId,
        status: colDone.id,
        completedAt: new Date('2026-01-02T00:00:00.000Z'),
      });
      const tDoneByPrefix = await fixture.repos.kanbanTickets.create({
        title: 'Done by Prefix',
        position: 1,
        projectId: projectA1Id,
        authorId: userId,
        status: `col_cmp_${projectA1Id}`,
      });

      expect(t0.priority).toBe(TicketPriority.MEDIUM);
      expect(t1.description).toEqual({ blocks: [{ text: 'hello' }] });
      expect(t1.dueDate?.toISOString()).toBe(dueDate.toISOString());
      expect(
        await fixture.repos.kanbanTickets.getMaxPosition(projectA1Id, colTodo.id),
      ).toBe(1);

      const updated = await fixture.repos.kanbanTickets.update(t1.id, {
        title: 'First Ticket Edited',
        description: null,
        priority: TicketPriority.URGENT,
        dueDate: null,
      });
      expect(updated.title).toBe('First Ticket Edited');
      expect(updated.description).toBeNull();
      expect(updated.priority).toBe(TicketPriority.URGENT);
      expect(updated.dueDate).toBeNull();

      await fixture.repos.ticketCollaboration.replaceAssignees(t1.id, [userId, otherUserId]);
      const c1 = await fixture.repos.ticketCollaboration.addComment({
        ticketId: t1.id,
        authorId: userId,
        content: 'First comment',
      });
      fixture.advanceTime?.(1000);
      const c2 = await fixture.repos.ticketCollaboration.addComment({
        ticketId: t1.id,
        authorId: otherUserId,
        content: 'Second comment',
      });
      await fixture.repos.ticketLinks.addAttachment(t1.id, uploadId);
      await fixture.repos.ticketLinks.linkDocument(t1.id, documentId);
      await fixture.repos.ticketLinks.linkFokera(t1.id, fokeraId);
      await fixture.repos.ticketCollaboration.toggleWatcher(t1.id, otherUserId);

      // List with selective flags
      const listed = await fixture.repos.kanbanTickets.listByProject(projectA1Id, {
        includeDescription: false,
        includeAuthor: true,
        includeAssignees: true,
        includeCounts: true,
      });
      expect(listed.map((t) => t.position)).toEqual([0, 0, 1, 1]);
      const t1Row = listed.find((t) => t.id === t1.id)!;
      expect(t1Row.description ?? null).toBeNull();
      expect(t1Row.author?.id).toBe(userId);
      expect(t1Row.assignees).toHaveLength(2);
      expect(t1Row._count).toEqual({ comments: 2, attachments: 1 });

      // Hydrated ticket with all 6 relations and comments ASC
      const hydrated = await fixture.repos.kanbanTickets.findByIdHydrated(t1.id);
      expect(hydrated).not.toBeNull();
      expect(hydrated!.author?.id).toBe(userId);
      expect(hydrated!.assignees).toHaveLength(2);
      expect(hydrated!.comments.map((c) => c.id)).toEqual([c1.id, c2.id]);
      expect(hydrated!.comments[0]?.author.id).toBe(userId);
      expect(hydrated!.attachments[0]?.upload.id).toBe(uploadId);
      expect(hydrated!.documentLinks[0]?.document.id).toBe(documentId);
      expect(hydrated!.fokeraLinks[0]?.fokera.id).toBe(fokeraId);
      expect(hydrated!.watchers[0]?.user.id).toBe(otherUserId);
      expect(await fixture.repos.kanbanTickets.findByIdHydrated('missing')).toBeNull();

      // Completed candidates deduplicated across IDs and prefix
      const candidates = await fixture.repos.kanbanTickets.listCompletedCandidates([
        colDone.id,
        `col_cmp_${projectA1Id}`,
      ]);
      expect(candidates.map((t) => t.id).sort()).toEqual(
        [tDoneByCol.id, tDoneByPrefix.id].sort(),
      );

      // Custom statusPrefix
      const customPrefixCandidates =
        await fixture.repos.kanbanTickets.listCompletedCandidates([], 'col_done_');
      expect(customPrefixCandidates.map((t) => t.id)).toEqual([tDoneByCol.id]);

      // Empty array guards
      expect(await fixture.repos.kanbanTickets.deleteMany([])).toBe(0);
      expect(
        await fixture.repos.kanbanTickets.deleteByProjectAndStatuses(projectA1Id, []),
      ).toBe(0);

      // delete, deleteMany, deleteByProjectAndStatuses with cascade
      expect(await fixture.repos.kanbanTickets.delete(t1.id)).toBe(true);
      expect(await fixture.repos.kanbanTickets.delete(t1.id)).toBe(false);
      expect(await fixture.repos.ticketCollaboration.findCommentById(c1.id)).toBeNull();
      expect(
        await fixture.repos.kanbanTickets.deleteByProjectAndStatuses(projectA1Id, [
          colDone.id,
          `col_cmp_${projectA1Id}`,
        ]),
      ).toBe(2);
      expect(await fixture.repos.kanbanTickets.deleteMany([t0.id, 'missing'])).toBe(1);
    });

    it('handles ticketCollaboration assignees dedupe/clear, watchers toggle, and comments CRUD', async () => {
      const col = await fixture.repos.kanbanColumns.create({
        id: `col_todo_${projectA1Id}`,
        name: 'Todo',
        projectId: projectA1Id,
        position: 0,
      });
      const ticket = await fixture.repos.kanbanTickets.create({
        title: 'Collab Ticket',
        projectId: projectA1Id,
        authorId: userId,
        status: col.id,
        position: 0,
      });

      const replaced = await fixture.repos.ticketCollaboration.replaceAssignees(
        ticket.id,
        [userId, userId, otherUserId],
      );
      expect(replaced).toHaveLength(2);
      expect(
        await fixture.repos.ticketCollaboration.findAssigneesByTicketIds([]),
      ).toEqual([]);
      const loaded =
        await fixture.repos.ticketCollaboration.findAssigneesByTicketIds([ticket.id]);
      expect(loaded.map((a) => a.user.id).sort()).toEqual(
        [userId, otherUserId].sort(),
      );

      expect(
        await fixture.repos.ticketCollaboration.replaceAssignees(ticket.id, []),
      ).toEqual([]);
      expect(
        await fixture.repos.ticketCollaboration.findAssigneesByTicketIds([ticket.id]),
      ).toEqual([]);

      expect(
        await fixture.repos.ticketCollaboration.toggleWatcher(ticket.id, userId),
      ).toEqual({ added: true });
      expect(
        await fixture.repos.ticketCollaboration.findWatcherUserIds(ticket.id),
      ).toEqual([userId]);
      expect(
        await fixture.repos.ticketCollaboration.toggleWatcher(ticket.id, userId),
      ).toEqual({ added: false });
      expect(
        await fixture.repos.ticketCollaboration.findWatcherUserIds(ticket.id),
      ).toEqual([]);

      const comment = await fixture.repos.ticketCollaboration.addComment({
        ticketId: ticket.id,
        authorId: userId,
        content: 'Note',
      });
      expect(comment.author.id).toBe(userId);
      expect(
        (await fixture.repos.ticketCollaboration.findCommentById(comment.id))?.content,
      ).toBe('Note');
      expect(
        await fixture.repos.ticketCollaboration.deleteComment(comment.id),
      ).toBe(true);
      expect(
        await fixture.repos.ticketCollaboration.deleteComment(comment.id),
      ).toBe(false);
    });

    it('handles ticketLinks add/remove attachments, documents, and fokeras', async () => {
      const col = await fixture.repos.kanbanColumns.create({
        id: `col_todo_${projectA1Id}`,
        name: 'Todo',
        projectId: projectA1Id,
        position: 0,
      });
      const ticket = await fixture.repos.kanbanTickets.create({
        title: 'Links Ticket',
        projectId: projectA1Id,
        authorId: userId,
        status: col.id,
        position: 0,
      });

      const att = await fixture.repos.ticketLinks.addAttachment(ticket.id, uploadId);
      expect(att.uploadId).toBe(uploadId);
      expect(
        await fixture.repos.ticketLinks.removeAttachment(ticket.id, uploadId),
      ).toBe(true);
      expect(
        await fixture.repos.ticketLinks.removeAttachment(ticket.id, uploadId),
      ).toBe(false);

      const docLink = await fixture.repos.ticketLinks.linkDocument(
        ticket.id,
        documentId,
      );
      expect(docLink.documentId).toBe(documentId);
      expect(
        await fixture.repos.ticketLinks.unlinkDocument(ticket.id, documentId),
      ).toBe(true);
      expect(
        await fixture.repos.ticketLinks.unlinkDocument(ticket.id, documentId),
      ).toBe(false);

      const fokLink = await fixture.repos.ticketLinks.linkFokera(
        ticket.id,
        fokeraId,
      );
      expect(fokLink.fokeraId).toBe(fokeraId);
      expect(
        await fixture.repos.ticketLinks.unlinkFokera(ticket.id, fokeraId),
      ).toBe(true);
      expect(
        await fixture.repos.ticketLinks.unlinkFokera(ticket.id, fokeraId),
      ).toBe(false);
    });

    it('rolls back Wave 2C mutations inside unitOfWork on failure', async () => {
      const col = await fixture.repos.kanbanColumns.create({
        name: 'Initial',
        projectId: projectA1Id,
        position: 0,
      });

      await expect(
        fixture.unitOfWork.run(async (txRepos) => {
          await txRepos.kanbanColumns.update(col.id, { name: 'Mutated' });
          await txRepos.kanbanTickets.create({
            id: 'rolled_back_ticket',
            title: 'Should rollback',
            projectId: projectA1Id,
            authorId: userId,
            status: col.id,
            position: 0,
          });
          throw new Error('force rollback');
        }),
      ).rejects.toThrow('force rollback');

      expect((await fixture.repos.kanbanColumns.findById(col.id))?.name).toBe(
        'Initial',
      );
      expect(
        await fixture.repos.kanbanTickets.findById('rolled_back_ticket'),
      ).toBeNull();
    });
  });
}
