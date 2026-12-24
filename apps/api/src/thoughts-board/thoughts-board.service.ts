import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { Prisma8Service } from '../prisma8.service.js';
import {
  hasMinimumRole,
  type WorkspaceRole,
} from '../organizations/workspace-roles.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { BoardType } from '../common/enums/db-enums.js';
import { RedStringInput } from './dto/red-string.input.js';
import { transferPersonalBoardElements } from './personal-board-elements-transfer.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type ThoughtsBoardRecord = Scalars<Models.public_ThoughtsBoard> & {
  type: BoardType;
};
export type ThoughtBubbleRecord = Scalars<Models.public_ThoughtBubble>;
export type FokeraRecord = Scalars<Models.public_Fokera>;

export function toBoardRecord(record: any): ThoughtsBoardRecord {
  if (!record) return record;
  return {
    ...record,
    type: (record.type || record._type) as BoardType,
    updatedAt: record.updatedAt ? new Date(record.updatedAt as string | number | Date) : record.updatedAt,
  };
}

@Injectable()
export class ThoughtsBoardService {
  constructor(
    private prisma8: Prisma8Service,
    private notificationService: NotificationService,
  ) {}

  async getOrCreateBoard(projectId: string): Promise<ThoughtsBoardRecord> {
    const existing = await this.prisma8.orm.public.ThoughtsBoard.first({
      projectId,
    });
    if (existing) return toBoardRecord(existing);

    const created = await (this.prisma8.orm.public.ThoughtsBoard as any).create({
      projectId,
      _type: BoardType.TEAM,
    });
    return toBoardRecord(created);
  }

  async getOrCreatePersonalBoard(
    userId: string,
  ): Promise<ThoughtsBoardRecord> {
    const existing = await (this.prisma8.orm.public.ThoughtsBoard as any).where({
      userId,
      _type: BoardType.PERSONAL,
    }).first();
    if (existing) return toBoardRecord(existing);

    const created = await (this.prisma8.orm.public.ThoughtsBoard as any).create({
      userId,
      _type: BoardType.PERSONAL,
    });
    return toBoardRecord(created);
  }

  async findByShareToken(
    shareToken: string,
  ): Promise<ThoughtsBoardRecord | null> {
    const board = await this.prisma8.orm.public.ThoughtsBoard.first({
      shareToken,
    });
    if (!board || !board.isPublic) return null;
    return toBoardRecord(board);
  }

  public async checkReadPermission(
    boardId: string,
    userId: string,
  ): Promise<void> {
    return this.checkEditPermission(boardId, userId, 'viewer');
  }

  public async checkEditPermission(
    boardId: string,
    userId: string,
    minRole: WorkspaceRole = 'member',
  ): Promise<void> {
    const board = await this.prisma8.orm.public.ThoughtsBoard.first({
      id: boardId,
    });

    if (!board) throw new NotFoundException('Board not found');

    const boardType = (board as any).type ?? (board as any)._type;

    if (boardType === BoardType.PERSONAL) {
      if (board.userId !== userId) {
        throw new ForbiddenException('Only the owner can modify this board');
      }
    } else if (boardType === BoardType.TEAM) {
      if (!board.projectId) {
        throw new ForbiddenException(
          'Internal error: Team board missing project',
        );
      }

      const project =
        (board as any).project ??
        (await this.prisma8.orm.public.Project.first({
          id: board.projectId,
        }));

      if (!project) {
        throw new ForbiddenException(
          'Internal error: Team board missing project',
        );
      }

      const member = await this.prisma8.orm.public.Member.where({
        organizationId: project.organizationId,
        userId: userId,
      }).first();

      if (!member) {
        throw new ForbiddenException(
          'You must be a member of the workspace to modify this board',
        );
      }

      if (member.role && !hasMinimumRole(member.role, minRole)) {
        throw new ForbiddenException(
          `Requires at least '${minRole}' role in this workspace to modify this board`,
        );
      }
    }
  }

