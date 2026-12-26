import type {
  ApiKeyEntity,
  CreatedApiKeyResult,
  NotificationEntity,
  NotificationWithActor,
  SyncPullResult,
  SyncPushMutationInput,
  SyncPushResult,
  SyncStatusResult,
  WorkspaceClaimResult,
  WorkspaceClaimSnapshot,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import {
  createEventSubscription,
  runKernelCommand,
  runKernelQuery,
  toActorForWorkspace,
  type LocalDocumentPresenceResult,
  type ResolverModule,
} from '../context.js';

interface CreateApiKeyInputShape {
  readonly name: string;
  readonly expiresAt?: Date | null;
  readonly readOnly?: boolean;
}

interface UpdatePresenceInputShape {
  readonly docId: string;
  readonly blockId: string;
  readonly name: string;
}

interface PushSyncMutationsInputShape {
  readonly workspaceId: string;
  readonly deviceId: string;
  readonly mutations: SyncPushMutationInput[];
}

interface ClaimLocalWorkspaceInputShape {
  readonly localWorkspaceId: string;
  readonly cloudWorkspaceId: string;
  readonly localUserId: string;
  readonly deviceId: string;
  readonly snapshot: WorkspaceClaimSnapshot;
}

function assertSelf(actorUserId: string, requestedUserId: string): void {
  if (actorUserId !== requestedUserId) {
    throw new GraphQLError('Unauthorized', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

export const notificationsApiKeysSyncResolvers: ResolverModule = {
  Query: {
    getNotifications: (
      _parent,
      args,
      context,
    ): Promise<NotificationWithActor[]> => {
      const userId = String(args.userId);
      assertSelf(context.actor.userId, userId);
      return runKernelQuery<NotificationWithActor[]>(
        context,
        'notifications.list',
        { userId, limit: 50 },
      );
    },
    apiKeys: (_parent, _args, context): Promise<ApiKeyEntity[]> =>
      runKernelQuery<ApiKeyEntity[]>(context, 'apiKeys.listMine', {}),
    pullSyncChanges: (_parent, args, context): Promise<SyncPullResult> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<SyncPullResult>(
        context,
        'sync.pull',
        {
          workspaceId,
          deviceId: String(args.deviceId),
          ...(typeof args.sinceSeq === 'number'
            ? { sinceSeq: args.sinceSeq }
            : {}),
          ...(typeof args.limit === 'number' ? { limit: args.limit } : {}),
        },
        toActorForWorkspace(context, workspaceId),
      );
    },
    syncStatus: (_parent, args, context): Promise<SyncStatusResult> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<SyncStatusResult>(
        context,
        'sync.status',
        { workspaceId, deviceId: String(args.deviceId) },
        toActorForWorkspace(context, workspaceId),
      );
    },
    exportWorkspaceSnapshot: (
      _parent,
      args,
      context,
    ): Promise<WorkspaceClaimSnapshot> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<WorkspaceClaimSnapshot>(
        context,
        'sync.exportWorkspaceSnapshot',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
  },
  Mutation: {
    markNotificationAsRead: (
      _parent,
      args,
      context,
    ): Promise<NotificationEntity | null> =>
      runKernelCommand<NotificationEntity | null>(
        context,
        'notifications.markAsRead',
        { id: String(args.id) },
      ),
    markAllNotificationsAsRead: (_parent, args, context): Promise<boolean> => {
      const userId = String(args.userId);
      assertSelf(context.actor.userId, userId);
      return runKernelCommand<boolean>(context, 'notifications.markAllAsRead', {
        userId,
      });
    },
    createApiKey: (_parent, args, context): Promise<CreatedApiKeyResult> => {
      const input = args.input as CreateApiKeyInputShape;
      return runKernelCommand<CreatedApiKeyResult>(context, 'apiKeys.create', {
        name: input.name,
        expiresAt: input.expiresAt ?? null,
        readOnly: input.readOnly ?? false,
      });
    },
    revokeApiKey: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'apiKeys.revoke', {
        id: String(args.id),
      }),
    updatePresence: (
      _parent,
      args,
      context,
    ): Promise<LocalDocumentPresenceResult> => {
      const input = args.input as UpdatePresenceInputShape;
      return context.presenceState.update(
        context.runtime.events,
        input.docId,
        context.actor.userId,
        input.blockId,
        input.name,
      );
    },
    removePresence: (
      _parent,
      args,
      context,
    ): Promise<LocalDocumentPresenceResult> =>
      context.presenceState.remove(
        context.runtime.events,
        String(args.docId),
        context.actor.userId,
      ),
    generateWsToken: (): string => 'local-ws-token',
    pushSyncMutations: (_parent, args, context): Promise<SyncPushResult> => {
      const input = args.input as PushSyncMutationsInputShape;
      return runKernelCommand<SyncPushResult>(
        context,
        'sync.push',
        input,
        toActorForWorkspace(context, input.workspaceId),
      );
    },
    claimLocalWorkspace: (
      _parent,
      args,
      context,
    ): Promise<WorkspaceClaimResult> => {
      const input = args.input as ClaimLocalWorkspaceInputShape;
      return runKernelCommand<WorkspaceClaimResult>(
        context,
        'sync.claimWorkspace',
        input,
        toActorForWorkspace(context, input.cloudWorkspaceId),
      );
    },
  },
  Subscription: {
    syncChangesAvailable: {
      subscribe: (_parent, args, context): AsyncIterableIterator<unknown> => {
        const workspaceId = String(args.workspaceId);
        return createEventSubscription<{
          readonly syncChangesAvailable?: { readonly workspaceId: string };
        }>(
          context.runtime.events,
          'syncChangesAvailable',
          (payload) => payload.syncChangesAvailable?.workspaceId === workspaceId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly syncChangesAvailable?: unknown })
          .syncChangesAvailable,
    },
    onNotification: {
      subscribe: (
        _parent,
        args,
        context,
      ): AsyncIterableIterator<unknown> => {
        const userId = String(args.userId);
        assertSelf(context.actor.userId, userId);
        return createEventSubscription<{
          readonly onNotification?: { readonly userId: string };
        }>(
          context.runtime.events,
          'onNotification',
          (payload) => payload.onNotification?.userId === userId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly onNotification?: unknown }).onNotification,
    },
    presenceChanged: {
      subscribe: (
        _parent,
        args,
        context,
      ): AsyncIterableIterator<unknown> => {
        const docId = String(args.docId);
        return createEventSubscription<{
          readonly presenceChanged?: { readonly docId?: string };
        }>(
          context.runtime.events,
          'presenceChanged',
          (payload) =>
            !payload.presenceChanged?.docId ||
            payload.presenceChanged.docId === docId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly presenceChanged?: unknown }).presenceChanged,
    },
    documentUpdated: {
      subscribe: (
        _parent,
        args,
        context,
      ): AsyncIterableIterator<unknown> => {
        const documentId = String(args.documentId);
        return createEventSubscription<{
          readonly documentUpdated?: { readonly documentId: string };
        }>(
          context.runtime.events,
          'documentUpdated',
          (payload) => payload.documentUpdated?.documentId === documentId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly documentUpdated?: unknown }).documentUpdated,
    },
  },
};
