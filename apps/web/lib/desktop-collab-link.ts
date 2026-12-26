'use client';

import { ApolloLink, Observable } from '@apollo/client';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { print, type OperationDefinitionNode } from 'graphql';
import { createClient, type Client as WsClient } from 'graphql-ws';
import { SYNC_CONFIG_CHANGED_EVENT } from '@/hooks/use-workspace-mode';
import {
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  normalizeBearerToken,
  normalizeServerOrigin,
  type DesktopRuntime,
  type DesktopSyncConfig,
} from './desktop-runtime';

const WS_SUBSCRIPTION_OPS = new Set([
  'BoardPresence',
  'boardPresence',
  'BoardOps',
  'boardOps',
  'PresenceChanged',
  'presenceChanged',
  'OnNotification',
  'onNotification',
  'SyncChangesAvailable',
  'syncChangesAvailable',
]);

const WS_MUTATION_OPS = new Set([
  'UpdateBoardPresence',
  'updateBoardPresence',
  'UpdatePresence',
  'updatePresence',
  'RemovePresence',
  'removePresence',
]);

const DUAL_WRITE_WS_OPS = new Set([
  'ApplyBoardOps',
  'applyBoardOps',
]);

const REMOTE_HTTP_OPS = new Set([
  'GetNotifications',
  'getNotifications',
  'MarkNotificationAsRead',
  'markNotificationAsRead',
  'MarkAllNotificationsAsRead',
  'markAllNotificationsAsRead',
  'GetWorkspaceMembers',
  'workspaceMembers',
]);

const USER_SCOPED_OPS = new Set([
  'OnNotification',
  'onNotification',
  'GetNotifications',
  'getNotifications',
  'MarkAllNotificationsAsRead',
  'markAllNotificationsAsRead',
]);

const WORKSPACE_SCOPED_OPS = new Set([
  'GetWorkspaceMembers',
  'workspaceMembers',
  'SyncChangesAvailable',
  'syncChangesAvailable',
]);

const BOARD_OPS_NAMES = new Set(['BoardOps', 'boardOps']);

const WS_RETRY_BASE_MS = 500;
const WS_RETRY_MAX_MS = 5_000;
const BOARD_SYNC_DEBOUNCE_MS = 600;

interface RemoteWsState {
  key: string | null;
  client: WsClient | null;
  link: GraphQLWsLink | null;
}

const wsState: RemoteWsState = {
  key: null,
  client: null,
  link: null,
};

let boardSyncTimer: ReturnType<typeof setTimeout> | null = null;
let syncListenerAttached = false;

export interface DesktopHybridLinkOptions {
  readonly createWsClient?: typeof createClient;
  readonly boardSyncDebounceMs?: number;
}

interface OperationTargetInfo {
  readonly operationName: string | null;
  readonly rootFieldName: string | null;
  readonly kind: 'query' | 'mutation' | 'subscription' | null;
}

function getOperationTarget(operation: ApolloLink.Operation): OperationTargetInfo {
  const def = getMainDefinition(operation.query);
  if (def.kind !== 'OperationDefinition') {
    return { operationName: null, rootFieldName: null, kind: null };
  }
  const opDef = def as OperationDefinitionNode;
  const firstSelection = opDef.selectionSet.selections.find(
    (sel) => sel.kind === 'Field',
  );
  return {
    operationName: opDef.name?.value ?? operation.operationName ?? null,
    rootFieldName:
      firstSelection && firstSelection.kind === 'Field'
        ? firstSelection.name.value
        : null,
    kind: opDef.operation,
  };
}

function matchesOpSet(info: OperationTargetInfo, set: ReadonlySet<string>): boolean {
  return Boolean(
    (info.operationName && set.has(info.operationName)) ||
      (info.rootFieldName && set.has(info.rootFieldName)),
  );
}

function isRemoteEligible(
  config: DesktopSyncConfig,
  rawToken: string | null,
): boolean {
  const token = rawToken ? normalizeBearerToken(rawToken) : '';
  return Boolean(
    config.cloudWorkspaceId &&
      config.cloudWorkspaceId.trim().length > 0 &&
      config.serverUrl.trim().length > 0 &&
      token.length > 0,
  );
}

function disposeActiveWsClient(): void {
  const existing = wsState.client;
  wsState.key = null;
  wsState.client = null;
  wsState.link = null;
  if (existing) {
    void Promise.resolve(existing.dispose()).catch(() => undefined);
  }
}

export function reconnectDesktopCollabClient(): void {
  if (boardSyncTimer !== null) {
    clearTimeout(boardSyncTimer);
    boardSyncTimer = null;
  }
  disposeActiveWsClient();
}

function ensureSyncConfigListener(): void {
  if (syncListenerAttached || typeof window === 'undefined') {
    return;
  }
  syncListenerAttached = true;
  window.addEventListener(SYNC_CONFIG_CHANGED_EVENT, () => {
    reconnectDesktopCollabClient();
  });
}

