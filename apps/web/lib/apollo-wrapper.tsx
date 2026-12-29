'use client';

import { useEffect } from 'react';
import { ApolloLink, HttpLink, split } from '@apollo/client';
import {
  ApolloClient,
  ApolloNextAppProvider,
  InMemoryCache,
  SSRMultipartLink,
} from '@apollo/client-integration-nextjs';
import { useApolloClient, useSubscription } from '@apollo/client/react';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { createClient, type Client as WsClient } from 'graphql-ws';
import {
  DESKTOP_LOCAL_DATA_CHANGED_EVENT,
  createLocalApolloLink,
  type DesktopLocalDataChangedPayload,
} from '@logyx/desktop-runtime';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { SyncChangesAvailableDocument } from '@/src/gql/graphql';
import { authClient } from './auth-client';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
} from './desktop-runtime';
import {
  recordDesktopLiveRefetch,
  recordDesktopSyncTrigger,
} from '@/components/ThoughtsBoard/v2/collabDiagnostics';
import {
  createDesktopHybridLink,
  hasActiveBoardWsSubscriptions,
  reconnectDesktopCollabClient,
} from './desktop-collab-link';
import { getApiUrl } from './env';

let activeWsClient: WsClient | null = null;

/**
 * Forces the underlying graphql-ws socket to terminate and immediately
 * reconnect with a fresh one-time session token (e.g. when the logged-in user changes).
 */
export function reconnectWsClient(): void {
  if (isTauriRuntime()) {
    reconnectDesktopCollabClient();
  }
  if (activeWsClient) {
    activeWsClient.terminate();
  }
}

/**
 * Apollo Link that auto-injects the active `workspaceId` into the variables
 * of every outbound GraphQL operation. The workspaceId is read from
 * localStorage at call time so the Apollo client doesn't need to be
 * re-created when the active workspace changes.
 *
 * Operations can still explicitly set `workspaceId` in their variables;
 * the link will NOT overwrite an existing value.
 */
function createWorkspaceLink() {
  return new ApolloLink((operation, forward) => {
    const existingVars = operation.variables ?? {};

    // Skip injection if workspaceId is already set explicitly
    if (!existingVars.workspaceId) {
      const stored =
        typeof window !== 'undefined'
          ? localStorage.getItem('logyxcode_active_workspace')
          : null;

      if (stored) {
        operation.variables = { ...existingVars, workspaceId: stored };
      }
    }

    return forward(operation);
  });
}

function createApolloCache() {
  return new InMemoryCache({
    typePolicies: {
      Document: {
        keyFields: ['id'],
      },
      ThoughtsBoard: {
        keyFields: ['id'],
      },
      KanbanTicket: {
        keyFields: ['id'],
      },
      KanbanColumn: {
        keyFields: ['id'],
      },
      Query: {
        fields: {
          myDocuments: {
            keyArgs: ['workspaceId', 'projectId'],
            merge(_existing, incoming) {
              return incoming;
            },
          },
          kanbanTickets: {
            keyArgs: ['projectId'],
            merge(_existing, incoming) {
              return incoming;
            },
          },
          kanbanColumns: {
            keyArgs: ['projectId'],
            merge(_existing, incoming) {
              return incoming;
            },
          },
          documentGraph: {
            keyArgs: ['workspaceId', 'projectId'],
            merge(_existing, incoming) {
              return incoming;
            },
          },
        },
      },
    },
  });
}

/**
 * Creates and configures the Apollo Client instance.
 *
 * It handles:
 * 1. Local in-process GraphQL link when running inside Tauri desktop.
 * 2. HTTP Link for Queries/Mutations on Web.
 * 3. WebSocket Link for Subscriptions (with one-time token auth) on Web.
 * 4. Link splitting (WS for subscriptions, HTTP for others).
 * 5. SSR support via ApolloNextAppProvider.
 */
