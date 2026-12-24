import { Inject, Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import type {
  CoreRepositories,
  FokeraEntity,
  ThoughtBubbleEntity,
  TicketAssigneeWithUser,
  UserEntity,
} from '@logyx/core';
import type { CoreTicketAssigneeWithUser } from '../common/dataloaders/entity-dataloaders.js';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import type { User } from '../users/entities/user.entity.js';

function uniqueNonEmptyIds(ids: readonly string[]): string[] {
  return Array.from(new Set(ids.filter(Boolean)));
}

function groupByKey<T>(
  items: readonly T[],
  getKey: (item: T) => string | null | undefined,
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item);
    if (!key) {
      continue;
    }
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

function mapCoreUserToGql(entity: UserEntity): User {
  return {
    id: entity.id,
    email: entity.email,
    name: entity.name ?? undefined,
    image: entity.image ?? undefined,
    emailVerified: entity.emailVerified,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}

function mapCoreAssigneeToGql(
  entity: TicketAssigneeWithUser,
): CoreTicketAssigneeWithUser {
  return {
    id: entity.id,
    ticketId: entity.ticketId,
    userId: entity.userId,
    user: mapCoreUserToGql(entity.user),
  };
}

@Injectable({ scope: Scope.REQUEST })
export class DataloaderService {
  constructor(
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  public createFokerasByBubbleIdLoader(): DataLoader<string, FokeraEntity[]> {
    return new DataLoader<string, FokeraEntity[]>(
      async (bubbleIds: readonly string[]) => {
        const uniqueIds = uniqueNonEmptyIds(bubbleIds);
        if (uniqueIds.length === 0) {
          return bubbleIds.map(() => []);
        }
        const fokeras =
          await this.repos.entityBatch.findFokerasByBubbleIds(uniqueIds);
        const fokerasMap = groupByKey(fokeras, (f) => f.thoughtBubbleId);
        return bubbleIds.map((id) => fokerasMap.get(id) ?? []);
      },
    );
  }

  public createSubBubblesByBubbleIdLoader(): DataLoader<
    string,
    ThoughtBubbleEntity[]
  > {
    return new DataLoader<string, ThoughtBubbleEntity[]>(
      async (bubbleIds: readonly string[]) => {
        const uniqueIds = uniqueNonEmptyIds(bubbleIds);
        if (uniqueIds.length === 0) {
          return bubbleIds.map(() => []);
        }
        const bubbles =
          await this.repos.entityBatch.findSubBubblesByBubbleIds(uniqueIds);
        const bubblesMap = groupByKey(bubbles, (b) => b.thoughtBubbleId);
        return bubbleIds.map((id) => bubblesMap.get(id) ?? []);
      },
    );
  }

  public createFokerasByBoardIdLoader(): DataLoader<string, FokeraEntity[]> {
    return new DataLoader<string, FokeraEntity[]>(
      async (boardIds: readonly string[]) => {
        const uniqueIds = uniqueNonEmptyIds(boardIds);
        if (uniqueIds.length === 0) {
          return boardIds.map(() => []);
        }
        const fokeras =
          await this.repos.entityBatch.findFokerasByBoardIds(uniqueIds);
        const fokerasMap = groupByKey(fokeras, (f) => f.thoughtsBoardId);
        return boardIds.map((id) => fokerasMap.get(id) ?? []);
      },
    );
  }

  public createBubblesByBoardIdLoader(): DataLoader<
    string,
    ThoughtBubbleEntity[]
  > {
    return new DataLoader<string, ThoughtBubbleEntity[]>(
      async (boardIds: readonly string[]) => {
        const uniqueIds = uniqueNonEmptyIds(boardIds);
        if (uniqueIds.length === 0) {
          return boardIds.map(() => []);
        }
        const bubbles =
          await this.repos.entityBatch.findBubblesByBoardIds(uniqueIds);
        const bubblesMap = groupByKey(bubbles, (b) => b.thoughtsBoardId);
        return boardIds.map((id) => bubblesMap.get(id) ?? []);
      },
    );
  }

  public createDocumentCountByProjectIdLoader(): DataLoader<string, number> {
    return new DataLoader<string, number>(
      async (projectIds: readonly string[]) => {
        const uniqueIds = uniqueNonEmptyIds(projectIds);
        if (uniqueIds.length === 0) {
          return projectIds.map(() => 0);
        }
        const counts =
          await this.repos.entityBatch.countActiveDocumentsByProjectIds(
            uniqueIds,
          );
        return projectIds.map((id) => counts[id] ?? 0);
      },
    );
  }

  public createAssigneesByTicketIdLoader(): DataLoader<
    string,
    CoreTicketAssigneeWithUser[]
  > {
    return new DataLoader<string, CoreTicketAssigneeWithUser[]>(
      async (ticketIds: readonly string[]) => {
        const uniqueIds = uniqueNonEmptyIds(ticketIds);
        if (uniqueIds.length === 0) {
          return ticketIds.map(() => []);
        }
        const assignees =
          await this.repos.ticketCollaboration.findAssigneesByTicketIds(
            uniqueIds,
          );
        const assigneesMap = groupByKey(
          assignees.map(mapCoreAssigneeToGql),
          (assignee) => assignee.ticketId,
        );
        return ticketIds.map((id) => assigneesMap.get(id) ?? []);
      },
    );
  }
}
