'use client';

import { ApolloLink, Observable } from '@apollo/client';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { print, type OperationDefinitionNode } from 'graphql';
import { createClient, type Client as WsClient } from 'graphql-ws';
import { SYNC_CONFIG_CHANGED_EVENT } from '@/hooks/use-workspace-mode';
import { recordCloudOpsRtt } from '@/components/ThoughtsBoard/v2/collabDiagnostics';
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

const BOARD_ELEMENTS_OPS = new Set(['BoardElements', 'boardElements']);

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

export const DESKTOP_BOARD_RECONCILE_EVENT = 'desktop:board-reconcile';

const WS_RETRY_BASE_MS = 500;
const WS_RETRY_MAX_MS = 5_000;
const BOARD_SYNC_DEBOUNCE_MS = 2_500;
const MIRROR_RETRY_DELAYS_MS = [500, 1_500] as const;

interface BoardOpEntry {
  readonly id: string;
  readonly version: number;
  readonly [key: string]: unknown;
}

interface BoardMirrorQueueState {
  inFlight: boolean;
  pendingById: Map<string, BoardOpEntry>;
  latestOperation: ApolloLink.Operation | null;
  latestClientId: string | undefined;
  latestLocalDone: Promise<void> | null;
  retryAttempt: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
}

interface CachedRemoteAuth {
  readonly config: DesktopSyncConfig;
  readonly eligible: boolean;
}

const boardMirrorQueues = new Map<string, BoardMirrorQueueState>();
let cachedRemoteAuthByRuntime = new WeakMap<DesktopRuntime, CachedRemoteAuth>();
let pendingRemoteAuthByRuntime = new WeakMap<
  DesktopRuntime,
  Promise<CachedRemoteAuth>
>();
let remoteAuthEpoch = 0;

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
let nextBoardSubId = 1;
const activeBoardWsSubs = new Map<number, string>();

async function getCachedRemoteAuth(
  runtime: DesktopRuntime,
): Promise<CachedRemoteAuth> {
  const cached = cachedRemoteAuthByRuntime.get(runtime);
  if (cached) {
    return cached;
  }
  const pending = pendingRemoteAuthByRuntime.get(runtime);
  if (pending) {
    return pending;
  }
  const epoch = remoteAuthEpoch;
  const promise = Promise.all([
    runtime.getSyncConfig(),
    runtime.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
  ])
    .then(([config, rawToken]) => {
      const entry: CachedRemoteAuth = {
        config,
        eligible: isRemoteEligible(config, rawToken),
      };
      if (epoch === remoteAuthEpoch) {
        cachedRemoteAuthByRuntime.set(runtime, entry);
      }
      return entry;
    })
    .finally(() => {
      if (epoch === remoteAuthEpoch) {
        pendingRemoteAuthByRuntime.delete(runtime);
      }
    });
  pendingRemoteAuthByRuntime.set(runtime, promise);
  return promise;
}

export function hasActiveBoardWsSubscriptions(): boolean {
  return activeBoardWsSubs.size > 0;
}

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
  for (const queue of boardMirrorQueues.values()) {
    if (queue.retryTimer !== null) {
      clearTimeout(queue.retryTimer);
      queue.retryTimer = null;
    }
  }
  boardMirrorQueues.clear();
  activeBoardWsSubs.clear();
  remoteAuthEpoch += 1;
  cachedRemoteAuthByRuntime = new WeakMap();
  pendingRemoteAuthByRuntime = new WeakMap();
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

  if (typeof window !== 'undefined' && typeof client.on === 'function') {
    let hasConnectedOnce = false;
    client.on('connected', () => {
      if (hasConnectedOnce) {
        window.dispatchEvent(new CustomEvent('logyx:ws-connected'));
      } else {
        hasConnectedOnce = true;
      }
    });
  }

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