function getOrCreateWsLink(
  runtime: DesktopRuntime,
  config: DesktopSyncConfig,
  wsClientFactory: typeof createClient,
): GraphQLWsLink {
  const graphqlEndpoint = normalizeServerOrigin(config.serverUrl).graphqlEndpoint;
  const wsUrl = graphqlEndpoint.replace(/^http/i, 'ws');
  const key = `${wsUrl}|${config.cloudWorkspaceId ?? ''}`;

  if (wsState.key === key && wsState.link) {
    return wsState.link;
  }

  disposeActiveWsClient();

  const client = wsClientFactory({
    url: wsUrl,
    keepAlive: 15_000,
    retryAttempts: Infinity,
    shouldRetry: () => true,
    retryWait: async (retries) => {
      const delay = Math.min(
        WS_RETRY_BASE_MS * Math.pow(2, Math.min(retries, 4)),
        WS_RETRY_MAX_MS,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    },
    connectionParams: async () => {
      try {
        const res = await runtime.executeRemoteGraphQL<{
          generateWsToken?: string;
        }>('mutation { generateWsToken }');
        return { token: res.data?.generateWsToken ?? null };
      } catch {
        return {};
      }
    },
  });

  const link = new GraphQLWsLink(client);
  wsState.key = key;
  wsState.client = client;
  wsState.link = link;
  return link;
}

async function rewriteRemoteVariables(
  runtime: DesktopRuntime,
  config: DesktopSyncConfig,
  info: OperationTargetInfo,
  variables: Record<string, unknown> | undefined,
): Promise<Record<string, unknown>> {
  const nextVars: Record<string, unknown> = variables ? { ...variables } : {};

  if (matchesOpSet(info, USER_SCOPED_OPS)) {
    const accountUserId =
      config.accountUserId ?? (await runtime.ensureRemoteAccountIdentity());
    if (accountUserId) {
      nextVars.userId = accountUserId;
    }
  }

  if (matchesOpSet(info, WORKSPACE_SCOPED_OPS) && config.cloudWorkspaceId) {
    const currentWsId =
      typeof nextVars.workspaceId === 'string' ? nextVars.workspaceId : '';
    if (!currentWsId || currentWsId === runtime.workspaceId) {
      nextVars.workspaceId = config.cloudWorkspaceId;
    }
  }

  return nextVars;
}

function cloneOperationWithVariables(
  operation: ApolloLink.Operation,
  variables: Record<string, unknown>,
): ApolloLink.Operation {
  return {
    ...operation,
    variables,
    getContext: () => operation.getContext(),
    setContext: (context) => operation.setContext(context),
  };
}

function scheduleDebouncedBoardSync(
  runtime: DesktopRuntime,
  delayMs: number,
): void {
  if (boardSyncTimer !== null) {
    clearTimeout(boardSyncTimer);
  }
  boardSyncTimer = setTimeout(() => {
    boardSyncTimer = null;
    void runtime.syncController.syncNow().catch(() => undefined);
  }, delayMs);
}

interface RemoteMemberUser {
  readonly id?: unknown;
  readonly email?: unknown;
  readonly name?: unknown;
  readonly image?: unknown;
}

interface RemoteMemberItem {
  readonly userId?: unknown;
  readonly email?: unknown;
  readonly user?: RemoteMemberUser | null;
}

async function cacheRemoteMembersLocally(
  runtime: DesktopRuntime,
  data: Record<string, unknown> | null | undefined,
): Promise<void> {
  const rawMembers = data?.workspaceMembers;
  if (!Array.isArray(rawMembers) || rawMembers.length === 0) {
    return;
  }
  const nowIso = new Date().toISOString();
  for (const item of rawMembers) {
    if (!item || typeof item !== 'object') continue;
    const member = item as RemoteMemberItem;
    const user = member.user;
    const userId =
      typeof user?.id === 'string' && user.id.length > 0
        ? user.id
        : typeof member.userId === 'string' && member.userId.length > 0
          ? member.userId
          : '';
    if (!userId) continue;
    const rawEmail =
      typeof user?.email === 'string' && user.email.trim().length > 0
        ? user.email.trim()
        : typeof member.email === 'string' && member.email.trim().length > 0
          ? member.email.trim()
          : `${userId}@synced.logyxcode.local`;
    const name = typeof user?.name === 'string' ? user.name : null;
    const image = typeof user?.image === 'string' ? user.image : null;

    try {
      await runtime.executor.execute(
        `INSERT OR IGNORE INTO "User" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
         VALUES (?, ?, ?, 1, ?, ?, ?)`,
        [userId, name, rawEmail, image, nowIso, nowIso],
      );
      if (name !== null || image !== null) {
        await runtime.executor.execute(
          `UPDATE "User"
           SET "name" = COALESCE(?, "name"),
               "image" = COALESCE(?, "image"),
               "updatedAt" = ?
           WHERE "id" = ?`,
          [name, image, nowIso, userId],
        );
      }
    } catch {
      // Best-effort cache; ignore unique email conflicts or offline write errors.
    }
  }
}

export function createDesktopHybridLink(
  getRuntime: () => Promise<DesktopRuntime>,
  localLink: ApolloLink,
  options: DesktopHybridLinkOptions = {},
): ApolloLink {
  const wsClientFactory = options.createWsClient ?? createClient;
  const boardSyncDebounceMs =
    options.boardSyncDebounceMs ?? BOARD_SYNC_DEBOUNCE_MS;

  return new ApolloLink((operation, forward) => {
    const info = getOperationTarget(operation);
    const isWsSub =
      info.kind === 'subscription' && matchesOpSet(info, WS_SUBSCRIPTION_OPS);
    const isWsMut =
      info.kind === 'mutation' && matchesOpSet(info, WS_MUTATION_OPS);
    const isDualWriteWsMut =
      info.kind === 'mutation' && matchesOpSet(info, DUAL_WRITE_WS_OPS);
    const isRemoteHttp =
      (info.kind === 'query' || info.kind === 'mutation') &&
      matchesOpSet(info, REMOTE_HTTP_OPS);

    if (!isWsSub && !isWsMut && !isDualWriteWsMut && !isRemoteHttp) {
      return localLink.request(operation, forward);
    }

    ensureSyncConfigListener();

    if (isDualWriteWsMut) {
      return new Observable<ApolloLink.Result>((observer) => {
        let closed = false;
        const localSub = localLink.request(operation, forward).subscribe({
          next: (val) => {
            if (!closed) observer.next(val);
          },
          error: (err: unknown) => {
            if (!closed) observer.error(err);
          },
          complete: () => {
            if (!closed) observer.complete();
          },
        });

        // Fire-and-forget WS mirror must survive localLink completing synchronously.
        void getRuntime()
          .then(async (runtime) => {
            const [config, rawToken] = await Promise.all([
              runtime.getSyncConfig(),
              runtime.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
            ]);
            if (!isRemoteEligible(config, rawToken)) return;
            const wsLink = getOrCreateWsLink(runtime, config, wsClientFactory);
            const mirrorSub = wsLink.request(operation).subscribe({
              next: () => {
                mirrorSub.unsubscribe();
              },
              error: () => {
                mirrorSub.unsubscribe();
              },
              complete: () => {
                mirrorSub.unsubscribe();
              },
            });
          })
          .catch(() => undefined);

        return () => {
          closed = true;
          localSub.unsubscribe();
        };
      });
    }

    return new Observable<ApolloLink.Result>((observer) => {
      let closed = false;
      let innerSub: { unsubscribe(): void } | null = null;

      const subscribeLocal = (): void => {
        if (closed) return;
        innerSub = localLink.request(operation, forward).subscribe({
          next: (val) => {
            if (!closed) observer.next(val);
          },
          error: (err: unknown) => {
            if (!closed) observer.error(err);
          },
          complete: () => {
            if (!closed) observer.complete();
          },
        });
      };

      void getRuntime()
        .then(async (runtime) => {
          if (closed) return;
          const [config, rawToken] = await Promise.all([
            runtime.getSyncConfig(),
            runtime.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
          ]);
          if (closed) return;

          if (!isRemoteEligible(config, rawToken)) {
            subscribeLocal();
            return;
          }

          const rewrittenVars = await rewriteRemoteVariables(
            runtime,
            config,
            info,
            operation.variables as Record<string, unknown> | undefined,
          );
          if (closed) return;

          if (isWsSub || isWsMut) {
            const wsLink = getOrCreateWsLink(runtime, config, wsClientFactory);
            const remoteOp = cloneOperationWithVariables(operation, rewrittenVars);
            const isBoardOpsSub = isWsSub && matchesOpSet(info, BOARD_OPS_NAMES);

            innerSub = wsLink.request(remoteOp).subscribe({
              next: (val) => {
                if (closed) return;
                observer.next(val);
                if (isBoardOpsSub) {
                  scheduleDebouncedBoardSync(runtime, boardSyncDebounceMs);
                }
              },
              error: (err: unknown) => {
                if (!closed) observer.error(err);
              },
              complete: () => {
                if (!closed) observer.complete();
              },
            });
            return;
          }

          // Remote HTTP GraphQL operation via Tauri Rust fetch (no CORS issues)
          try {
            const result = await runtime.executeRemoteGraphQL<
              Record<string, unknown>
            >(
              print(operation.query),
              rewrittenVars,
              info.operationName ?? undefined,
            );
            if (closed) return;

            if (matchesOpSet(info, WORKSPACE_SCOPED_OPS) && result.data) {
              await cacheRemoteMembersLocally(runtime, result.data);
            }
            if (closed) return;

            observer.next(result as unknown as ApolloLink.Result);
            observer.complete();
          } catch (error) {
            if (closed) return;
            if (matchesOpSet(info, WORKSPACE_SCOPED_OPS)) {
              subscribeLocal();
              return;
            }
            observer.error(error);
          }
        })
        .catch((error: unknown) => {
          if (!closed) {
            observer.error(error);
          }
        });

      return () => {
        closed = true;
        innerSub?.unsubscribe();
        innerSub = null;
      };
    });
  });
}
