/**
 * @jest-environment jsdom
 */
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';
import type { Client as WsClient, SubscribePayload } from 'graphql-ws';
import { SYNC_CONFIG_CHANGED_EVENT } from '@/hooks/use-workspace-mode';

jest.mock('./desktop-runtime', () => ({
  DEFAULT_SYNC_TOKEN_ACCOUNT: 'cloud-sync-bearer-token',
  acquireSharedDesktopRuntime: jest.fn(),
  isTauriRuntime: jest.fn(() => true),
  normalizeBearerToken: (raw: string) =>
    raw.trim().replace(/^Bearer\s+/i, '').trim(),
  normalizeServerOrigin: (input: string) => {
    const parsed = new URL(input.trim());
    const basePath = parsed.pathname.replace(/\/+$/, '').replace(/\/graphql$/i, '');
    const origin = `${parsed.origin}${basePath}`;
    return { origin, graphqlEndpoint: `${origin}/graphql` };
  },
}));

import {
  getCollabDebugSnapshot,
  resetCollabDebug,
} from '@/components/ThoughtsBoard/v2/collabDiagnostics';
import {
  createDesktopHybridLink,
  hasActiveBoardWsSubscriptions,
  reconnectDesktopCollabClient,
} from './desktop-collab-link';
import type { DesktopRuntime } from './desktop-runtime';

function obsOf(result: ApolloLink.Result): Observable<ApolloLink.Result> {
  return new Observable<ApolloLink.Result>((observer) => {
    observer.next(result);
    observer.complete();
  });
}

const dummyExecuteContext: ApolloLink.ExecuteContext = {
  client: new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  }),
};

interface MockWsHarness {
  readonly subscriptions: Array<{
    payload: SubscribePayload;
    next: (value: unknown) => void;
    error: (err: unknown) => void;
    complete: () => void;
  }>;
  readonly dispose: jest.Mock;
  readonly factory: jest.Mock;
}

function createMockWsHarness(): MockWsHarness {
  const subscriptions: MockWsHarness['subscriptions'] = [];
  const dispose = jest.fn(async () => undefined);
  const factory = jest.fn(() => {
    const client = {
      subscribe: (
        payload: SubscribePayload,
        sink: {
          next: (value: unknown) => void;
          error: (err: unknown) => void;
          complete: () => void;
        },
      ) => {
        subscriptions.push({ payload, ...sink });
        return () => undefined;
      },
      dispose,
      terminate: jest.fn(),
      on: jest.fn(() => () => undefined),
      iterate: jest.fn(),
    } as unknown as WsClient;
    return client;
  });
  return { subscriptions, dispose, factory };
}

function createRuntimeMock(overrides?: {
  cloudWorkspaceId?: string | null;
  accountUserId?: string | null;
  token?: string | null;
  executeRemoteGraphQL?: jest.Mock;
  executorExecute?: jest.Mock;
  syncNow?: jest.Mock;
  listPending?: jest.Mock;
  markSynced?: jest.Mock;
}) {
  const executeRemoteGraphQL =
    overrides?.executeRemoteGraphQL ??
    jest.fn(async () => ({ data: {}, errors: undefined }));
  const executorExecute =
    overrides?.executorExecute ?? jest.fn(async () => ({ changes: 1 }));
  const syncNow =
    overrides?.syncNow ?? jest.fn(async () => ({ pushedCount: 0, pulledCount: 0 }));
  const listPending =
    overrides?.listPending ?? jest.fn(async () => []);
  const markSynced =
    overrides?.markSynced ?? jest.fn(async () => undefined);

  const runtime = {
    workspaceId: 'local_ws',
    persistence: {
      outbox: {
        listPending,
        markSynced,
      },
    },
    getSyncConfig: jest.fn(async () => ({
      serverUrl: 'https://api.logyxcode.dev/graphql',
      cloudWorkspaceId:
        overrides?.cloudWorkspaceId === undefined
          ? 'cloud_ws_1'
          : overrides.cloudWorkspaceId,
      cloudWorkspaceName: 'Team',
      cloudWorkspaceLogo: null,
      autoSyncEnabled: true,
      accountUserId:
        overrides?.accountUserId === undefined
          ? 'cloud_u_1'
          : overrides.accountUserId,
      accountEmail: 'member@example.com',
      accountName: 'Member',
      accountImage: null,
      cachedCloudPlan: null,
      uploadsBackfilledForWorkspaceId: null,
    })),
    keychain: {
      get: jest.fn(async () =>
        overrides?.token === undefined ? 'tok_123' : overrides.token,
      ),
    },
    ensureRemoteAccountIdentity: jest.fn(async () => 'cloud_u_backfilled'),
    executeRemoteGraphQL,
    executor: { execute: executorExecute },
    syncController: { syncNow },
  } as unknown as DesktopRuntime;

  return {
    runtime,
    executeRemoteGraphQL,
    executorExecute,
    syncNow,
    listPending,
    markSynced,
  };
}

