import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type ActorContext,
  type EventBusPort,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import type { DesktopRuntime } from '../core/index.js';

export const ACTIVE_WORKSPACE_STORAGE_KEY = 'logyxcode_active_workspace';

export interface LocalPresenceState {
  readonly userId: string;
  readonly blockId: string;
  readonly name: string;
  readonly lastSeen: Date;
}

export interface LocalLockState {
  readonly blockId: string;
  readonly userId: string;
  readonly name: string;
  readonly lastSeen: Date;
}

export interface LocalDocumentPresenceResult {
  readonly activeUsers: LocalPresenceState[];
  readonly lockedBy: string | null;
  readonly lockedByName: string | null;
  readonly locks: LocalLockState[];
}

export class LocalPresenceStore {
  private readonly docUsers = new Map<string, Map<string, LocalPresenceState>>();
  private readonly docLocks = new Map<string, Map<string, LocalLockState>>();

  public async update(
    events: EventBusPort,
    docId: string,
    userId: string,
    blockId: string,
    name: string,
  ): Promise<LocalDocumentPresenceResult> {
    const users = this.getOrCreateMap(this.docUsers, docId);
    const locks = this.getOrCreateMap(this.docLocks, docId);
    const now = new Date();
    users.set(userId, { userId, blockId, name, lastSeen: now });
    this.releaseOtherBlockLocks(locks, userId, blockId);
    const existing = locks.get(blockId);
    if (!existing || existing.userId === userId) {
      locks.set(blockId, { blockId, userId, name, lastSeen: now });
    }
    const result = this.buildSnapshot(users, locks);
    await events.publish('presenceChanged', {
      presenceChanged: { docId, ...result },
    });
    return result;
  }

  public async remove(
    events: EventBusPort,
    docId: string,
    userId: string,
  ): Promise<LocalDocumentPresenceResult> {
    const users = this.docUsers.get(docId);
    const locks = this.docLocks.get(docId);
    users?.delete(userId);
    if (locks) {
      for (const [blockId, lock] of locks.entries()) {
        if (lock.userId === userId) {
          locks.delete(blockId);
        }
      }
    }
    const result = this.buildSnapshot(users, locks);
    await events.publish('presenceChanged', {
      presenceChanged: { docId, ...result },
    });
    if (users && users.size === 0) {
      this.docUsers.delete(docId);
    }
    if (locks && locks.size === 0) {
      this.docLocks.delete(docId);
    }
    return result;
  }

  public getLockOwner(docId: string): string | null {
    return this.docLocks.get(docId)?.get('')?.userId ?? null;
  }

  private getOrCreateMap<T>(
    outer: Map<string, Map<string, T>>,
    docId: string,
  ): Map<string, T> {
    let inner = outer.get(docId);
    if (!inner) {
      inner = new Map<string, T>();
      outer.set(docId, inner);
    }
    return inner;
  }

  private releaseOtherBlockLocks(
    locks: Map<string, LocalLockState>,
    userId: string,
    blockId: string,
  ): void {
    if (!blockId) {
      return;
    }
    for (const [existingId, lock] of locks.entries()) {
      if (lock.userId === userId && existingId !== '' && existingId !== blockId) {
        locks.delete(existingId);
      }
    }
  }

  private buildSnapshot(
    users: Map<string, LocalPresenceState> | undefined,
    locks: Map<string, LocalLockState> | undefined,
  ): LocalDocumentPresenceResult {
    const mainLock = locks?.get('');
    return {
      activeUsers: users ? Array.from(users.values()) : [],
      lockedBy: mainLock?.userId ?? null,
      lockedByName: mainLock?.name ?? null,
      locks: locks ? Array.from(locks.values()) : [],
    };
  }
}

export interface LocalGraphQLContext {
  readonly runtime: DesktopRuntime;
  readonly workspaceId: string;
  readonly actor: ActorContext;
  readonly presenceState: LocalPresenceStore;
}

export function resolveActiveWorkspaceId(runtime: DesktopRuntime): string {
  if (typeof window === 'undefined') {
    return runtime.workspaceId;
  }
  try {
    const stored = window.localStorage?.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
    if (stored && stored.trim().length > 0) {
      return stored.trim();
    }
  } catch {
    return runtime.workspaceId;
  }
  return runtime.workspaceId;
}

export function createLocalGraphQLContext(
  runtime: DesktopRuntime,
  options?: {
    workspaceId?: string;
    actor?: ActorContext;
    presenceState?: LocalPresenceStore;
  },
): LocalGraphQLContext {
  const workspaceId = options?.workspaceId ?? resolveActiveWorkspaceId(runtime);
  const baseActor = options?.actor ?? runtime.actor;
  const actor: ActorContext = {
    ...baseActor,
    activeOrganizationId: workspaceId,
  };
  return {
    runtime,
    workspaceId,
    actor,
    presenceState: options?.presenceState ?? new LocalPresenceStore(),
  };
}

