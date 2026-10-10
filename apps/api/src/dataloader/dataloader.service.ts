import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { Prisma8Service } from '../prisma8.service.js';
import { and } from '@prisma/orm-postgres/orm-client';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';
import { User } from '../users/entities/user.entity.js';

type Fokera = Scalars<Models.public_Fokera>;
type ThoughtBubble = Scalars<Models.public_ThoughtBubble>;
type TicketAssignee = Scalars<Models.public_TicketAssignee>;

@Injectable({ scope: Scope.REQUEST })
export class DataloaderService {
  constructor(private prisma8: Prisma8Service) {}

  // Load fokeras by thoughtBubbleId
  public createFokerasByBubbleIdLoader() {
    return new DataLoader<string, Fokera[]>(
      async (bubbleIds: readonly string[]) => {
        // Include 'content' so cards can show and edit their content inline
        const fokeras = await this.prisma8.orm.public.Fokera.where((f) =>
          f.thoughtBubbleId.in([...bubbleIds]),
        )
          .select(
            'id',
            'thoughtsBoardId',
            'name',
            'content',
            'positionX',
            'positionY',
            'width',
            'height',
            'color',
            'thoughtBubbleId',
            'createdAt',
            'updatedAt',
          )
          .all();

        const fokerasMap = new Map<string, Fokera[]>();
        fokeras.forEach((fokera) => {
          if (!fokera.thoughtBubbleId) return;
          if (!fokerasMap.has(fokera.thoughtBubbleId)) {
            fokerasMap.set(fokera.thoughtBubbleId, []);
          }
          // Cast the optimized partial object back to Fokera to satisfy DataLoader types
          fokerasMap.get(fokera.thoughtBubbleId)!.push(fokera as unknown as Fokera);
        });

        return bubbleIds.map((id) => fokerasMap.get(id) || []);
      },
    );
  }

  // Load thoughtBubbles by parent thoughtBubbleId (subBubbles)
  public createSubBubblesByBubbleIdLoader() {
    return new DataLoader<string, ThoughtBubble[]>(
      async (bubbleIds: readonly string[]) => {
        const bubbles = await this.prisma8.orm.public.ThoughtBubble.where((b) =>
          b.thoughtBubbleId.in([...bubbleIds]),
        ).all();

        const bubblesMap = new Map<string, ThoughtBubble[]>();
        bubbles.forEach((bubble) => {
          if (!bubble.thoughtBubbleId) return;
          if (!bubblesMap.has(bubble.thoughtBubbleId)) {
            bubblesMap.set(bubble.thoughtBubbleId, []);
          }
          bubblesMap.get(bubble.thoughtBubbleId)!.push(bubble as unknown as ThoughtBubble);
        });

        return bubbleIds.map((id) => bubblesMap.get(id) || []);
      },
    );
  }

  // Load fokeras by thoughtsBoardId
  public createFokerasByBoardIdLoader() {
    return new DataLoader<string, Fokera[]>(
      async (boardIds: readonly string[]) => {
        // Include 'content' so cards can show and edit their content inline
        const fokeras = await this.prisma8.orm.public.Fokera.where((f) =>
          f.thoughtsBoardId.in([...boardIds]),
        )
          .select(
            'id',
            'thoughtsBoardId',
            'name',
            'content',
            'positionX',
            'positionY',
            'width',
            'height',
            'color',
            'thoughtBubbleId',
            'createdAt',
            'updatedAt',
          )
          .all();

        const fokerasMap = new Map<string, Fokera[]>();
        fokeras.forEach((fokera) => {
          if (!fokerasMap.has(fokera.thoughtsBoardId)) {
            fokerasMap.set(fokera.thoughtsBoardId, []);
          }
          // Cast the optimized partial object back to Fokera to satisfy DataLoader types
          fokerasMap.get(fokera.thoughtsBoardId)!.push(fokera as unknown as Fokera);
        });

        return boardIds.map((id) => fokerasMap.get(id) || []);
      },
    );
  }

  // Load thoughtBubbles by thoughtsBoardId
  public createBubblesByBoardIdLoader() {
    return new DataLoader<string, ThoughtBubble[]>(
      async (boardIds: readonly string[]) => {
        const bubbles = await this.prisma8.orm.public.ThoughtBubble.where((b) =>
          b.thoughtsBoardId.in([...boardIds]),
        ).all();

        const bubblesMap = new Map<string, ThoughtBubble[]>();
        bubbles.forEach((bubble) => {
          if (!bubble.thoughtsBoardId) return;
          if (!bubblesMap.has(bubble.thoughtsBoardId)) {
            bubblesMap.set(bubble.thoughtsBoardId, []);
          }
          bubblesMap.get(bubble.thoughtsBoardId)!.push(bubble as unknown as ThoughtBubble);
        });

        return boardIds.map((id) => bubblesMap.get(id) || []);
      },
    );
  }

  // Load document counts by projectId
  public createDocumentCountByProjectIdLoader() {
    return new DataLoader<string, number>(
      async (projectIds: readonly string[]) => {
        const counts = (await this.prisma8.orm.public.Document.where((d) =>
          and(d.projectId.in([...projectIds]), d.deletedAt.isNull()),
        )
          .groupBy('projectId')
          .aggregate((a: any) => ({ count: a.count() }))) as any[];

        const countMap = new Map<string, number>();
        (counts as { projectId?: string | null; count?: number | null }[]).forEach(
          (group) => {
            if (group.projectId) {
              countMap.set(group.projectId, Number(group.count ?? 0));
            }
          },
        );

        return projectIds.map((id) => countMap.get(id) || 0);
      },
    );
  }

  // Load ticket assignees by ticketId
  public createAssigneesByTicketIdLoader() {
    return new DataLoader<string, (TicketAssignee & { user: User })[]>(
      async (ticketIds: readonly string[]) => {
        const assignees = (await (
          this.prisma8.orm.public.TicketAssignee.where((ta) =>
            ta.ticketId.in([...ticketIds]),
          ) as any
        )
          .include('user', (u: any) => u.select('id', 'name', 'email', 'image'))
          .all()) as unknown as (TicketAssignee & { user: User })[];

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
