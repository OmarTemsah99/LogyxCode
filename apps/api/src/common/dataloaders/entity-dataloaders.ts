import DataLoader from 'dataloader';
import type { Prisma8Service } from '../../prisma8.service.js';
import type { ThoughtsBoard } from '../../thoughts-board/entities/thoughts-board.entity.js';
import type { ThoughtBubble } from '../../thought-bubble/entities/thought-bubble.entity.js';
import type { User } from '../../users/entities/user.entity.js';

export interface EntityDataLoaders {
  boardByIdLoader: DataLoader<string, ThoughtsBoard | null>;
  bubbleByIdLoader: DataLoader<string, ThoughtBubble | null>;
  userByIdLoader: DataLoader<string, User | null>;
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

const contextLoadersWeakMap = new WeakMap<object, EntityDataLoaders>();
const fallbackLoaderMap = new WeakMap<Prisma8Service, EntityDataLoaders>();

/**
 * Returns request-scoped DataLoaders.
 * When `context` (or `context.req`) is provided, loaders are cached on that request object,
 * ensuring strict isolation between requests and sharing within a single GraphQL execution.
 */
export function getEntityDataLoaders(
  prisma8: Prisma8Service,
  context?: GraphQLRequestContext | object,
): EntityDataLoaders {
  const reqCandidate =
    context && typeof context === 'object' && 'req' in context
      ? (context as GraphQLRequestContext).req
      : undefined;
  const target: object | undefined =
    reqCandidate && typeof reqCandidate === 'object'
      ? reqCandidate
      : context && typeof context === 'object'
        ? context
        : undefined;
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
