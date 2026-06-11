import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { PrismaService } from '../prisma.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import {
  ThoughtsBoard,
  BoardType,
  ThoughtBubble,
  Prisma,
} from '@prisma/client';
import { RedStringInput } from './dto/red-string.input.js';

@Injectable()
export class ThoughtsBoardService {
  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService,
  ) {}

  async getOrCreateBoard(projectId: string): Promise<ThoughtsBoard> {
    const existing = await this.prisma.thoughtsBoard.findUnique({
      where: { projectId },
    });
    if (existing) return existing;

    return this.prisma.thoughtsBoard.create({
      data: {
        projectId,
        type: BoardType.TEAM,
      },
    });
  }

  async getOrCreatePersonalBoard(userId: string): Promise<ThoughtsBoard> {
    const existing = await this.prisma.thoughtsBoard.findFirst({
      where: { userId, type: BoardType.PERSONAL },
    });
    if (existing) return existing;

    return this.prisma.thoughtsBoard.create({
      data: {
        userId,
        type: BoardType.PERSONAL,
      },
    });
  }

  async findByShareToken(shareToken: string): Promise<ThoughtsBoard | null> {
    const board = await this.prisma.thoughtsBoard.findUnique({
      where: { shareToken },
    });
    if (!board || !board.isPublic) return null;
    return board;
  }

  public async checkEditPermission(boardId: string, userId: string) {
    const board = await this.prisma.thoughtsBoard.findUnique({
      where: { id: boardId },
      // PERF: Replacing `include: { project: true }` with `select` to avoid fetching multi-megabyte payload like `strings` on every authorization check.
      select: {
        id: true,
        type: true,
        userId: true,
        projectId: true,
        project: { select: { organizationId: true } },
      },
    });

    if (!board) throw new NotFoundException('Board not found');

    if (board.type === BoardType.PERSONAL) {
      if (board.userId !== userId) {
        throw new ForbiddenException('Only the owner can modify this board');
      }
    } else if (board.type === BoardType.TEAM) {
      if (!board.projectId || !board.project) {
        throw new ForbiddenException(
          'Internal error: Team board missing project',
        );
      }

      const member = await this.prisma.member.findFirst({
        where: {
          organizationId: board.project.organizationId,
          userId: userId,
        },
      });

      if (!member) {
        throw new ForbiddenException(
          'You must be a member of the workspace to modify this board',
        );
      }
    }
  }

  async toggleBoardPublic(
    boardId: string,
    userId: string,
    isPublic: boolean,
  ): Promise<ThoughtsBoard> {
    const board = await this.prisma.thoughtsBoard.findUnique({
      where: { id: boardId },
    });

    if (!board) throw new NotFoundException('Board not found');

    if (board.type === BoardType.TEAM) {
      throw new ForbiddenException('Team boards cannot be shared publicly');
    }

    if (board.userId !== userId) {
      throw new ForbiddenException('Only the owner can share this board');
    }

    return this.prisma.thoughtsBoard.update({
      where: { id: boardId },
      data: { isPublic },
    });
  }

  async importFromPersonalBoard(
    userId: string,
    targetProjectId: string,
    fokeraIds?: string[],
    bubbleIds?: string[],
  ): Promise<ThoughtsBoard> {
    // PERF: Exclude 'fokeras' and 'bubbles' from this query to avoid overfetching large `content` payloads.
    // Instead, we fetch bubbles separately to calculate hierarchy, and fetch ONLY the selected Fokeras.
    const personalBoard = await this.prisma.thoughtsBoard.findFirst({
      where: { userId, type: BoardType.PERSONAL },
    });

    if (!personalBoard) throw new NotFoundException('Personal board not found');

    const targetBoard = await this.getOrCreateBoard(targetProjectId);

    // SECURITY: Prevent IDOR by ensuring the user has edit permission for the target board's project
    await this.checkEditPermission(targetBoard.id, userId);

    // Fetch all bubbles to calculate hierarchy (bubbles are small)
    const allBubbles = await this.prisma.thoughtBubble.findMany({
      where: { thoughtsBoardId: personalBoard.id },
    });

    // Determine the Fokera IDs to clone BEFORE fetching them
    let selectedFokeraIdsToFetch = new Set<string>();
    let selectedBubbleIdsToClone = new Set<string>();

    const hasFilters = (fokeraIds && fokeraIds.length > 0) || (bubbleIds && bubbleIds.length > 0);

    if (hasFilters) {
      if (fokeraIds?.length) {
        fokeraIds.forEach((id) => selectedFokeraIdsToFetch.add(id));
      }

      if (bubbleIds?.length) {
        bubbleIds.forEach((id) => selectedBubbleIdsToClone.add(id));

        // PERF: Replace O(n^2) nested `.filter` inside recursive getDescendants
        // with an O(n) pre-computed Map lookup to prevent CPU spikes on large boards.
        const bubblesByParentId = new Map<string, typeof allBubbles>();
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

        // Recursively find all child bubbles for selected bubbles
        const getDescendants = (bId: string) => {
          const children = bubblesByParentId.get(bId) || [];
          for (const child of children) {
            selectedBubbleIdsToClone.add(child.id);
            getDescendants(child.id);
          }
        };
        bubbleIds.forEach((id) => getDescendants(id));

        // Fetch just the IDs of fokeras inside the selected bubbles (to avoid fetching content)
        const childFokeras = await this.prisma.fokera.findMany({
          where: {
            thoughtsBoardId: personalBoard.id,
            thoughtBubbleId: { in: Array.from(selectedBubbleIdsToClone) },
          },
          select: { id: true },
        });

        childFokeras.forEach((f) => selectedFokeraIdsToFetch.add(f.id));
      }
    }

    // Now fetch only the required Fokeras with their full content
    const fokerasToClone = await this.prisma.fokera.findMany({
      where: {
        thoughtsBoardId: personalBoard.id,
        ...(hasFilters
          ? { id: { in: Array.from(selectedFokeraIdsToFetch) } }
          : {}),
      },
    });

    // Deep copy personal board content to target board
    await this.prisma.$transaction(async (tx) => {
      // 1. Create mapping for old IDs to new IDs
      const bubbleMap = new Map<string, string>();
      const fokeraMap = new Map<string, string>();

      // 2. Filter items to clone
      let bubblesToClone = hasFilters
          ? (allBubbles || []).filter((b) => selectedBubbleIdsToClone.has(b.id))
          : (allBubbles || []);

      const clonedBubbleIds = bubblesToClone.map((b) => b.id);
      const clonedFokeraIds = (fokerasToClone || []).map((f) => f.id);

      // 3. Fetch current strings from target board to merge
      const currentTargetBoard = await tx.thoughtsBoard.findUnique({
        where: { id: targetBoard.id },
        select: { strings: true },
      });
      const existingStrings =
        (currentTargetBoard?.strings as unknown as RedStringInput[]) || [];

      // 4. Clone Bubbles (handle hierarchy)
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
        await tx.thoughtBubble.createMany({
          data: newBubblesData,
        });
      }

      // 5. Clone Fokeras
      const newFokerasData = (fokerasToClone || []).map((fokera) => {
        const newId = createId();
        fokeraMap.set(fokera.id as string, newId);

        return {
          id: newId,
          thoughtsBoardId: targetBoard.id,
          name: fokera.name,
          content: fokera.content as Prisma.InputJsonValue,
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
        await tx.fokera.createMany({
          data: newFokerasData,
        });
      }

      // 6. Update strings (edges) with new Fokera IDs and merge with existing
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

      await tx.thoughtsBoard.update({
        where: { id: targetBoard.id },
        data: { strings: mergedStrings as unknown as Prisma.InputJsonValue },
      });

      // 7. Cleanup source: Delete successfully cloned items from Personal Board
      if (clonedFokeraIds.length > 0) {
        await tx.fokera.deleteMany({
          where: { id: { in: clonedFokeraIds } },
        });
      }
      if (clonedBubbleIds.length > 0) {
        await tx.thoughtBubble.deleteMany({
          where: { id: { in: clonedBubbleIds } },
        });
      }

      // 8. Prune stale strings on Personal Board
      // PERF: Replaced O(n^2) array includes with O(1) Set has for faster filtering
      const clonedFokeraIdsSet = new Set(clonedFokeraIds);
      const updatedPersonalStrings = personalStrings.filter(
        (s) =>
          !clonedFokeraIdsSet.has(s.fromFokeraId) &&
          !clonedFokeraIdsSet.has(s.toFokeraId),
      );

      await tx.thoughtsBoard.update({
        where: { id: personalBoard.id },
        data: {
          strings: updatedPersonalStrings as unknown as Prisma.InputJsonValue,
        },
      });
    });

    // PERF: Exclude 'fokeras' and 'bubbles' from this payload.
    // They are fetched dynamically via GraphQL @ResolveField handlers when requested,
    // so fetching them here duplicates database work and creates large unnecessary payloads.
    return (await this.prisma.thoughtsBoard.findUnique({
      where: { id: targetBoard.id },
    })) as ThoughtsBoard;
  }

  private sortBubblesByHierarchy(bubbles: ThoughtBubble[]): ThoughtBubble[] {
    const sorted: ThoughtBubble[] = [];
    const visited = new Set<string>();
    const map = new Map<string, ThoughtBubble>(bubbles.map((b) => [b.id, b]));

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

  async getBoardByProject(projectId: string): Promise<ThoughtsBoard | null> {
    // PERF: Exclude 'fokeras' and 'bubbles' from this payload.
    // They are fetched dynamically via GraphQL @ResolveField handlers when requested.
    return this.prisma.thoughtsBoard.findUnique({
      where: { projectId },
    });
  }

  async updateStrings(
    boardId: string,
    strings: RedStringInput[],
    actorId?: string,
  ): Promise<ThoughtsBoard> {
    if (!actorId) throw new ForbiddenException('Authentication required');
    await this.checkEditPermission(boardId, actorId);

    // PERF: Exclude 'fokeras' and 'bubbles' from the include payload.
    // They are fetched dynamically via GraphQL @ResolveField handlers when requested.
    // Including them here causes an unnecessary database hit and payload bloat on every string update.
    const updatedBoard = await this.prisma.thoughtsBoard.update({
      where: { id: boardId },
      data: { strings: strings as unknown as Prisma.InputJsonValue },
      include: {
        project: { select: { organizationId: true } },
      },
    });

    if (actorId && updatedBoard.projectId && updatedBoard.project) {
      const members = await this.prisma.member.findMany({
        where: { organizationId: updatedBoard.project.organizationId },
        select: { userId: true },
      });

      // PERF: Replaced chained `.map().filter()` with a single `for...of` loop.
      // Avoids intermediate array allocations.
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

    return updatedBoard;
  }

  async clearBoard(boardId: string, actorId?: string): Promise<boolean> {
    if (!actorId) throw new ForbiddenException('Authentication required');
    await this.checkEditPermission(boardId, actorId);

    const board = await this.prisma.thoughtsBoard.findUnique({
      where: { id: boardId },
      select: {
        projectId: true,
        project: { select: { organizationId: true } },
      },
    });

    await this.prisma.$transaction([
      this.prisma.fokera.deleteMany({ where: { thoughtsBoardId: boardId } }),
      this.prisma.thoughtBubble.deleteMany({
        where: { thoughtsBoardId: boardId },
      }),
      this.prisma.thoughtsBoard.update({
        where: { id: boardId },
        data: { strings: [] },
      }),
    ]);

    if (actorId && board?.projectId && board.project) {
      const members = await this.prisma.member.findMany({
        where: { organizationId: board.project.organizationId },
        select: { userId: true },
      });

      // PERF: Replaced chained `.map().filter()` with a single `for...of` loop.
      // Avoids intermediate array allocations.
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
