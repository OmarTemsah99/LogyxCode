import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { BoardType, TicketPriority } from '../domain/entities.js';
import type { CoreRepositories, UnitOfWork } from '../ports/persistence.port.js';

export interface Wave2dSeedData {
  userId: string;
  otherUserId: string;
  emailOnlyActorId: string;
  missingActorId: string;
  orgAId: string;
  orgBId: string;
  projectA1Id: string;
  projectA2Id: string;
  projectB1Id: string;
}

export interface Wave2dSessionSeed {
  id: string;
  userId: string;
  activeOrganizationId: string | null;
  updatedAt: Date;
}

export interface Wave2dRepositoryContractFixture {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  seedWave2dWorkspace(seed: Wave2dSeedData): Promise<void>;
  seedSession(session: Wave2dSessionSeed): Promise<void>;
  advanceTime?(ms: number): void;
  dispose(): Promise<void>;
}

export function defineWave2dRepositoryContractTests(
  suiteName: string,
  createFixture: () => Promise<Wave2dRepositoryContractFixture>,
): void {
  describe(`${suiteName} – Wave 2D Repository Contract`, () => {
    let fixture: Wave2dRepositoryContractFixture;
    const userId = 'u_w2d_1';
    const otherUserId = 'u_w2d_2';
    const emailOnlyActorId = 'u_w2d_email_only';
    const missingActorId = 'u_w2d_missing';
    const orgAId = 'org_w2d_a';
    const orgBId = 'org_w2d_b';
    const projectA1Id = 'proj_w2d_a1';
    const projectA2Id = 'proj_w2d_a2';
    const projectB1Id = 'proj_w2d_b1';

    beforeEach(async () => {
      fixture = await createFixture();
      await fixture.seedWave2dWorkspace({
        userId,
        otherUserId,
        emailOnlyActorId,
        missingActorId,
        orgAId,
        orgBId,
        projectA1Id,
        projectA2Id,
        projectB1Id,
      });
    });

    afterEach(async () => {
      await fixture.dispose();
    });

    it('handles notifications create, createMany, list ordering/limit, exists, deleteByIdForUser, and deleteAllByUser', async () => {
      expect(await fixture.repos.notifications.createMany([])).toEqual([]);

      const single = await fixture.repos.notifications.create({
        userId,
        actorId: otherUserId,
        type: 'DOC_UPDATED',
        message: 'Edited doc',
        action: 'OPEN_DOC',
        docId: 'doc_1',
        docName: 'Spec',
        metadata: { version: 2 },
      });
      expect(single.actorName).toBe('Wave2D Actor');
      expect(single.metadata).toEqual({ version: 2 });
      expect(single.read).toBe(false);

      fixture.advanceTime?.(1000);
      const batch = await fixture.repos.notifications.createMany([
        {
          userId,
          actorId: emailOnlyActorId,
          type: 'TICKET_ASSIGNED',
          message: 'Assigned ticket',
          action: 'OPEN_TICKET',
          ticketId: 't_1',
        },
        {
          userId,
          actorId: otherUserId,
          type: 'SYSTEM',
          message: 'System note',
          action: 'NONE',
        },
        {
          userId: otherUserId,
          actorId: userId,
          type: 'DOC_UPDATED',
          message: 'Other user note',
          action: 'OPEN_DOC',
          docId: 'doc_2',
        },
      ]);
      expect(batch).toHaveLength(3);
      expect(batch[0]?.actorName).toBe('emailonly@logyx.dev');
      expect(batch[1]?.actorName).toBe('Wave2D Actor');
      expect(batch[2]?.actorName).toBe('Wave2D User');

      const allForUser = await fixture.repos.notifications.listByUser(userId);
      expect(allForUser).toHaveLength(3);
      expect(allForUser[2]?.id).toBe(single.id);

      const limited = await fixture.repos.notifications.listByUser(userId, 2);
      expect(limited).toHaveLength(2);

      expect(
        await fixture.repos.notifications.exists({
          actorId: otherUserId,
          type: 'DOC_UPDATED',
          docId: 'doc_1',
        }),
      ).toBe(true);
      expect(
        await fixture.repos.notifications.exists({
          actorId: otherUserId,
          type: 'DOC_UPDATED',
          docId: 'doc_other',
        }),
      ).toBe(false);
      expect(
        await fixture.repos.notifications.exists({
          actorId: otherUserId,
          type: 'DOC_UPDATED',
        }),
      ).toBe(true);

      expect(
        await fixture.repos.notifications.deleteByIdForUser(single.id, otherUserId),
      ).toBeNull();
      expect(
        await fixture.repos.notifications.deleteByIdForUser('missing_id', userId),
      ).toBeNull();

      const deleted = await fixture.repos.notifications.deleteByIdForUser(
        single.id,
        userId,
      );
      expect(deleted?.id).toBe(single.id);
      expect(await fixture.repos.notifications.listByUser(userId)).toHaveLength(2);

      expect(await fixture.repos.notifications.deleteAllByUser(userId)).toBe(2);
      expect(await fixture.repos.notifications.listByUser(userId)).toEqual([]);
      expect(await fixture.repos.notifications.listByUser(otherUserId)).toHaveLength(1);
    });

    it('handles workspaceSearch searchEntities across all 5 types with org scoping, soft-delete exclusion, and limit', async () => {
      expect(
        await fixture.repos.workspaceSearch.searchEntities({
          organizationIds: [],
          query: 'alpha',
          limit: 10,
        }),
      ).toEqual([]);

      const deletedProject = await fixture.repos.projects.create({
        name: 'Alpha Deleted Project',
        organizationId: orgAId,
        authorId: userId,
      });
      await fixture.repos.projects.softDelete(deletedProject.id, new Date('2026-01-02T00:00:00.000Z'));

      fixture.advanceTime?.(1000);
      const folderA = await fixture.repos.folders.create({
        name: 'Alpha Folder',
        projectId: projectA1Id,
        authorId: userId,
      });
      const deletedFolder = await fixture.repos.folders.create({
        name: 'Alpha Deleted Folder',
        projectId: projectA1Id,
        authorId: userId,
      });
      await fixture.repos.folders.softDelete(deletedFolder.id, new Date('2026-01-02T00:00:00.000Z'));
      await fixture.repos.folders.create({
        name: 'Alpha Org B Folder',
        projectId: projectB1Id,
        authorId: otherUserId,
      });

      fixture.advanceTime?.(1000);
      const docA = await fixture.repos.documents.create({
        name: 'Architecture Notes',
        rawContent: 'Detailed alpha blueprint explaining search indexing',
        authorId: userId,
        projectId: projectA1Id,
      });
      const deletedDoc = await fixture.repos.documents.create({
        name: 'Alpha Deleted Doc',
        authorId: userId,
        projectId: projectA1Id,
      });
      await fixture.repos.documents.softDelete(deletedDoc.id, new Date('2026-01-02T00:00:00.000Z'));

      fixture.advanceTime?.(1000);
      const colTodoA1 = await fixture.repos.kanbanColumns.create({
        id: 'col_todo',
        name: 'Todo',
        projectId: projectA1Id,
        position: 0,
      });
      const ticketA = await fixture.repos.kanbanTickets.create({
        title: 'Alpha Ship Milestone',
        projectId: projectA1Id,
        authorId: userId,
        status: colTodoA1.id,
        priority: TicketPriority.HIGH,
        position: 0,
      });

      fixture.advanceTime?.(1000);
      const boardA = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });
      const fokeraA = await fixture.repos.fokeras.create({
        thoughtsBoardId: boardA.id,
        name: 'Alpha Idea Node',
        positionX: 0,
        positionY: 0,
      });
      const personalBoard = await fixture.repos.thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId,
      });
      await fixture.repos.fokeras.create({
        thoughtsBoardId: personalBoard.id,
        name: 'Alpha Personal Hidden',
        positionX: 0,
        positionY: 0,
      });

      const all = await fixture.repos.workspaceSearch.searchEntities({
        organizationIds: [orgAId],
        query: 'alpha',
        limit: 20,
      });
      expect(all.map((r) => r.type)).toEqual([
        'fokera',
        'ticket',
        'document',
        'folder',
        'project',
      ]);
      expect(all[0]?.id).toBe(fokeraA.id);
      expect(all[1]?.excerpt).toBe('[col_todo] [HIGH] Alpha Ship Milestone');
      expect(all[2]?.id).toBe(docA.id);
      expect(all[2]?.excerpt).toContain('alpha blueprint');
      expect(all[3]?.id).toBe(folderA.id);
      expect(all[4]?.id).toBe(projectA1Id);

      const onlyTickets = await fixture.repos.workspaceSearch.searchEntities({
        organizationIds: [orgAId],
        query: 'alpha',
        entityType: 'ticket',
        limit: 10,
      });
      expect(onlyTickets).toHaveLength(1);
      expect(onlyTickets[0]?.id).toBe(ticketA.id);

      const capped = await fixture.repos.workspaceSearch.searchEntities({
        organizationIds: [orgAId],
        query: 'alpha',
        limit: 2,
      });
      expect(capped).toHaveLength(2);
    });

    it('handles workspaceSearch resolveResource, findLatestActiveOrganizationId, and listRecentActivity', async () => {
      expect(
        await fixture.repos.workspaceSearch.findLatestActiveOrganizationId(userId),
      ).toBeNull();
      await fixture.seedSession({
        id: 'sess_old',
        userId,
        activeOrganizationId: orgBId,
        updatedAt: new Date('2026-01-01T01:00:00.000Z'),
      });
      await fixture.seedSession({
        id: 'sess_new',
        userId,
        activeOrganizationId: orgAId,
        updatedAt: new Date('2026-01-01T02:00:00.000Z'),
      });
      expect(
        await fixture.repos.workspaceSearch.findLatestActiveOrganizationId(userId),
      ).toBe(orgAId);

      const folderA1 = await fixture.repos.folders.create({
        name: 'Shared Folder',
        projectId: projectA1Id,
        authorId: userId,
      });
      fixture.advanceTime?.(1000);
      const folderA2 = await fixture.repos.folders.create({
        name: 'Shared Folder',
        projectId: projectA2Id,
        authorId: userId,
      });
      const deletedDoc = await fixture.repos.documents.create({
        name: 'Deleted Roadmap',
        authorId: userId,
        projectId: projectA1Id,
      });
      await fixture.repos.documents.softDelete(deletedDoc.id, new Date('2026-01-02T00:00:00.000Z'));

      const docA1 = await fixture.repos.documents.create({
        name: 'Product Roadmap',
        authorId: otherUserId,
        projectId: projectA1Id,
      });
      await fixture.repos.documents.update(docA1.id, { updatedBy: userId });

      const colTodoA2 = await fixture.repos.kanbanColumns.create({
        id: 'col_todo_a2',
        name: 'Todo',
        projectId: projectA2Id,
        position: 0,
      });
      const ticketA2 = await fixture.repos.kanbanTickets.create({
        title: 'Roadmap Followup',
        projectId: projectA2Id,
        authorId: userId,
        status: colTodoA2.id,
        position: 0,
      });

      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: 'org-a',
          type: 'workspace',
          treatAsId: false,
        }),
      ).toEqual({ id: orgAId, name: 'Alpha Workspace' });
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: orgBId,
          type: 'workspace',
          treatAsId: true,
        }),
      ).toBeNull();
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: projectA1Id,
          type: 'project',
          treatAsId: true,
        }),
      ).toMatchObject({ id: projectA1Id });
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: 'shared',
          type: 'folder',
          treatAsId: false,
        }),
      ).toEqual({ id: folderA2.id, name: 'Shared Folder' });
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: 'shared',
          type: 'folder',
          projectId: projectA1Id,
          treatAsId: false,
        }),
      ).toEqual({ id: folderA1.id, name: 'Shared Folder' });
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: 'roadmap',
          type: 'document',
          treatAsId: false,
        }),
      ).toEqual({ id: docA1.id, name: 'Product Roadmap' });
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: deletedDoc.id,
          type: 'document',
          treatAsId: true,
        }),
      ).toBeNull();
      expect(
        await fixture.repos.workspaceSearch.resolveResource({
          organizationIds: [orgAId],
          hint: 'followup',
          type: 'ticket',
          treatAsId: false,
        }),
      ).toEqual({ id: ticketA2.id, name: 'Roadmap Followup' });

      expect(
        await fixture.repos.workspaceSearch.listRecentActivity({
          userId,
          organizationIds: [],
        }),
      ).toEqual([]);

      for (let i = 0; i < 10; i++) {
        fixture.advanceTime?.(10);
        await fixture.repos.documents.create({
          name: `Recent Doc ${i}`,
          authorId: userId,
          projectId: projectA1Id,
        });
      }
      const colTodoRecent = await fixture.repos.kanbanColumns.create({
        id: 'col_todo_a1',
        name: 'Todo',
        projectId: projectA1Id,
        position: 0,
      });
      for (let i = 0; i < 10; i++) {
        fixture.advanceTime?.(10);
        await fixture.repos.kanbanTickets.create({
          title: `Recent Ticket ${i}`,
          projectId: projectA1Id,
          authorId: userId,
          status: colTodoRecent.id,
          position: i,
        });
      }
      await fixture.repos.documents.create({
        name: 'Org B Doc',
        authorId: userId,
        projectId: projectB1Id,
      });

      const recent = await fixture.repos.workspaceSearch.listRecentActivity({
        userId,
        organizationIds: [orgAId],
      });
      expect(recent).toHaveLength(15);
      expect(recent.some((item) => item.title === 'Org B Doc')).toBe(false);
      expect(recent[0]!.updatedAt >= recent[14]!.updatedAt).toBe(true);
    });

    it('handles entityBatch loaders, empty array guards, and active document counts', async () => {
      expect(await fixture.repos.entityBatch.findFokerasByBubbleIds([])).toEqual([]);
      expect(await fixture.repos.entityBatch.findSubBubblesByBubbleIds([])).toEqual([]);
      expect(await fixture.repos.entityBatch.findFokerasByBoardIds([])).toEqual([]);
      expect(await fixture.repos.entityBatch.findBubblesByBoardIds([])).toEqual([]);
      expect(
        await fixture.repos.entityBatch.countActiveDocumentsByProjectIds([]),
      ).toEqual({});

      const board = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });
      const parentBubble = await fixture.repos.thoughtBubbles.create({
        thoughtsBoardId: board.id,
        label: 'Parent',
        positionX: 0,
        positionY: 0,
      });
      const childBubble = await fixture.repos.thoughtBubbles.create({
        thoughtsBoardId: board.id,
        label: 'Child',
        positionX: 10,
        positionY: 10,
        thoughtBubbleId: parentBubble.id,
      });
      const fokera = await fixture.repos.fokeras.create({
        thoughtsBoardId: board.id,
        name: 'Node',
        positionX: 1,
        positionY: 2,
        thoughtBubbleId: parentBubble.id,
      });

      expect(
        (await fixture.repos.entityBatch.findFokerasByBubbleIds([parentBubble.id])).map(
          (f) => f.id,
        ),
      ).toEqual([fokera.id]);
      expect(
        (await fixture.repos.entityBatch.findSubBubblesByBubbleIds([parentBubble.id])).map(
          (b) => b.id,
        ),
      ).toEqual([childBubble.id]);
      expect(
        (await fixture.repos.entityBatch.findFokerasByBoardIds([board.id])).map(
          (f) => f.id,
        ),
      ).toEqual([fokera.id]);
      expect(
        (await fixture.repos.entityBatch.findBubblesByBoardIds([board.id]))
          .map((b) => b.id)
          .sort(),
      ).toEqual([childBubble.id, parentBubble.id].sort());

      await fixture.repos.documents.create({
        name: 'Active 1',
        authorId: userId,
        projectId: projectA1Id,
      });
      await fixture.repos.documents.create({
        name: 'Active 2',
        authorId: userId,
        projectId: projectA1Id,
      });
      const deleted = await fixture.repos.documents.create({
        name: 'Deleted',
        authorId: userId,
        projectId: projectA1Id,
      });
      await fixture.repos.documents.softDelete(deleted.id, new Date('2026-01-02T00:00:00.000Z'));

      const counts = await fixture.repos.entityBatch.countActiveDocumentsByProjectIds([
        projectA1Id,
        projectA2Id,
      ]);
      expect(counts[projectA1Id]).toBe(2);
      expect(counts[projectA2Id] ?? 0).toBe(0);
    });
  });
}