function makeClient() {
  const workspaceLink = createWorkspaceLink();

  if (isTauriRuntime()) {
    const localLink = createLocalApolloLink(acquireSharedDesktopRuntime);
    const desktopLink = createDesktopHybridLink(
      acquireSharedDesktopRuntime,
      localLink,
    );
    return new ApolloClient({
      cache: createApolloCache(),
      link: ApolloLink.from([workspaceLink, desktopLink]),
    });
  }

  const apiUrl = getApiUrl();
  const graphqlUrl = `${apiUrl}/graphql`;
  const wsUrl = apiUrl.replace(/^http/, 'ws') + '/graphql';

  /**
   * Standard HTTP Link for non-subscription operations.
   */
  const httpLink = new HttpLink({
    uri: graphqlUrl,
    credentials: 'include', // Ensures cookies (sessions) are sent
  });

  /**
   * WebSocket Link for real-time features.
   * On connection, it swaps the current session for a short-lived token
   * via a GraphQL mutation to authorize the WS handshake.
   */
  const wsLink =
    typeof window !== 'undefined'
      ? new GraphQLWsLink(
          (activeWsClient = (() => {
            let hasConnectedOnce = false;
            const client = createClient({
              url: wsUrl,
              keepAlive: 15_000,
              retryAttempts: Infinity,
              retryWait: async () => {
                await new Promise((resolve) => setTimeout(resolve, 300));
              },
              shouldRetry: () => true,
              connectionParams: async () => {
                // We loop a few times if session is still loading
                let session = await authClient.getSession();
                for (let i = 0; i < 5; i++) {
                  if (session?.data?.session) break;
                  await new Promise((resolve) => setTimeout(resolve, 250));
                  session = await authClient.getSession();
                }

                try {
                  // Exchange logyxcode session for a one-time WebSocket token
                  const res = await fetch(graphqlUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                      query: 'mutation { generateWsToken }',
                    }),
                  });
                  const { data } = await res.json();
                  return { token: data?.generateWsToken || null };
                } catch (e) {
                  console.error('Failed to fetch WS token', e);
                  return {};
                }
              },
            });
            client.on('connected', () => {
              if (hasConnectedOnce) {
                window.dispatchEvent(new CustomEvent('logyx:ws-connected'));
              } else {
                hasConnectedOnce = true;
              }
            });
            return client;
          })()),
        )
      : null;

  /**
   * Split operations based on type:
   * - Subscriptions -> wsLink
   * - Ephemeral real-time presence mutations (UpdateBoardPresence, UpdatePresence, RemovePresence) -> wsLink
   *   so cursor/presence telemetry travels as lightweight WebSocket frames with in-memory auth
   *   rather than spamming HTTP POST requests and DB session lookups.
   * - Everything else -> httpLink
   */
  const WS_MUTATION_NAMES = new Set([
    'ApplyBoardOps',
    'UpdateBoardPresence',
    'UpdatePresence',
    'RemovePresence',
  ]);

  const splitLink =
    typeof window !== 'undefined' && wsLink != null
      ? split(
          ({ query }) => {
            const definition = getMainDefinition(query);
            if (definition.kind !== 'OperationDefinition') {
              return false;
            }
            if (definition.operation === 'subscription') {
              return true;
            }
            if (
              definition.operation === 'mutation' &&
              definition.name?.value &&
              WS_MUTATION_NAMES.has(definition.name.value)
            ) {
              return true;
            }
            return false;
          },
          wsLink,
          httpLink,
        )
      : httpLink;

  return new ApolloClient({
    cache: createApolloCache(),
    link:
      typeof window === 'undefined'
        ? ApolloLink.from([
            // Link for flushing multipart chunks to the browser during SSR
            new SSRMultipartLink({
              stripDefer: true,
            }),
            httpLink,
          ])
        : ApolloLink.from([workspaceLink, splitLink]),
  });
}

/**
 * Component that refetches all active queries when the window gains focus.
 * Useful for updating the UI when mutations occur out-of-band (e.g. via MCP tools).
 */
export function FocusRefetcher() {
  // Automatic window focus refetching removed per user request
  return null;
}

function isApolloAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { readonly name?: unknown; readonly message?: unknown };
  if (err.name === 'AbortError') {
    return true;
  }
  return (
    typeof err.message === 'string' &&
    err.message.toLowerCase().includes('abort')
  );
}

const ENTITY_TYPE_TO_QUERIES: Readonly<Record<string, readonly string[]>> = {
  project: ['GetMyProjects', 'GetProject', 'GetDeletedProjects'],
  folder: ['GetMyFolders', 'GetFolder', 'GetMyDocuments', 'GetDeletedFolders'],
  document: [
    'GetMyDocuments',
    'GetDocument',
    'DocumentGraph',
    'DocumentBacklinks',
    'DocumentOutgoingLinks',
    'MyBookmarks',
    'GetDeletedDocuments',
  ],
  documentLink: ['DocumentGraph', 'DocumentBacklinks', 'DocumentOutgoingLinks'],
  bookmark: ['MyBookmarks', 'GetMyDocuments'],
  upload: [
    'ProjectAttachments',
    'DocumentAttachments',
    'GetMyDocuments',
    'GetKanbanTickets',
    'GetKanbanTicket',
    'GetDeletedUploads',
  ],
  kanbanColumn: ['GetKanbanColumns', 'GetKanbanTickets'],
  kanbanTicket: ['GetKanbanTickets', 'GetKanbanTicket'],
  ticketComment: ['GetKanbanTicket'],
  ticketAttachment: ['GetKanbanTicket', 'GetKanbanTickets', 'ProjectAttachments'],
  ticketDocumentLink: ['GetKanbanTicket', 'DocumentBacklinks'],
  ticketFokeraLink: ['GetKanbanTicket', 'GetMyFokeras'],
  ticketWatcher: ['GetKanbanTicket'],
  thoughtsBoard: ['ThoughtsBoard', 'PersonalThoughtsBoard', 'BoardElements'],
  thoughtBubble: ['ThoughtsBoard', 'PersonalThoughtsBoard', 'BoardElements'],
  fokera: ['ThoughtsBoard', 'PersonalThoughtsBoard', 'BoardElements', 'GetMyFokeras'],
  boardElement: ['ThoughtsBoard', 'BoardElements'],
};