function dispatchBoardReconcile(
  boardId: string,
  elements: readonly Record<string, unknown>[],
): void {
  if (typeof window === 'undefined' || elements.length === 0) return;
  window.dispatchEvent(
    new CustomEvent(DESKTOP_BOARD_RECONCILE_EVENT, {
      detail: { boardId, elements },
    }),
  );
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBatchBoardOutboxCovered(
  payload: Record<string, unknown>,
  entryEntityId: string,
  boardId: string,
  sentVersionById: ReadonlyMap<string, number>,
): boolean {
  const payloadBoardId =
    typeof payload.boardId === 'string' ? payload.boardId : entryEntityId;
  if (payloadBoardId !== boardId || !Array.isArray(payload.elements)) {
    return false;
  }
  if (payload.elements.length === 0) {
    return false;
  }
  return payload.elements.every((item) => {
    if (!isRecordObject(item)) return false;
    if (typeof item.id !== 'string' || typeof item.version !== 'number') {
      return false;
    }
    const mirroredVersion = sentVersionById.get(item.id);
    return mirroredVersion !== undefined && mirroredVersion >= item.version;
  });
}

function isBoardOutboxEntryCoveredByMirror(
  entry: {
    readonly entityType: string;
    readonly entityId: string;
    readonly payload: Record<string, unknown>;
  },
  boardId: string,
  sentVersionById: ReadonlyMap<string, number>,
): boolean {
  if (entry.entityType !== 'boardElement' || !isRecordObject(entry.payload)) {
    return false;
  }
  if (Array.isArray(entry.payload.elements)) {
    return isBatchBoardOutboxCovered(
      entry.payload,
      entry.entityId,
      boardId,
      sentVersionById,
    );
  }
  const payloadBoardId =
    typeof entry.payload.thoughtsBoardId === 'string'
      ? entry.payload.thoughtsBoardId
      : typeof entry.payload.boardId === 'string'
        ? entry.payload.boardId
        : '';
  if (payloadBoardId && payloadBoardId !== boardId) {
    return false;
  }
  const elementId =
    typeof entry.payload.id === 'string' ? entry.payload.id : entry.entityId;
  const entryVersion = entry.payload.version;
  if (typeof entryVersion !== 'number') {
    return false;
  }
  const mirroredVersion = sentVersionById.get(elementId);
  return mirroredVersion !== undefined && mirroredVersion >= entryVersion;
}

async function markMirroredBoardOutboxSynced(
  runtime: DesktopRuntime,
  boardId: string,
  sentVersionById: ReadonlyMap<string, number>,
): Promise<void> {
  const outbox = runtime.persistence?.outbox;
  if (
    !outbox ||
    typeof outbox.listPending !== 'function' ||
    typeof outbox.markSynced !== 'function' ||
    sentVersionById.size === 0
  ) {
    return;
  }
  try {
    const pending = await outbox.listPending(runtime.workspaceId, 100);
    const idsToSync = pending
      .filter((entry) =>
        isBoardOutboxEntryCoveredByMirror(entry, boardId, sentVersionById),
      )
      .map((entry) => entry.id);
    if (idsToSync.length > 0) {
      await outbox.markSynced(idsToSync);
    }
  } catch {
    // Leave outbox rows pending if local SQLite compaction fails.
  }
}

function flushBoardMirrorQueue(
  boardId: string,
  getRuntime: () => Promise<DesktopRuntime>,
  wsClientFactory: typeof createClient,
  boardSyncDebounceMs: number,
): void {
  const queue = boardMirrorQueues.get(boardId);
  if (!queue || queue.inFlight || queue.pendingById.size === 0 || !queue.latestOperation) {
    return;
  }
  if (queue.retryTimer !== null) {
    clearTimeout(queue.retryTimer);
    queue.retryTimer = null;
  }
  const ops = Array.from(queue.pendingById.values());
  const sentVersionById = new Map<string, number>();
  for (const op of ops) {
    sentVersionById.set(op.id, op.version);
  }
  queue.pendingById.clear();
  queue.inFlight = true;
  const baseOp = queue.latestOperation;
  const clientId = queue.latestClientId;
  const localDone = queue.latestLocalDone;
  const nextVars: Record<string, unknown> = {
    ...(baseOp.variables as Record<string, unknown>),
    boardId,
    ops,
    ...(clientId ? { clientId } : {}),
  };
  const remoteOp = cloneOperationWithVariables(baseOp, nextVars);
  let shouldRetry = false;

  void getRuntime()
    .then(async (runtime) => {
      const auth = await getCachedRemoteAuth(runtime);
      if (!auth.eligible) {
        return;
      }
      const wsLink = getOrCreateWsLink(runtime, auth.config, wsClientFactory);
      const wsStartMs = Date.now();
      let succeeded = false;
      await new Promise<void>((resolve) => {
        const sub = wsLink.request(remoteOp).subscribe({
          next: (val) => {
            const typedVal = val as {
              errors?: readonly unknown[];
              data?: {
                applyBoardOps?: {
                  accepted?: Record<string, unknown>[];
                  rejected?: Record<string, unknown>[];
                };
              };
            };
            const payload = typedVal?.data?.applyBoardOps;
            if (!payload) return;
            if (!typedVal.errors?.length) {
              succeeded = true;
              recordCloudOpsRtt(Date.now() - wsStartMs);
            }
            const reconcileList: Record<string, unknown>[] = [];
            for (const rej of payload.rejected ?? []) {
              reconcileList.push(rej);
            }
            for (const acc of payload.accepted ?? []) {
              const id = typeof acc.id === 'string' ? acc.id : '';
              const sentVersion = sentVersionById.get(id);
              const returnedVersion =
                typeof acc.version === 'number' ? acc.version : -1;
              if (sentVersion !== undefined && returnedVersion > sentVersion) {
                reconcileList.push(acc);
              }
            }
            if (reconcileList.length > 0) {
              dispatchBoardReconcile(boardId, reconcileList);
              scheduleDebouncedBoardSync(runtime, boardSyncDebounceMs);
            }
          },
          error: () => {
            succeeded = false;
            sub.unsubscribe();
            resolve();
          },
          complete: () => {
            sub.unsubscribe();
            resolve();
          },
        });
      });
      if (succeeded) {
        queue.retryAttempt = 0;
        if (localDone) {
          await localDone.catch(() => undefined);
        }
        await markMirroredBoardOutboxSynced(runtime, boardId, sentVersionById);
      } else {
        for (const op of ops) {
          const pending = queue.pendingById.get(op.id);
          if (!pending || pending.version < op.version) {
            queue.pendingById.set(op.id, op);
          }
        }
        shouldRetry = queue.retryAttempt < MIRROR_RETRY_DELAYS_MS.length;
      }
    })
    .catch(() => {
      for (const op of ops) {
        const pending = queue.pendingById.get(op.id);
        if (!pending || pending.version < op.version) {
          queue.pendingById.set(op.id, op);
        }
      }
      shouldRetry = queue.retryAttempt < MIRROR_RETRY_DELAYS_MS.length;
    })
    .finally(() => {
      queue.inFlight = false;
      if (queue.pendingById.size === 0) {
        boardMirrorQueues.delete(boardId);
        return;
      }
      if (shouldRetry) {
        const delayMs =
          MIRROR_RETRY_DELAYS_MS[queue.retryAttempt] ??
          MIRROR_RETRY_DELAYS_MS[MIRROR_RETRY_DELAYS_MS.length - 1];
        queue.retryAttempt += 1;
        queue.retryTimer = setTimeout(() => {
          queue.retryTimer = null;
          flushBoardMirrorQueue(
            boardId,
            getRuntime,
            wsClientFactory,
            boardSyncDebounceMs,
          );
        }, delayMs);
        return;
      }
      flushBoardMirrorQueue(
        boardId,
        getRuntime,
        wsClientFactory,
        boardSyncDebounceMs,
      );
    });
}

function enqueueBoardOpsMirror(
  operation: ApolloLink.Operation,
  getRuntime: () => Promise<DesktopRuntime>,
  wsClientFactory: typeof createClient,
  boardSyncDebounceMs: number,
  localDone: Promise<void>,
): void {
  const vars = operation.variables as Record<string, unknown> | undefined;
  const boardId = typeof vars?.boardId === 'string' ? vars.boardId : '';
  const ops = Array.isArray(vars?.ops) ? (vars.ops as BoardOpEntry[]) : [];
  if (!boardId || ops.length === 0) return;

  let queue = boardMirrorQueues.get(boardId);
  if (!queue) {
    queue = {
      inFlight: false,
      pendingById: new Map(),
      latestOperation: operation,
      latestClientId:
        typeof vars?.clientId === 'string' ? vars.clientId : undefined,
      latestLocalDone: localDone,
      retryAttempt: 0,
      retryTimer: null,
    };
    boardMirrorQueues.set(boardId, queue);
  }
  queue.latestOperation = operation;
  queue.latestLocalDone = localDone;
  if (typeof vars?.clientId === 'string') {
    queue.latestClientId = vars.clientId;
  }
  for (const op of ops) {
    if (op && typeof op.id === 'string') {
      queue.pendingById.set(op.id, op);
    }
  }
  flushBoardMirrorQueue(boardId, getRuntime, wsClientFactory, boardSyncDebounceMs);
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
    const vars = operation.variables as Record<string, unknown> | undefined;
    const isWsSub =
      info.kind === 'subscription' && matchesOpSet(info, WS_SUBSCRIPTION_OPS);
    const isWsMut =
      info.kind === 'mutation' && matchesOpSet(info, WS_MUTATION_OPS);
    const isDualWriteWsMut =
      info.kind === 'mutation' && matchesOpSet(info, DUAL_WRITE_WS_OPS);
    const isBoardCatchUpQuery =
      info.kind === 'query' &&
      matchesOpSet(info, BOARD_ELEMENTS_OPS) &&
      typeof vars?.sinceSeq === 'number';
    const isRemoteHttp =
      ((info.kind === 'query' || info.kind === 'mutation') &&
        matchesOpSet(info, REMOTE_HTTP_OPS)) ||
      isBoardCatchUpQuery;

    if (!isWsSub && !isWsMut && !isDualWriteWsMut && !isRemoteHttp) {
      return localLink.request(operation, forward);
    }

    ensureSyncConfigListener();

    if (isDualWriteWsMut) {
      return new Observable<ApolloLink.Result>((observer) => {
        let closed = false;
        let resolveLocalDone!: () => void;
        const localDone = new Promise<void>((resolve) => {
          resolveLocalDone = resolve;
        });
        const localSub = localLink.request(operation, forward).subscribe({
          next: (val) => {
            if (!closed) observer.next(val);
          },
          error: (err: unknown) => {
            resolveLocalDone();
            if (!closed) observer.error(err);
          },
          complete: () => {
            resolveLocalDone();
            if (!closed) observer.complete();
          },
        });

        // Serialized per-board WS mirror coalesces rapid ops & surfaces server rejections.
        enqueueBoardOpsMirror(
          operation,
          getRuntime,
          wsClientFactory,
          boardSyncDebounceMs,
          localDone,
        );

        return () => {
          closed = true;
          resolveLocalDone();
          localSub.unsubscribe();
        };
      });
    }

    return new Observable<ApolloLink.Result>((observer) => {
      let closed = false;
      let innerSub: { unsubscribe(): void } | null = null;
      let boardSubId: number | null = null;

      const releaseBoardSub = (): void => {
        if (boardSubId !== null) {
          activeBoardWsSubs.delete(boardSubId);
          boardSubId = null;
        }
      };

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
          const auth = await getCachedRemoteAuth(runtime);
          if (closed) return;

          if (!auth.eligible) {
            subscribeLocal();
            return;
          }

          const rewrittenVars = await rewriteRemoteVariables(
            runtime,
            auth.config,
            info,
            operation.variables as Record<string, unknown> | undefined,
          );
          if (closed) return;

          if (isWsSub || isWsMut) {
            const wsLink = getOrCreateWsLink(runtime, auth.config, wsClientFactory);
            const remoteOp = cloneOperationWithVariables(operation, rewrittenVars);
            const isBoardOpsSub = isWsSub && matchesOpSet(info, BOARD_OPS_NAMES);
            const subClientId =
              typeof rewrittenVars.clientId === 'string'
                ? rewrittenVars.clientId
                : null;
            if (isBoardOpsSub) {
              const boardId =
                typeof rewrittenVars.boardId === 'string'
                  ? rewrittenVars.boardId
                  : '';
              boardSubId = nextBoardSubId++;
              activeBoardWsSubs.set(boardSubId, boardId);
            }

            innerSub = wsLink.request(remoteOp).subscribe({
              next: (val) => {
                if (closed) return;
                observer.next(val);
                if (isBoardOpsSub) {
                  const eventClientId = (
                    val as { data?: { boardOps?: { clientId?: string | null } } }
                  )?.data?.boardOps?.clientId;
                  if (subClientId && eventClientId === subClientId) {
                    return;
                  }
                  scheduleDebouncedBoardSync(runtime, boardSyncDebounceMs);
                }
              },
              error: (err: unknown) => {
                releaseBoardSub();
                if (!closed) observer.error(err);
              },
              complete: () => {
                releaseBoardSub();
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
            if (matchesOpSet(info, WORKSPACE_SCOPED_OPS) || isBoardCatchUpQuery) {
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
        releaseBoardSub();
        innerSub?.unsubscribe();
        innerSub = null;
      };
    });
  });
}
