import DataLoader from 'dataloader';
import type {
  CoreRepositories,
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
  TicketAssigneeWithUser,
  UserEntity,
} from '@logyx/core';
import type { Prisma8Service } from '../../prisma8.service.js';
import type { ThoughtsBoard } from '../../thoughts-board/entities/thoughts-board.entity.js';
import type { ThoughtBubble } from '../../thought-bubble/entities/thought-bubble.entity.js';
import type { User } from '../../users/entities/user.entity.js';

export interface EntityDataLoaders {
  boardByIdLoader: DataLoader<string, ThoughtsBoard | null>;
  bubbleByIdLoader: DataLoader<string, ThoughtBubble | null>;
  userByIdLoader: DataLoader<string, User | null>;
}

export type CoreTicketAssigneeWithUser = Omit<
  TicketAssigneeWithUser,
  'user'
> & {
  user: User;
};

export interface CoreEntityDataLoaders extends EntityDataLoaders {
  assigneesByTicketIdLoader: DataLoader<string, CoreTicketAssigneeWithUser[]>;
}

export interface GraphQLRequestContext {
  req?: object;
}

type IdFilterBuilder = {
  id: {
    in: (ids: string[]) => unknown;
  };
};

type BatchQueryableModel<TRow> = {
  where: (fn: (builder: IdFilterBuilder) => unknown) => {
    all: () => Promise<TRow[]>;
  };
};

type BoardLoaderRow = Partial<ThoughtsBoard> & {
  id?: string;
  _type?: ThoughtsBoard['type'];
};

type BubbleLoaderRow = Partial<ThoughtBubble> & {
  id?: string;
};

type UserLoaderRow = Partial<User> & {
  id?: string;
};

/**
 * Creates fresh DataLoaders for entity batch-loading.
 * DataLoader de-duplicates and batches multiple load calls into a single database query.
 */