export interface DesktopLocalChangeEvent {
  readonly source?: DesktopLocalDataChangedPayload['source'];
  readonly entityTypes?: readonly string[];
}

export interface DesktopLiveRefetchResolution {
  readonly refetchAll: boolean;
  readonly queryNames: readonly string[];
  readonly skippedBoardWs: boolean;
}

export function resolveDesktopLiveRefetchQueries(
  events: readonly DesktopLocalChangeEvent[],
  boardWsActive: boolean,
): DesktopLiveRefetchResolution {
  let skippedBoardWs = false;
  const queryNames = new Set<string>();
  for (const event of events) {
    if (!event.entityTypes || event.entityTypes.length === 0) {
      return { refetchAll: true, queryNames: [], skippedBoardWs: false };
    }
    for (const entityType of event.entityTypes) {
      if (event.source === 'sync' && entityType === 'boardElement' && boardWsActive) {
        skippedBoardWs = true;
        continue;
      }
      const mapped = ENTITY_TYPE_TO_QUERIES[entityType];
      if (!mapped) {
        return { refetchAll: true, queryNames: [], skippedBoardWs };
      }
      for (const q of mapped) {
        queryNames.add(q);
      }
    }
  }
  return {
    refetchAll: false,
    queryNames: Array.from(queryNames),
    skippedBoardWs,
  };
}

/**
 * Listens for out-of-band Desktop SQLite mutations (MCP server, Obsidian vault
 * inbound edits, and background cloud sync pulls) and refetches only matching
 * active Apollo queries with a short debounce. Also subscribes to cloud
 * `syncChangesAvailable` events so remote edits pull in ~150ms instead of 30s.
 */
function DesktopLiveRefreshBridge() {
  const apolloClient = useApolloClient();
  const { isDesktop, isRemoteLinked, cloudWorkspaceId } = useWorkspaceMode();

  useSubscription(SyncChangesAvailableDocument, {
    variables: { workspaceId: cloudWorkspaceId ?? '' },
    skip: !isDesktop || !isRemoteLinked || !cloudWorkspaceId,
    onData: ({ data }) => {
      const event = data.data?.syncChangesAvailable;
      if (!event) return;
      acquireSharedDesktopRuntime()
        .then((runtime) => {
          if (event.deviceId !== runtime.deviceId) {
            if (
              event.entityType === 'boardElement' &&
              hasActiveBoardWsSubscriptions()
            ) {
              recordDesktopSyncTrigger('board-ws-throttled');
              runtime.syncController.schedulePullSoon(3000);
            } else {
              recordDesktopSyncTrigger('immediate');
              runtime.syncController.schedulePullSoon(50);
            }
          }
        })
        .catch(() => undefined);
    },
  });

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe: (() => void) | null = null;
    let pendingEvents: DesktopLocalChangeEvent[] = [];

    const scheduleRefetch = (payload?: unknown) => {
      const parsed = payload as Partial<DesktopLocalDataChangedPayload> | undefined;
      pendingEvents.push({
        source: parsed?.source,
        entityTypes: parsed?.entityTypes,
      });
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        const eventsSnapshot = pendingEvents;
        pendingEvents = [];

        const resolution = resolveDesktopLiveRefetchQueries(
          eventsSnapshot,
          hasActiveBoardWsSubscriptions(),
        );
        if (resolution.skippedBoardWs) {
          recordDesktopLiveRefetch('skipped-board-ws', ['boardElement']);
        }
        if (resolution.refetchAll) {
          recordDesktopLiveRefetch('executed');
          void apolloClient
            .refetchQueries({ include: 'active' })
            .catch((error: unknown) => {
              if (!isApolloAbortError(error)) {
                console.warn('Desktop live refetch failed:', error);
              }
            });
          return;
        }
        if (resolution.queryNames.length === 0) {
          return;
        }
        recordDesktopLiveRefetch(
          'executed',
          eventsSnapshot.flatMap((e) => e.entityTypes ?? []),
        );
        void apolloClient
          .refetchQueries({ include: Array.from(resolution.queryNames) })
          .catch((error: unknown) => {
            if (!isApolloAbortError(error)) {
              console.warn('Desktop live refetch failed:', error);
            }
          });
      }, 50);
    };

    acquireSharedDesktopRuntime()
      .then((runtime) => {
        if (cancelled) return;
        unsubscribe = runtime.events.subscribe(
          DESKTOP_LOCAL_DATA_CHANGED_EVENT,
          scheduleRefetch,
        );
      })
      .catch(() => {
        // Desktop runtime initialization errors are surfaced by the app shell.
      });

    return () => {
      cancelled = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      unsubscribe?.();
    };
  }, [apolloClient]);

  return null;
}

export function ApolloWrapper({ children }: React.PropsWithChildren) {
  return (
    <ApolloNextAppProvider makeClient={makeClient}>
      <FocusRefetcher />
      <DesktopLiveRefreshBridge />
      {children}
    </ApolloNextAppProvider>
  );
}