function runLink(
  link: ApolloLink,
  query: ReturnType<typeof gql>,
  variables: Record<string, unknown> = {},
): Promise<ApolloLink.Result> {
  return new Promise((resolve, reject) => {
    const obs = ApolloLink.execute(link, { query, variables }, dummyExecuteContext);
    let last: ApolloLink.Result | undefined;
    obs.subscribe({
      next: (val) => {
        last = val;
      },
      error: reject,
      complete: () => resolve(last ?? {}),
    });
  });
}

describe('desktop-collab-link', () => {
  afterEach(() => {
    reconnectDesktopCollabClient();
    jest.useRealTimers();
  });

  it('routes non-collab operations directly to localLink without hitting remote', async () => {
    const localSpy = jest.fn();
    const localLink = new ApolloLink((op) => {
      localSpy(op.operationName);
      return obsOf({ data: { myProjects: [] } });
    });
    const { runtime, executeRemoteGraphQL } = createRuntimeMock();
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const res = await runLink(
      hybrid,
      gql`
        query GetMyProjects($workspaceId: String!) {
          myProjects(workspaceId: $workspaceId) {
            id
          }
        }
      `,
      { workspaceId: 'local_ws' },
    );

    expect(res).toEqual({ data: { myProjects: [] } });
    expect(localSpy).toHaveBeenCalledWith('GetMyProjects');
    expect(executeRemoteGraphQL).not.toHaveBeenCalled();
    expect(ws.factory).not.toHaveBeenCalled();
  });

  it('routes boardPresence, boardOps, presenceChanged, onNotification, and UpdateBoardPresence over remote WS when linked', async () => {
    jest.useFakeTimers();
    const localSpy = jest.fn();
    const localLink = new ApolloLink((op) => {
      localSpy(op.operationName);
      return obsOf({ data: {} });
    });
    const { runtime, syncNow } = createRuntimeMock();
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
      boardSyncDebounceMs: 300,
    });

    const received: unknown[] = [];
    const boardSub = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          subscription BoardOps($boardId: String!) {
            boardOps(boardId: $boardId) {
              boardId
              seq
            }
          }
        `,
        variables: { boardId: 'b_1' },
      },
      dummyExecuteContext,
    ).subscribe({ next: (val) => received.push(val) });

    const notifSub = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          subscription OnNotification($userId: String!) {
            onNotification(userId: $userId) {
              id
            }
          }
        `,
        variables: { userId: 'local_owner' },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined });

    const mutSub = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          mutation UpdateBoardPresence($input: BoardPresenceInput!) {
            updateBoardPresence(input: $input)
          }
        `,
        variables: { input: { boardId: 'b_1', x: 1, y: 2 } },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined });

    for (let i = 0; i < 12; i += 1) {
      await Promise.resolve();
    }

    expect(ws.factory).toHaveBeenCalledTimes(1);
    expect(ws.factory).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'wss://api.logyxcode.dev/graphql' }),
    );
    expect(ws.subscriptions).toHaveLength(3);
    // Rewrites userId from local_owner -> cloud_u_1
    expect(ws.subscriptions[1]?.payload.variables).toEqual({
      userId: 'cloud_u_1',
    });

    // Inbound boardOps triggers debounced syncNow()
    ws.subscriptions[0]?.next({
      data: { boardOps: { boardId: 'b_1', seq: 5 } },
    });
    expect(received).toEqual([{ data: { boardOps: { boardId: 'b_1', seq: 5 } } }]);
    expect(syncNow).not.toHaveBeenCalled();
    jest.advanceTimersByTime(350);
    expect(syncNow).toHaveBeenCalledTimes(1);

    expect(localSpy).not.toHaveBeenCalled();

    boardSub.unsubscribe();
    notifSub.unsubscribe();
    mutSub.unsubscribe();
    reconnectDesktopCollabClient();
    expect(ws.dispose).toHaveBeenCalledTimes(1);
  });

  it('routes GetNotifications with rewritten userId and GetWorkspaceMembers with rewritten workspaceId + SQLite user cache', async () => {
    const localLink = new ApolloLink(() =>
      obsOf({ data: { workspaceMembers: [{ id: 'local_mem' }] } }),
    );
    const executeRemoteGraphQL = jest.fn(async (_q: string, vars?: Record<string, unknown>) => {
      if (vars?.workspaceId === 'cloud_ws_1') {
        return {
          data: {
            workspaceMembers: [
              {
                id: 'm_1',
                userId: 'cloud_u_2',
                email: 'omar@example.com',
                role: 'owner',
                user: { id: 'cloud_u_2', name: 'Omar', email: 'omar@example.com', image: null },
              },
            ],
          },
        };
      }
      return { data: { getNotifications: [{ id: 'n_1' }] } };
    });
    const { runtime, executorExecute } = createRuntimeMock({
      executeRemoteGraphQL,
    });
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const inputVars = { userId: 'local_owner' };
    const notifRes = await runLink(
      hybrid,
      gql`
        query GetNotifications($userId: String!) {
          getNotifications(userId: $userId) {
            id
          }
        }
      `,
      inputVars,
    );
    expect(notifRes).toEqual({ data: { getNotifications: [{ id: 'n_1' }] } });
    // Does not mutate caller variables object
    expect(inputVars.userId).toBe('local_owner');
    expect(executeRemoteGraphQL).toHaveBeenCalledWith(
      expect.stringContaining('GetNotifications'),
      { userId: 'cloud_u_1' },
      'GetNotifications',
    );

    const membersRes = await runLink(
      hybrid,
      gql`
        query GetWorkspaceMembers($workspaceId: String!) {
          workspaceMembers(workspaceId: $workspaceId) {
            id
            userId
          }
        }
      `,
      { workspaceId: 'local_ws' },
    );
    expect(membersRes.data).toMatchObject({
      workspaceMembers: [{ id: 'm_1', userId: 'cloud_u_2' }],
    });
    expect(executorExecute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT OR IGNORE INTO "User"'),
      expect.arrayContaining(['cloud_u_2', 'Omar', 'omar@example.com']),
    );
  });

  it('falls back to localLink for GetWorkspaceMembers when remote request fails offline, and when unlinked', async () => {
    const localLink = new ApolloLink(() =>
      obsOf({ data: { workspaceMembers: [{ id: 'local_fallback' }] } }),
    );
    const offlineFetch = jest.fn(async () => {
      throw new Error('Offline');
    });
    const { runtime } = createRuntimeMock({
      executeRemoteGraphQL: offlineFetch,
    });
    const hybrid = createDesktopHybridLink(async () => runtime, localLink);

    const offlineRes = await runLink(
      hybrid,
      gql`
        query GetWorkspaceMembers($workspaceId: String!) {
          workspaceMembers(workspaceId: $workspaceId) {
            id
          }
        }
      `,
      { workspaceId: 'local_ws' },
    );
    expect(offlineRes).toEqual({
      data: { workspaceMembers: [{ id: 'local_fallback' }] },
    });

    const unlinked = createRuntimeMock({ cloudWorkspaceId: null });
    const unlinkedHybrid = createDesktopHybridLink(
      async () => unlinked.runtime,
      localLink,
    );
    const unlinkedRes = await runLink(
      unlinkedHybrid,
      gql`
        query GetWorkspaceMembers($workspaceId: String!) {
          workspaceMembers(workspaceId: $workspaceId) {
            id
          }
        }
      `,
      { workspaceId: 'local_ws' },
    );
    expect(unlinkedRes).toEqual({
      data: { workspaceMembers: [{ id: 'local_fallback' }] },
    });
    expect(unlinked.executeRemoteGraphQL).not.toHaveBeenCalled();
  });

  it('serializes & coalesces ApplyBoardOps WS mirrors per board and dispatches reconcile on rejections', async () => {
    const localLink = new ApolloLink(() =>
      obsOf({ data: { applyBoardOps: { seq: 1 } } }),
    );
    const { runtime } = createRuntimeMock();
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const reconciled: unknown[] = [];
    const onReconcile = (ev: Event) => {
      reconciled.push((ev as CustomEvent).detail);
    };
    window.addEventListener('desktop:board-reconcile', onReconcile);

    const applyOpsDoc = gql`
      mutation ApplyBoardOps($boardId: ID!, $ops: [BoardElementOpInput!]!, $clientId: String) {
        applyBoardOps(boardId: $boardId, ops: $ops, clientId: $clientId) {
          seq
          accepted { id version }
          rejected { id version }
        }
      }
    `;

    const result = await runLink(hybrid, applyOpsDoc, {
      boardId: 'b_1',
      clientId: 'dev_1',
      ops: [{ id: 'el_1', version: 2 }],
    });
    expect(result).toEqual({ data: { applyBoardOps: { seq: 1 } } });

    // Fire two more updates while the first WS request is still in flight -> must coalesce!
    await runLink(hybrid, applyOpsDoc, {
      boardId: 'b_1',
      clientId: 'dev_1',
      ops: [{ id: 'el_1', version: 3 }],
    });
    await runLink(hybrid, applyOpsDoc, {
      boardId: 'b_1',
      clientId: 'dev_1',
      ops: [{ id: 'el_1', version: 4 }],
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ws.subscriptions).toHaveLength(1);
    expect(ws.subscriptions[0]?.payload.operationName).toBe('ApplyBoardOps');

    // Complete first request with a rejection -> triggers reconcile event and flushes coalesced v4 op
    ws.subscriptions[0]?.next({
      data: {
        applyBoardOps: {
          seq: 5,
          accepted: [],
          rejected: [{ id: 'el_1', version: 10 }],
        },
      },
    });
    ws.subscriptions[0]?.complete();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reconciled).toEqual([
      { boardId: 'b_1', elements: [{ id: 'el_1', version: 10 }] },
    ]);
    expect(ws.subscriptions).toHaveLength(2);
    expect(ws.subscriptions[1]?.payload.variables).toMatchObject({
      boardId: 'b_1',
      clientId: 'dev_1',
      ops: [{ id: 'el_1', version: 4 }],
    });

    window.removeEventListener('desktop:board-reconcile', onReconcile);
  });

  it('marks superseded pending SQLite boardElement outbox rows synced after successful ApplyBoardOps WS mirror', async () => {
    const localLink = new ApolloLink(() =>
      obsOf({ data: { applyBoardOps: { seq: 1 } } }),
    );
    const listPending = jest.fn(async () => [
      {
        id: 'ob_single_old',
        entityType: 'boardElement',
        entityId: 'el_1',
        payload: { id: 'el_1', thoughtsBoardId: 'b_1', version: 2 },
      },
      {
        id: 'ob_single_newer',
        entityType: 'boardElement',
        entityId: 'el_1',
        payload: { id: 'el_1', thoughtsBoardId: 'b_1', version: 5 },
      },
      {
        id: 'ob_batch_covered',
        entityType: 'boardElement',
        entityId: 'b_1',
        payload: {
          boardId: 'b_1',
          elements: [
            { id: 'el_1', version: 4 },
            { id: 'el_2', version: 2 },
          ],
        },
      },
      {
        id: 'ob_batch_partial',
        entityType: 'boardElement',
        entityId: 'b_1',
        payload: {
          boardId: 'b_1',
          elements: [
            { id: 'el_1', version: 4 },
            { id: 'el_2', version: 9 },
          ],
        },
      },
      {
        id: 'ob_other_board',
        entityType: 'boardElement',
        entityId: 'el_1',
        payload: { id: 'el_1', thoughtsBoardId: 'b_other', version: 1 },
      },
      {
        id: 'ob_doc',
        entityType: 'document',
        entityId: 'doc_1',
        payload: { id: 'doc_1', version: 1 },
      },
    ]);
    const markSynced = jest.fn(async () => undefined);
    const { runtime } = createRuntimeMock({ listPending, markSynced });
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const applyOpsDoc = gql`
      mutation ApplyBoardOps($boardId: ID!, $ops: [BoardElementOpInput!]!, $clientId: String) {
        applyBoardOps(boardId: $boardId, ops: $ops, clientId: $clientId) {
          seq
          accepted { id version }
          rejected { id version }
        }
      }
    `;

    await runLink(hybrid, applyOpsDoc, {
      boardId: 'b_1',
      clientId: 'dev_1',
      ops: [
        { id: 'el_1', version: 4 },
        { id: 'el_2', version: 3 },
      ],
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ws.subscriptions).toHaveLength(1);

    ws.subscriptions[0]?.next({
      data: {
        applyBoardOps: {
          seq: 12,
          accepted: [
            { id: 'el_1', version: 4 },
            { id: 'el_2', version: 3 },
          ],
          rejected: [],
        },
      },
    });
    ws.subscriptions[0]?.complete();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(listPending).toHaveBeenCalledWith('local_ws', 100);
    expect(markSynced).toHaveBeenCalledTimes(1);
    expect(markSynced).toHaveBeenCalledWith(['ob_single_old', 'ob_batch_covered']);
  });

  it('leaves local boardElement outbox rows pending when ApplyBoardOps WS mirror fails or returns errors', async () => {
    const localLink = new ApolloLink(() =>
      obsOf({ data: { applyBoardOps: { seq: 1 } } }),
    );
    const listPending = jest.fn(async () => [
      {
        id: 'ob_1',
        entityType: 'boardElement',
        entityId: 'el_1',
        payload: { id: 'el_1', thoughtsBoardId: 'b_1', version: 2 },
      },
    ]);
    const markSynced = jest.fn(async () => undefined);
    const { runtime } = createRuntimeMock({ listPending, markSynced });
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const applyOpsDoc = gql`
      mutation ApplyBoardOps($boardId: ID!, $ops: [BoardElementOpInput!]!) {
        applyBoardOps(boardId: $boardId, ops: $ops) {
          seq
          accepted { id version }
          rejected { id version }
        }
      }
    `;

    // Case 1: WS transport error
    await runLink(hybrid, applyOpsDoc, {
      boardId: 'b_1',
      ops: [{ id: 'el_1', version: 2 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    ws.subscriptions[0]?.error(new Error('offline'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Case 2: GraphQL errors alongside payload
    await runLink(hybrid, applyOpsDoc, {
      boardId: 'b_1',
      ops: [{ id: 'el_1', version: 2 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    ws.subscriptions[1]?.next({
      errors: [{ message: 'Conflict' }],
      data: { applyBoardOps: { seq: 0, accepted: [], rejected: [] } },
    });
    ws.subscriptions[1]?.complete();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(markSynced).not.toHaveBeenCalled();
  });

  it('tracks active BoardOps WS subscription lifecycle via hasActiveBoardWsSubscriptions()', async () => {
    const localLink = new ApolloLink(() => obsOf({ data: {} }));
    const { runtime } = createRuntimeMock();
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    expect(hasActiveBoardWsSubscriptions()).toBe(false);

    const presenceSub = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          subscription BoardPresence($boardId: String!) {
            boardPresence(boardId: $boardId) {
              boardId
            }
          }
        `,
        variables: { boardId: 'b_1' },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(hasActiveBoardWsSubscriptions()).toBe(false);

    const boardSub1 = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          subscription BoardOps($boardId: String!) {
            boardOps(boardId: $boardId) {
              boardId
              seq
            }
          }
        `,
        variables: { boardId: 'b_1' },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined });
    const boardSub2 = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          subscription BoardOps($boardId: String!) {
            boardOps(boardId: $boardId) {
              boardId
              seq
            }
          }
        `,
        variables: { boardId: 'b_2' },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined });

    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(hasActiveBoardWsSubscriptions()).toBe(true);

    boardSub1.unsubscribe();
    expect(hasActiveBoardWsSubscriptions()).toBe(true);

    boardSub2.unsubscribe();
    expect(hasActiveBoardWsSubscriptions()).toBe(false);

    const boardSub3 = ApolloLink.execute(
      hybrid,
      {
        query: gql`
          subscription BoardOps($boardId: String!) {
            boardOps(boardId: $boardId) {
              boardId
              seq
            }
          }
        `,
        variables: { boardId: 'b_3' },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(hasActiveBoardWsSubscriptions()).toBe(true);

    reconnectDesktopCollabClient();
    expect(hasActiveBoardWsSubscriptions()).toBe(false);

    boardSub3.unsubscribe();
    presenceSub.unsubscribe();
  });

  it('caches syncConfig and keychain token reads until SYNC_CONFIG_CHANGED_EVENT', async () => {
    const localLink = new ApolloLink(() => obsOf({ data: { updateBoardPresence: { updatedAt: 1 } } }));
    const { runtime } = createRuntimeMock();
    const getSyncConfigSpy = runtime.getSyncConfig as jest.Mock;
    const keychainGetSpy = runtime.keychain.get as jest.Mock;
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const presenceDoc = gql`
      mutation UpdateBoardPresence($input: UpdateBoardPresenceInput!) {
        updateBoardPresence(input: $input) {
          updatedAt
        }
      }
    `;

    for (let i = 0; i < 5; i += 1) {
      await new Promise<void>((resolve) => {
        const sub = ApolloLink.execute(
          hybrid,
          { query: presenceDoc, variables: { input: { boardId: 'b_1', selectedIds: [] } } },
          dummyExecuteContext,
        ).subscribe({ next: () => undefined, complete: () => resolve(), error: () => resolve() });
        setTimeout(() => {
          ws.subscriptions[ws.subscriptions.length - 1]?.next({
            data: { updateBoardPresence: { updatedAt: i } },
          });
          ws.subscriptions[ws.subscriptions.length - 1]?.complete();
          sub.unsubscribe();
          resolve();
        }, 0);
      });
    }

    expect(getSyncConfigSpy).toHaveBeenCalledTimes(1);
    expect(keychainGetSpy).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event(SYNC_CONFIG_CHANGED_EVENT));
    await new Promise<void>((resolve) => {
      ApolloLink.execute(
        hybrid,
        { query: presenceDoc, variables: { input: { boardId: 'b_1', selectedIds: [] } } },
        dummyExecuteContext,
      ).subscribe({ next: () => undefined, error: () => resolve(), complete: () => resolve() });
      setTimeout(() => {
        ws.subscriptions[ws.subscriptions.length - 1]?.next({
          data: { updateBoardPresence: { updatedAt: 99 } },
        });
        ws.subscriptions[ws.subscriptions.length - 1]?.complete();
        resolve();
      }, 0);
    });

    expect(getSyncConfigSpy).toHaveBeenCalledTimes(2);
    expect(keychainGetSpy).toHaveBeenCalledTimes(2);
  });

  it('waits for localLink completion before marking mirrored board outbox synced and records cloud RTT', async () => {
    resetCollabDebug();
    let releaseLocal!: () => void;
    const localLink = new ApolloLink(
      () =>
        new Observable((observer) => {
          releaseLocal = () => {
            observer.next({ data: { applyBoardOps: { seq: 1, accepted: [], rejected: [] } } });
            observer.complete();
          };
        }),
    );
    const listPending = jest.fn(async () => [
      {
        id: 'ob_delayed',
        entityType: 'boardElement',
        entityId: 'el_d',
        payload: { id: 'el_d', thoughtsBoardId: 'b_1', version: 2 },
      },
    ]);
    const markSynced = jest.fn(async () => undefined);
    const { runtime } = createRuntimeMock({ listPending, markSynced });
    const ws = createMockWsHarness();
    const hybrid = createDesktopHybridLink(async () => runtime, localLink, {
      createWsClient: ws.factory as unknown as typeof import('graphql-ws').createClient,
    });

    const applyOpsDoc = gql`
      mutation ApplyBoardOps($boardId: ID!, $ops: [BoardElementOpInput!]!) {
        applyBoardOps(boardId: $boardId, ops: $ops) {
          seq
          accepted { id version }
          rejected { id version }
        }
      }
    `;

    const sub = ApolloLink.execute(
      hybrid,
      {
        query: applyOpsDoc,
        variables: { boardId: 'b_1', ops: [{ id: 'el_d', version: 2 }] },
      },
      dummyExecuteContext,
    ).subscribe({ next: () => undefined, complete: () => undefined });

    await new Promise((resolve) => setTimeout(resolve, 10));
    ws.subscriptions[0]?.next({
      data: {
        applyBoardOps: {
          seq: 2,
          accepted: [{ id: 'el_d', version: 2 }],
          rejected: [],
        },
      },
    });
    ws.subscriptions[0]?.complete();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(markSynced).not.toHaveBeenCalled();
    expect(getCollabDebugSnapshot().cloudOpsRttLastMs).not.toBeNull();

    releaseLocal();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(markSynced).toHaveBeenCalledWith(['ob_delayed']);
    sub.unsubscribe();
  });

  it('routes BoardElements queries with sinceSeq to remote Cloud HTTP while keeping initial loads local', async () => {
    const localLink = jest.fn(() => obsOf({ data: { boardElements: [{ id: 'local-1' }] } }));
    const { runtime } = createRuntimeMock({
      executeRemoteGraphQL: jest.fn(async () => ({
        data: { boardElements: [{ id: 'cloud-2', seq: 5 }] },
      })),
    });
    const hybrid = createDesktopHybridLink(
      async () => runtime,
      new ApolloLink(localLink),
      { createWsClient: createMockWsHarness().factory as unknown as typeof import('graphql-ws').createClient },
    );

    const boardElsDoc = gql`
      query BoardElements($boardId: ID!, $sinceSeq: Int) {
        boardElements(boardId: $boardId, sinceSeq: $sinceSeq) {
          id
        }
      }
    `;

    const initialRes = await runLink(hybrid, boardElsDoc, { boardId: 'b_1' });
    expect(initialRes).toEqual({ data: { boardElements: [{ id: 'local-1' }] } });
    expect(runtime.executeRemoteGraphQL).not.toHaveBeenCalled();

    const catchUpRes = await runLink(hybrid, boardElsDoc, { boardId: 'b_1', sinceSeq: 3 });
    expect(catchUpRes).toEqual({ data: { boardElements: [{ id: 'cloud-2', seq: 5 }] } });
    expect(runtime.executeRemoteGraphQL).toHaveBeenCalledTimes(1);
  });
});