export function createEntityDataLoaders(
  prisma8: Prisma8Service,
): EntityDataLoaders {
  const boardByIdLoader = new DataLoader<string, ThoughtsBoard | null>(
    async (boardIds: readonly string[]) => {
      const uniqueIds = Array.from(new Set(boardIds.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return boardIds.map(() => null);
      }

      const boardModel = prisma8.orm?.public
        ?.ThoughtsBoard as unknown as BatchQueryableModel<BoardLoaderRow> | undefined;
      const rows: BoardLoaderRow[] =
        (await boardModel?.where((b) => b.id.in(uniqueIds))?.all()) || [];

      const map = new Map<string, ThoughtsBoard>();
      for (const row of rows) {
        if (row?.id) {
          map.set(row.id, {
            ...row,
            type: row.type ?? row._type,
          } as ThoughtsBoard);
        }
      }

      return boardIds.map((id) => map.get(id) ?? null);
    },
  );

  const bubbleByIdLoader = new DataLoader<string, ThoughtBubble | null>(
    async (bubbleIds: readonly string[]) => {
      const uniqueIds = Array.from(new Set(bubbleIds.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return bubbleIds.map(() => null);
      }

      const bubbleModel = prisma8.orm?.public
        ?.ThoughtBubble as unknown as BatchQueryableModel<BubbleLoaderRow> | undefined;
      const rows: BubbleLoaderRow[] =
        (await bubbleModel?.where((b) => b.id.in(uniqueIds))?.all()) || [];

      const map = new Map<string, ThoughtBubble>();
      for (const row of rows) {
        if (row?.id) {
          map.set(row.id, row as ThoughtBubble);
        }
      }

      return bubbleIds.map((id) => map.get(id) ?? null);
    },
  );

  const userByIdLoader = new DataLoader<string, User | null>(
    async (userIds: readonly string[]) => {
      const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return userIds.map(() => null);
      }

      const userModel = prisma8.orm?.public
        ?.User as unknown as BatchQueryableModel<UserLoaderRow> | undefined;
      const rows: UserLoaderRow[] =
        (await userModel?.where((u) => u.id.in(uniqueIds))?.all()) || [];

      const map = new Map<string, User>();
      for (const row of rows) {
        if (row?.id) {
          map.set(row.id, row as User);
        }
      }

      return userIds.map((id) => map.get(id) ?? null);
    },
  );

  return {
    boardByIdLoader,
    bubbleByIdLoader,
    userByIdLoader,
  };
}

function mapCoreBoardToGql(entity: ThoughtsBoardEntity): ThoughtsBoard {
  return {
    id: entity.id,
    type: entity.type,
    projectId: entity.projectId ?? undefined,
    userId: entity.userId ?? undefined,
    isPublic: entity.isPublic,
    shareToken: entity.shareToken ?? undefined,
    strings: entity.strings,
    seq: entity.seq,
    engineVersion: entity.engineVersion,
    updatedAt: entity.updatedAt,
  };
}

function mapCoreBubbleToGql(entity: ThoughtBubbleEntity): ThoughtBubble {
  return {
    id: entity.id,
    thoughtsBoardId: entity.thoughtsBoardId,
    label: entity.label ?? undefined,
    color: entity.color ?? undefined,
    positionX: entity.positionX,
    positionY: entity.positionY,
    width: entity.width,
    height: entity.height,
    thoughtBubbleId: entity.thoughtBubbleId ?? undefined,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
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

function resolveRequestTarget(
  context?: GraphQLRequestContext | object,
): object | undefined {
  const reqCandidate =
    context && typeof context === 'object' && 'req' in context
      ? (context as GraphQLRequestContext).req
      : undefined;
  if (reqCandidate && typeof reqCandidate === 'object') {
    return reqCandidate;
  }
  if (context && typeof context === 'object') {
    return context;
  }
  return undefined;
}

/**
 * Creates fresh DataLoaders backed by `@logyx/core` repositories.
 * DataLoader de-duplicates and batches multiple load calls per request.
 */
export function createCoreEntityDataLoaders(
  repos: CoreRepositories,
): CoreEntityDataLoaders {
  const boardByIdLoader = new DataLoader<string, ThoughtsBoard | null>(
    async (boardIds: readonly string[]) => {
      const uniqueIds = Array.from(new Set(boardIds.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return boardIds.map(() => null);
      }

      const rows = await repos.thoughtsBoards.findByIds(uniqueIds);
      const map = new Map<string, ThoughtsBoard>();
      for (const row of rows) {
        map.set(row.id, mapCoreBoardToGql(row));
      }

      return boardIds.map((id) => map.get(id) ?? null);
    },
  );

  const bubbleByIdLoader = new DataLoader<string, ThoughtBubble | null>(
    async (bubbleIds: readonly string[]) => {
      const uniqueIds = Array.from(new Set(bubbleIds.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return bubbleIds.map(() => null);
      }

      const rows = await repos.thoughtBubbles.findByIds(uniqueIds);
      const map = new Map<string, ThoughtBubble>();
      for (const row of rows) {
        map.set(row.id, mapCoreBubbleToGql(row));
      }

      return bubbleIds.map((id) => map.get(id) ?? null);
    },
  );

  const userByIdLoader = new DataLoader<string, User | null>(
    async (userIds: readonly string[]) => {
      const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return userIds.map(() => null);
      }

      const rows = await Promise.all(
        uniqueIds.map((id) => repos.users.findById(id)),
      );
      const map = new Map<string, User>();
      for (const row of rows) {
        if (row) {
          map.set(row.id, mapCoreUserToGql(row));
        }
      }

      return userIds.map((id) => map.get(id) ?? null);
    },
  );

  const assigneesByTicketIdLoader = new DataLoader<
    string,
    CoreTicketAssigneeWithUser[]
  >(async (ticketIds: readonly string[]) => {
    const uniqueIds = Array.from(new Set(ticketIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return ticketIds.map(() => []);
    }

    const rows =
      await repos.ticketCollaboration.findAssigneesByTicketIds(uniqueIds);
    const map = new Map<string, CoreTicketAssigneeWithUser[]>();
    for (const row of rows) {
      const mapped = mapCoreAssigneeToGql(row);
      const bucket = map.get(row.ticketId);
      if (bucket) {
        bucket.push(mapped);
      } else {
        map.set(row.ticketId, [mapped]);
      }
    }

    return ticketIds.map((id) => map.get(id) ?? []);
  });

  return {
    boardByIdLoader,
    bubbleByIdLoader,
    userByIdLoader,
    assigneesByTicketIdLoader,
  };
}

const contextLoadersWeakMap = new WeakMap<object, EntityDataLoaders>();
const fallbackLoaderMap = new WeakMap<Prisma8Service, EntityDataLoaders>();
const coreContextLoadersWeakMap = new WeakMap<object, CoreEntityDataLoaders>();
const coreFallbackLoaderMap = new WeakMap<
  CoreRepositories,
  CoreEntityDataLoaders
>();

/**
 * Returns request-scoped DataLoaders backed by `@logyx/core` repositories.
 * Cached separately from Prisma-backed loaders to prevent cross-backing collisions.
 */
export function getCoreEntityDataLoaders(
  repos: CoreRepositories,
  context?: GraphQLRequestContext | object,
): CoreEntityDataLoaders {
  const target = resolveRequestTarget(context);
  if (target) {
    let existing = coreContextLoadersWeakMap.get(target);
    if (!existing) {
      existing = createCoreEntityDataLoaders(repos);
      coreContextLoadersWeakMap.set(target, existing);
    }
    return existing;
  }

  let fallback = coreFallbackLoaderMap.get(repos);
  if (!fallback) {
    fallback = createCoreEntityDataLoaders(repos);
    coreFallbackLoaderMap.set(repos, fallback);
  }
  return fallback;
}

/**
 * Returns request-scoped DataLoaders.
 * When `context` (or `context.req`) is provided, loaders are cached on that request object,
 * ensuring strict isolation between requests and sharing within a single GraphQL execution.
 */
export function getEntityDataLoaders(
  prisma8: Prisma8Service,
  context?: GraphQLRequestContext | object,
): EntityDataLoaders {
  const target = resolveRequestTarget(context);
  if (target) {
    let existing = contextLoadersWeakMap.get(target);
    if (!existing) {
      existing = createEntityDataLoaders(prisma8);
      contextLoadersWeakMap.set(target, existing);
    }
    return existing;
  }

  // Fallback for direct unit tests or context-less calls
  let fallback = fallbackLoaderMap.get(prisma8);
  if (!fallback) {
    fallback = createEntityDataLoaders(prisma8);
    fallbackLoaderMap.set(prisma8, fallback);
  }
  return fallback;
}