export function toActorForWorkspace(
  context: LocalGraphQLContext,
  workspaceId?: string | null,
): ActorContext {
  const target = workspaceId ?? context.workspaceId;
  if (context.actor.activeOrganizationId === target) {
    return context.actor;
  }
  return {
    ...context.actor,
    activeOrganizationId: target,
  };
}

export function mapDomainErrorToGraphQL(error: unknown): GraphQLError {
  if (error instanceof GraphQLError) {
    return error;
  }
  if (error instanceof NotFoundError) {
    return new GraphQLError(error.message, {
      extensions: { code: 'NOT_FOUND' },
    });
  }
  if (error instanceof ForbiddenError) {
    return new GraphQLError(error.message, {
      extensions: { code: 'FORBIDDEN' },
    });
  }
  if (error instanceof UnauthorizedError) {
    return new GraphQLError(error.message, {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  if (error instanceof ConflictError) {
    return new GraphQLError(error.message, {
      extensions: {
        code: 'CONFLICT',
        ...(error.details ? { response: error.details } : {}),
      },
    });
  }
  if (error instanceof ValidationError) {
    return new GraphQLError(error.message, {
      extensions: {
        code: 'BAD_USER_INPUT',
        ...(error.details ? { response: error.details } : {}),
      },
    });
  }
  const message = error instanceof Error ? error.message : String(error);
  return new GraphQLError(message, {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}

export async function runKernelQuery<TOut>(
  context: LocalGraphQLContext,
  name: string,
  input: unknown,
  actor?: ActorContext | null,
): Promise<TOut> {
  try {
    return await context.runtime.kernel.executeQuery<TOut>(
      name,
      input,
      actor === undefined ? context.actor : actor,
    );
  } catch (error) {
    throw mapDomainErrorToGraphQL(error);
  }
}

export async function runKernelCommand<TOut>(
  context: LocalGraphQLContext,
  name: string,
  input: unknown,
  actor?: ActorContext | null,
): Promise<TOut> {
  try {
    return await context.runtime.kernel.executeCommand<TOut>(
      name,
      input,
      actor === undefined ? context.actor : actor,
    );
  } catch (error) {
    throw mapDomainErrorToGraphQL(error);
  }
}

export function createEventSubscription<TItem>(
  events: EventBusPort,
  topic: string,
  predicate: (payload: TItem) => boolean,
): AsyncIterableIterator<TItem> {
  const queue: TItem[] = [];
  const waiters: Array<(result: IteratorResult<TItem>) => void> = [];
  let done = false;

  const unsubscribe = events.subscribe<TItem>(topic, (payload) => {
    if (done || !predicate(payload)) {
      return;
    }
    const waiter = waiters.shift();
    if (waiter) {
      waiter({ value: payload, done: false });
      return;
    }
    queue.push(payload);
  });

  const finish = (): IteratorResult<TItem> => {
    if (!done) {
      done = true;
      unsubscribe();
      while (waiters.length > 0) {
        const waiter = waiters.shift();
        waiter?.({ value: undefined, done: true });
      }
      queue.length = 0;
    }
    return { value: undefined, done: true };
  };

  return {
    next(): Promise<IteratorResult<TItem>> {
      const buffered = queue.shift();
      if (buffered !== undefined) {
        return Promise.resolve({ value: buffered, done: false });
      }
      if (done) {
        return Promise.resolve({ value: undefined, done: true });
      }
      return new Promise<IteratorResult<TItem>>((resolve) => {
        waiters.push(resolve);
      });
    },
    return(): Promise<IteratorResult<TItem>> {
      return Promise.resolve(finish());
    },
    throw(error?: unknown): Promise<IteratorResult<TItem>> {
      finish();
      return Promise.reject(error);
    },
    [Symbol.asyncIterator](): AsyncIterableIterator<TItem> {
      return this;
    },
  };
}

export type AnyFieldResolver = (
  parent: unknown,
  args: Record<string, unknown>,
  context: LocalGraphQLContext,
) => unknown | Promise<unknown>;

export type AnySubscriptionResolver = {
  readonly subscribe: (
    parent: unknown,
    args: Record<string, unknown>,
    context: LocalGraphQLContext,
  ) =>
    | AsyncIterableIterator<unknown>
    | Promise<AsyncIterableIterator<unknown>>;
  readonly resolve?: (
    payload: unknown,
    args: Record<string, unknown>,
    context: LocalGraphQLContext,
  ) => unknown | Promise<unknown>;
};

export interface ResolverModule {
  readonly Query?: Readonly<Record<string, AnyFieldResolver>>;
  readonly Mutation?: Readonly<Record<string, AnyFieldResolver>>;
  readonly Subscription?: Readonly<Record<string, AnySubscriptionResolver>>;
  readonly Types?: Readonly<
    Record<string, Readonly<Record<string, AnyFieldResolver>>>
  >;
}