  async toggleBoardPublic(
    boardId: string,
    userId: string,
    isPublic: boolean,
  ): Promise<ThoughtsBoardRecord> {
    const board = await this.prisma8.orm.public.ThoughtsBoard.first({
      id: boardId,
    });

    if (!board) throw new NotFoundException('Board not found');

    const boardType = (board as any).type ?? (board as any)._type;
    if (boardType === BoardType.TEAM) {
      throw new ForbiddenException('Team boards cannot be shared publicly');
    }

    if (board.userId !== userId) {
      throw new ForbiddenException('Only the owner can share this board');
    }

    const updated = await this.prisma8.orm.public.ThoughtsBoard.where({
      id: boardId,
    }).updateFirst({ isPublic });

    return toBoardRecord(updated);
  }

  async importFromPersonalBoard(
    userId: string,
    targetProjectId: string,
    fokeraIds?: string[],
    bubbleIds?: string[],
  ): Promise<ThoughtsBoardRecord> {
    const personalBoard = await (this.prisma8.orm.public.ThoughtsBoard as any).where({
      userId,
      _type: BoardType.PERSONAL,
    }).first();

    if (!personalBoard) throw new NotFoundException('Personal board not found');

    const targetBoard = await this.getOrCreateBoard(targetProjectId);

    await this.checkEditPermission(targetBoard.id, userId);

    const allBubbles = (await this.prisma8.orm.public.ThoughtBubble.where({
      thoughtsBoardId: personalBoard.id,
    }).all()) as unknown as ThoughtBubbleRecord[];

    const selectedFokeraIdsToFetch = new Set<string>();
    const selectedBubbleIdsToClone = new Set<string>();

    const hasFilters =
      (fokeraIds && fokeraIds.length > 0) ||
      (bubbleIds && bubbleIds.length > 0);

    if (hasFilters) {
      if (fokeraIds?.length) {
        fokeraIds.forEach((id) => selectedFokeraIdsToFetch.add(id));
      }

      if (bubbleIds?.length) {
        bubbleIds.forEach((id) => selectedBubbleIdsToClone.add(id));

        const bubblesByParentId = new Map<string, ThoughtBubbleRecord[]>();
        for (const b of allBubbles) {
          if (b.thoughtBubbleId) {
            let children = bubblesByParentId.get(b.thoughtBubbleId);
            if (!children) {
              children = [];
              bubblesByParentId.set(b.thoughtBubbleId, children);
            }
            children.push(b);
          }
        }

        const getDescendants = (bId: string) => {
          const children = bubblesByParentId.get(bId) || [];
          for (const child of children) {
            selectedBubbleIdsToClone.add(child.id);
            getDescendants(child.id);
          }
        };
        bubbleIds.forEach((id) => getDescendants(id));

        const childFokeras = (await this.prisma8.orm.public.Fokera.where({
          thoughtsBoardId: personalBoard.id,
        }).all()) as unknown as FokeraRecord[];

        childFokeras
          .filter(
            (f) =>
              f.thoughtBubbleId &&
              selectedBubbleIdsToClone.has(f.thoughtBubbleId),
          )
          .forEach((f) => selectedFokeraIdsToFetch.add(f.id));
      }
    }

    const allPersonalFokeras = (
      ((await this.prisma8.orm.public.Fokera.where({
        thoughtsBoardId: personalBoard.id,
      }).all()) as unknown as FokeraRecord[]) ?? []
    ).filter((f) => !(f as Record<string, unknown>).elementId);

    const fokerasToClone = hasFilters
      ? allPersonalFokeras.filter((f) => selectedFokeraIdsToFetch.has(f.id))
      : allPersonalFokeras;

    await (this.prisma8 as any).transaction(async (tx: any) => {
      const bubbleMap = new Map<string, string>();
      const fokeraMap = new Map<string, string>();

      const bubblesToClone = hasFilters
        ? (allBubbles || []).filter((b) => selectedBubbleIdsToClone.has(b.id))
        : allBubbles || [];

      const clonedBubbleIds = bubblesToClone.map((b) => b.id);
      const clonedFokeraIds = (fokerasToClone || []).map((f) => f.id);

      const currentTargetBoard = await tx.orm.public.ThoughtsBoard.first({
        id: targetBoard.id,
      });
      const existingStrings =
        ((currentTargetBoard?.strings ?? targetBoard.strings) as unknown as RedStringInput[]) || [];

      const sortedBubbles = this.sortBubblesByHierarchy(bubblesToClone);
      const newBubblesData = sortedBubbles.map((bubble) => {
        const newId = createId();
        const parentId = bubble.thoughtBubbleId
          ? (bubbleMap.get(bubble.thoughtBubbleId as string) ?? null)
          : null;

        bubbleMap.set(bubble.id as string, newId);

        return {
          id: newId,
          thoughtsBoardId: targetBoard.id,
          label: bubble.label,
          color: bubble.color,
          positionX: bubble.positionX,
          positionY: bubble.positionY,
          width: bubble.width,
          height: bubble.height,
          thoughtBubbleId: parentId,
        };
      });

      if (newBubblesData.length > 0) {
        await tx.orm.public.ThoughtBubble.createAll(newBubblesData);
      }

      const newFokerasData = (fokerasToClone || []).map((fokera) => {
        const newId = createId();
        fokeraMap.set(fokera.id as string, newId);

        return {
          id: newId,
          thoughtsBoardId: targetBoard.id,
          name: fokera.name,
          content: fokera.content as any,
          positionX: fokera.positionX,
          positionY: fokera.positionY,
          width: fokera.width,
          height: fokera.height,
          color: fokera.color,
          thoughtBubbleId: fokera.thoughtBubbleId
            ? (bubbleMap.get(fokera.thoughtBubbleId as string) ?? null)
            : null,
        };
      });

      if (newFokerasData.length > 0) {
        await tx.orm.public.Fokera.createAll(newFokerasData);
      }

      const personalStrings =
        (personalBoard.strings as unknown as RedStringInput[]) || [];
      const clonedStrings = personalStrings
        .map((s) => {
          const fromId = s.fromFokeraId ? fokeraMap.get(s.fromFokeraId) : null;
          const toId = s.toFokeraId ? fokeraMap.get(s.toFokeraId) : null;

          if (!fromId || !toId) return null;

          return {
            ...s,
            id: `edge-${fromId}-${toId}`,
            fromFokeraId: fromId,
            toFokeraId: toId,
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

      const mergedStrings = [...existingStrings, ...clonedStrings];

      await tx.orm.public.ThoughtsBoard.where({ id: targetBoard.id }).updateFirst({
        strings: mergedStrings as any,
      });

      if (clonedFokeraIds.length > 0) {
        await tx.orm.public.Fokera.where((f: any) =>
          f.id.in(clonedFokeraIds),
        ).deleteAll();
      }
      if (clonedBubbleIds.length > 0) {
        await tx.orm.public.ThoughtBubble.where((b: any) =>
          b.id.in(clonedBubbleIds),
        ).deleteAll();
      }

      const clonedFokeraIdsSet = new Set(clonedFokeraIds);
      const updatedPersonalStrings = personalStrings.filter(
        (s) =>
          !clonedFokeraIdsSet.has(s.fromFokeraId) &&
          !clonedFokeraIdsSet.has(s.toFokeraId),
      );

      await tx.orm.public.ThoughtsBoard.where({ id: personalBoard.id }).updateFirst({
        strings: updatedPersonalStrings as any,
      });
    });

    await transferPersonalBoardElements(
      this.prisma8,
      toBoardRecord(personalBoard),
      targetBoard,
      userId,
      fokeraIds,
      bubbleIds,
    );

    const refreshedTargetBoard =
      await this.prisma8.orm.public.ThoughtsBoard.first({
        id: targetBoard.id,
      });
    return toBoardRecord(refreshedTargetBoard ?? targetBoard);
  }

  private sortBubblesByHierarchy(
    bubbles: ThoughtBubbleRecord[],
  ): ThoughtBubbleRecord[] {
    const sorted: ThoughtBubbleRecord[] = [];
    const visited = new Set<string>();
    const map = new Map<string, ThoughtBubbleRecord>(
      bubbles.map((b) => [b.id, b]),
    );

    const visit = (id: string) => {
      if (visited.has(id)) return;
      const b = map.get(id);
      if (!b) return;
      if (b.thoughtBubbleId) visit(b.thoughtBubbleId);
      visited.add(id);
      sorted.push(b);
    };

    bubbles.forEach((b) => visit(b.id));
    return sorted;
  }

  async getBoardByProject(
    projectId: string,
  ): Promise<ThoughtsBoardRecord | null> {
    const board = await this.prisma8.orm.public.ThoughtsBoard.first({
      projectId,
    });
    return board ? toBoardRecord(board) : null;
  }

  async updateStrings(
    boardId: string,
    strings: RedStringInput[],
    actorId?: string,
  ): Promise<ThoughtsBoardRecord> {
    if (!actorId) throw new ForbiddenException('Authentication required');
    await this.checkEditPermission(boardId, actorId);

    const updatedBoard = await this.prisma8.orm.public.ThoughtsBoard.where({
      id: boardId,
    }).updateFirst({ strings: strings as any });

    const project =
      (updatedBoard as any).project ??
      (updatedBoard.projectId
        ? await this.prisma8.orm.public.Project.first({
            id: updatedBoard.projectId,
          })
        : null);

    if (actorId && updatedBoard.projectId && project) {
      const members = await this.prisma8.orm.public.Member.where({
        organizationId: project.organizationId,
      }).all();

      const recipientIds: string[] = [];
      for (const m of members) {
        if (m.userId !== actorId) {
          recipientIds.push(m.userId);
        }
      }

      await this.notificationService.createNotifications(
        {
          actorId,
          type: 'BOARD_UPDATED',
          projectId: updatedBoard.projectId,
          boardId: updatedBoard.id,
          action: 'updated',
          message: `updated thoughts board`,
        },
        recipientIds,
      );
    }

    return toBoardRecord(updatedBoard);
  }

  async clearBoard(boardId: string, actorId?: string): Promise<boolean> {
    if (!actorId) throw new ForbiddenException('Authentication required');
    await this.checkEditPermission(boardId, actorId, 'admin');

    const board = await this.prisma8.orm.public.ThoughtsBoard.first({
      id: boardId,
    });

    const project = board?.projectId
      ? (board as any).project ??
        (await this.prisma8.orm.public.Project.first({
          id: board.projectId,
        }))
      : null;

    await (this.prisma8 as any).transaction(async (tx: any) => {
      if (tx.orm.public.BoardElement) {
        await tx.orm.public.BoardElement.where({ thoughtsBoardId: boardId }).deleteAll();
      }
      await tx.orm.public.Fokera.where({ thoughtsBoardId: boardId }).deleteAll();
      await tx.orm.public.ThoughtBubble.where({
        thoughtsBoardId: boardId,
      }).deleteAll();
      await tx.orm.public.ThoughtsBoard.where({ id: boardId }).updateFirst({
        strings: [],
        seq: 0,
      });
    });

    if (actorId && board?.projectId && project) {
      const members = await this.prisma8.orm.public.Member.where({
        organizationId: project.organizationId,
      }).all();

      const recipientIds: string[] = [];
      for (const m of members) {
        if (m.userId !== actorId) {
          recipientIds.push(m.userId);
        }
      }

      await this.notificationService.createNotifications(
        {
          actorId,
          type: 'BOARD_UPDATED',
          projectId: board.projectId,
          boardId,
          action: 'cleared',
          message: `Thoughts board cleared in project`,
        },
        recipientIds,
      );
    }

    return true;
  }
}
