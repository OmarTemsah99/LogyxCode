import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { BoardType } from '../domain/entities.js';
import type { CoreRepositories, UnitOfWork } from '../ports/persistence.port.js';

export interface Wave2bRepositoryContractFixture {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  seedWorkspace(seed: {
    userId: string;
    otherUserId: string;
    orgAId: string;
    orgBId: string;
    projectA1Id: string;
    projectA2Id: string;
    projectB1Id: string;
  }): Promise<void>;
  advanceTime?(ms: number): void;
  dispose(): Promise<void>;
}

export function defineWave2bRepositoryContractTests(
  suiteName: string,
  createFixture: () => Promise<Wave2bRepositoryContractFixture>,
): void {
  describe(`${suiteName} – Wave 2B Repository Contract`, () => {
    let fixture: Wave2bRepositoryContractFixture;
    const userId = 'u_w2b_1';
    const otherUserId = 'u_w2b_2';
    const orgAId = 'org_w2b_a';
    const orgBId = 'org_w2b_b';
    const projectA1Id = 'proj_w2b_a1';
    const projectA2Id = 'proj_w2b_a2';
    const projectB1Id = 'proj_w2b_b1';

    beforeEach(async () => {
      fixture = await createFixture();
      await fixture.seedWorkspace({
        userId,
        otherUserId,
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

    it('handles thoughtsBoards CRUD, findByIds, personal/team lookup, and public-only shareToken', async () => {
      const teamBoard = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });
      const personalBoard = await fixture.repos.thoughtsBoards.create({
        type: BoardType.PERSONAL,
        userId,
        shareToken: 'tok_priv',
        isPublic: false,
      });

      expect((await fixture.repos.thoughtsBoards.findById(teamBoard.id))?.type).toBe(
        BoardType.TEAM,
      );
      expect(
        (await fixture.repos.thoughtsBoards.findByProjectId(projectA1Id))?.id,
      ).toBe(teamBoard.id);
      expect(
        (await fixture.repos.thoughtsBoards.findPersonalByUserId(userId))?.id,
      ).toBe(personalBoard.id);
      expect(
        await fixture.repos.thoughtsBoards.findPersonalByUserId(otherUserId),
      ).toBeNull();

      const foundByIds = await fixture.repos.thoughtsBoards.findByIds([
        teamBoard.id,
        personalBoard.id,
        'missing_board',
      ]);
      expect(foundByIds).toHaveLength(2);

      // Private board must NOT be returned by shareToken lookup
      expect(
        await fixture.repos.thoughtsBoards.findByShareToken('tok_priv'),
      ).toBeNull();

      const updated = await fixture.repos.thoughtsBoards.update(personalBoard.id, {
        isPublic: true,
        strings: [{ fromFokeraId: 'f1', toFokeraId: 'f2' }],
        seq: 4,
        engineVersion: 2,
      });
      expect(updated.isPublic).toBe(true);
      expect(updated.seq).toBe(4);
      expect(updated.engineVersion).toBe(2);
      expect(
        (await fixture.repos.thoughtsBoards.findByShareToken('tok_priv'))?.id,
      ).toBe(personalBoard.id);
    });

    it('handles boardElements create, createMany, listByBoard, update, deleteById, and deleteByBoard', async () => {
      const boardA = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });
      const boardB = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA2Id,
      });

      const el1 = await fixture.repos.boardElements.create({
        id: 'el_1',
        thoughtsBoardId: boardA.id,
        type: 'card',
        index: 'a0001',
        data: { title: 'Card 1' },
        version: 1,
        versionNonce: 10,
        seq: 1,
        isDeleted: false,
        createdById: userId,
      });
      await fixture.repos.boardElements.createMany([
        {
          id: 'el_2',
          thoughtsBoardId: boardA.id,
          type: 'container',
          index: 'a0002',
          data: { label: 'Box' },
          version: 1,
          versionNonce: 20,
          seq: 2,
          isDeleted: false,
        },
        {
          id: 'el_3',
          thoughtsBoardId: boardB.id,
          type: 'card',
          index: 'a0001',
          data: { title: 'Other' },
          version: 1,
          versionNonce: 30,
          seq: 1,
          isDeleted: false,
        },
      ]);

      expect(await fixture.repos.boardElements.listByBoard(boardA.id)).toHaveLength(2);
      const updated = await fixture.repos.boardElements.update(el1.id, {
        data: { title: 'Card 1 Updated' },
        version: 2,
        seq: 3,
      });
      expect(updated.version).toBe(2);
      expect(updated.data).toEqual({ title: 'Card 1 Updated' });

      await fixture.repos.boardElements.deleteById('el_2');
      expect(await fixture.repos.boardElements.listByBoard(boardA.id)).toHaveLength(1);

      expect(await fixture.repos.boardElements.deleteByBoard(boardA.id)).toBe(1);
      expect(await fixture.repos.boardElements.listByBoard(boardA.id)).toHaveLength(0);
      expect(await fixture.repos.boardElements.listByBoard(boardB.id)).toHaveLength(1);
    });

    it('handles thoughtBubbles hierarchy clearing, findByIds, and batch deletes', async () => {
      const board = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });

      const parent = await fixture.repos.thoughtBubbles.create({
        thoughtsBoardId: board.id,
        label: 'Parent',
        positionX: 0,
        positionY: 0,
      });
      const [child1, child2] = await fixture.repos.thoughtBubbles.createMany([
        {
          thoughtsBoardId: board.id,
          label: 'Child 1',
          positionX: 10,
          positionY: 10,
          thoughtBubbleId: parent.id,
        },
        {
          thoughtsBoardId: board.id,
          label: 'Child 2',
          positionX: 20,
          positionY: 20,
          thoughtBubbleId: parent.id,
        },
      ]);

      expect(await fixture.repos.thoughtBubbles.findById(parent.id)).not.toBeNull();
      expect(
        await fixture.repos.thoughtBubbles.findByIds([parent.id, child1!.id, 'missing']),
      ).toHaveLength(2);
      expect(await fixture.repos.thoughtBubbles.listByBoard(board.id)).toHaveLength(3);

      const renamed = await fixture.repos.thoughtBubbles.update(child1!.id, {
        label: 'Renamed Child 1',
        color: '#ff0000',
      });
      expect(renamed.label).toBe('Renamed Child 1');
      expect(renamed.color).toBe('#ff0000');

      expect(await fixture.repos.thoughtBubbles.clearParentReference([parent.id])).toBe(2);
      expect(
        (await fixture.repos.thoughtBubbles.findById(child1!.id))?.thoughtBubbleId,
      ).toBeNull();

      await fixture.repos.thoughtBubbles.deleteById(parent.id);
      expect(await fixture.repos.thoughtBubbles.deleteByIds([child1!.id])).toBe(1);
      expect(await fixture.repos.thoughtBubbles.deleteByBoard(board.id)).toBe(1);
      expect(await fixture.repos.thoughtBubbles.listByBoard(board.id)).toHaveLength(0);
      expect(child2).toBeDefined();
    });

    it('handles fokeras lookups, listByWorkspace ordering/filtering/includeContent, and bulk deletes', async () => {
      const boardA1 = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
      });
      const boardA2 = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA2Id,
      });
      const boardB1 = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectB1Id,
      });

      const bubble = await fixture.repos.thoughtBubbles.create({
        thoughtsBoardId: boardA1.id,
        label: 'Cluster',
        positionX: 0,
        positionY: 0,
      });

      const f1 = await fixture.repos.fokeras.create({
        thoughtsBoardId: boardA1.id,
        elementId: 'card_1',
        name: 'First',
        content: [{ type: 'paragraph', content: 'secret-1' }],
        positionX: 1,
        positionY: 2,
        thoughtBubbleId: bubble.id,
      });
      fixture.advanceTime?.(1000);
      const [f2] = await fixture.repos.fokeras.createMany([
        {
          thoughtsBoardId: boardA2.id,
          elementId: 'card_2',
          name: 'Second',
          content: [{ type: 'paragraph', content: 'secret-2' }],
          positionX: 3,
          positionY: 4,
        },
        {
          thoughtsBoardId: boardB1.id,
          name: 'Other Org',
          positionX: 5,
          positionY: 6,
        },
      ]);

      expect((await fixture.repos.fokeras.findByElementId('card_1'))?.id).toBe(f1.id);
      expect(
        await fixture.repos.fokeras.findByElementIds(['card_1', 'card_2', 'missing']),
      ).toHaveLength(2);
      expect(await fixture.repos.fokeras.findByIds([f1.id, f2!.id])).toHaveLength(2);

      const withoutContent = await fixture.repos.fokeras.listByWorkspace({
        organizationId: orgAId,
        includeContent: false,
      });
      expect(withoutContent).toHaveLength(2);
      expect(withoutContent[0]?.createdAt.getTime()).toBeGreaterThanOrEqual(
        withoutContent[1]?.createdAt.getTime() ?? 0,
      );
      expect(withoutContent[0]?.content).toBeUndefined();

      const filteredWithContent = await fixture.repos.fokeras.listByWorkspace({
        organizationId: orgAId,
        projectId: projectA1Id,
        includeContent: true,
      });
      expect(filteredWithContent).toHaveLength(1);
      expect(filteredWithContent[0]?.content).toEqual([
        { type: 'paragraph', content: 'secret-1' },
      ]);

      expect(await fixture.repos.fokeras.clearBubbleReference([bubble.id])).toBe(1);
      expect((await fixture.repos.fokeras.findById(f1.id))?.thoughtBubbleId).toBeNull();

      await fixture.repos.fokeras.update(f1.id, { thoughtBubbleId: bubble.id });
      expect(await fixture.repos.fokeras.deleteByBubbleIds([bubble.id])).toBe(1);
      expect(await fixture.repos.fokeras.findById(f1.id)).toBeNull();

      await fixture.repos.fokeras.deleteByElementId('card_2');
      expect(await fixture.repos.fokeras.findByElementId('card_2')).toBeNull();

      expect(await fixture.repos.fokeras.deleteByBoard(boardB1.id)).toBe(1);
      expect(await fixture.repos.fokeras.listByBoard(boardB1.id)).toHaveLength(0);
    });

    it('rolls back Wave 2B mutations inside unitOfWork on failure', async () => {
      const board = await fixture.repos.thoughtsBoards.create({
        type: BoardType.TEAM,
        projectId: projectA1Id,
        seq: 1,
      });

      await expect(
        fixture.unitOfWork.run(async (txRepos) => {
          await txRepos.thoughtsBoards.update(board.id, { seq: 99 });
          await txRepos.boardElements.create({
            id: 'rolled_back_el',
            thoughtsBoardId: board.id,
            type: 'card',
            index: 'a0001',
            data: {},
            version: 1,
            versionNonce: 1,
            seq: 2,
            isDeleted: false,
          });
          await txRepos.thoughtBubbles.create({
            id: 'rolled_back_bubble',
            thoughtsBoardId: board.id,
            positionX: 0,
            positionY: 0,
          });
          await txRepos.fokeras.create({
            id: 'rolled_back_fokera',
            thoughtsBoardId: board.id,
            positionX: 0,
            positionY: 0,
          });
          throw new Error('force rollback');
        }),
      ).rejects.toThrow('force rollback');

      expect((await fixture.repos.thoughtsBoards.findById(board.id))?.seq).toBe(1);
      expect(await fixture.repos.boardElements.listByBoard(board.id)).toHaveLength(0);
      expect(await fixture.repos.thoughtBubbles.listByBoard(board.id)).toHaveLength(0);
      expect(await fixture.repos.fokeras.listByBoard(board.id)).toHaveLength(0);
    });
  });
}
