import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { PrismaService } from '../prisma.service.js';
import { Fokera, TicketAssignee } from '@prisma/client';
import { ThoughtBubble } from '@prisma/client';
import { User } from '../users/entities/user.entity.js';

@Injectable({ scope: Scope.REQUEST })
export class DataloaderService {
  constructor(private prisma: PrismaService) {}

  // Load fokeras by thoughtBubbleId
  public createFokerasByBubbleIdLoader() {
    return new DataLoader<string, Fokera[]>(
      async (bubbleIds: readonly string[]) => {
        // PERF: Exclude 'content' when loading fokeras for thought bubbles to avoid unnecessary large payloads
        const fokeras = await this.prisma.fokera.findMany({
          where: {
            thoughtBubbleId: {
              in: [...bubbleIds],
            },
          },
          select: {
            id: true,
            thoughtsBoardId: true,
            name: true,
            positionX: true,
            positionY: true,
            width: true,
            height: true,
            color: true,
            thoughtBubbleId: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        const fokerasMap = new Map<string, Fokera[]>();
        fokeras.forEach((fokera) => {
          if (!fokera.thoughtBubbleId) return;
          if (!fokerasMap.has(fokera.thoughtBubbleId)) {
            fokerasMap.set(fokera.thoughtBubbleId, []);
          }
          // Cast the optimized partial object back to Fokera to satisfy DataLoader types
          fokerasMap.get(fokera.thoughtBubbleId)!.push(fokera as Fokera);
        });

        return bubbleIds.map((id) => fokerasMap.get(id) || []);
      },
    );
  }

  // Load thoughtBubbles by parent thoughtBubbleId (subBubbles)
  public createSubBubblesByBubbleIdLoader() {
    return new DataLoader<string, ThoughtBubble[]>(
      async (bubbleIds: readonly string[]) => {
        const bubbles = await this.prisma.thoughtBubble.findMany({
          where: {
            thoughtBubbleId: {
              in: [...bubbleIds],
            },
          },
        });

        const bubblesMap = new Map<string, ThoughtBubble[]>();
        bubbles.forEach((bubble) => {
          if (!bubble.thoughtBubbleId) return;
          if (!bubblesMap.has(bubble.thoughtBubbleId)) {
            bubblesMap.set(bubble.thoughtBubbleId, []);
          }
          bubblesMap.get(bubble.thoughtBubbleId)!.push(bubble);
        });

        return bubbleIds.map((id) => bubblesMap.get(id) || []);
      },
    );
  }

  // Load fokeras by thoughtsBoardId
  public createFokerasByBoardIdLoader() {
    return new DataLoader<string, Fokera[]>(
      async (boardIds: readonly string[]) => {
        // PERF: Exclude 'content' when loading fokeras for boards to avoid unnecessary large payloads
        const fokeras = await this.prisma.fokera.findMany({
          where: {
            thoughtsBoardId: {
              in: [...boardIds],
            },
          },
          select: {
            id: true,
            thoughtsBoardId: true,
            name: true,
            positionX: true,
            positionY: true,
            width: true,
            height: true,
            color: true,
            thoughtBubbleId: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        const fokerasMap = new Map<string, Fokera[]>();
        fokeras.forEach((fokera) => {
          if (!fokerasMap.has(fokera.thoughtsBoardId)) {
            fokerasMap.set(fokera.thoughtsBoardId, []);
          }
          // Cast the optimized partial object back to Fokera to satisfy DataLoader types
          fokerasMap.get(fokera.thoughtsBoardId)!.push(fokera as Fokera);
        });

        return boardIds.map((id) => fokerasMap.get(id) || []);
      },
    );
  }

  // Load thoughtBubbles by thoughtsBoardId
  public createBubblesByBoardIdLoader() {
    return new DataLoader<string, ThoughtBubble[]>(
      async (boardIds: readonly string[]) => {
        const bubbles = await this.prisma.thoughtBubble.findMany({
          where: {
            thoughtsBoardId: {
              in: [...boardIds],
            },
          },
        });

        const bubblesMap = new Map<string, ThoughtBubble[]>();
        bubbles.forEach((bubble) => {
          if (!bubblesMap.has(bubble.thoughtsBoardId)) {
            bubblesMap.set(bubble.thoughtsBoardId, []);
          }
          bubblesMap.get(bubble.thoughtsBoardId)!.push(bubble);
        });

        return boardIds.map((id) => bubblesMap.get(id) || []);
      },
    );
  }

  // Load document counts by projectId
  public createDocumentCountByProjectIdLoader() {
    return new DataLoader<string, number>(
      async (projectIds: readonly string[]) => {
        const counts = await this.prisma.document.groupBy({
          by: ['projectId'],
          where: {
            projectId: { in: [...projectIds] },
            deletedAt: null,
          },
          _count: {
            id: true,
          },
        });

        const countMap = new Map<string, number>();
        counts.forEach((group) => {
          if (group.projectId) {
            countMap.set(group.projectId, group._count.id);
          }
        });

        return projectIds.map((id) => countMap.get(id) || 0);
      },
    );
  }

  // Load ticket assignees by ticketId
  public createAssigneesByTicketIdLoader() {
    return new DataLoader<string, (TicketAssignee & { user: User })[]>(
      async (ticketIds: readonly string[]) => {
        const assignees = (await this.prisma.ticketAssignee.findMany({
          where: {
            ticketId: {
              in: [...ticketIds],
            },
          },
          // PERF: Replace `include: { user: true }` with a nested `select` to prevent overfetching the full User model.
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        })) as unknown as (TicketAssignee & { user: User })[];

        const assigneesMap = new Map<
          string,
          (TicketAssignee & { user: User })[]
        >();
        assignees.forEach((assignee) => {
          if (!assigneesMap.has(assignee.ticketId)) {
            assigneesMap.set(assignee.ticketId, []);
          }
          assigneesMap.get(assignee.ticketId)!.push(assignee);
        });

        return ticketIds.map((id) => assigneesMap.get(id) || []);
      },
    );
  }
}
