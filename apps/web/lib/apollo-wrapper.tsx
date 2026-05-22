'use client';

import { useEffect } from 'react';
import { ApolloLink, HttpLink, split } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { createClient } from 'graphql-ws';
import {
  ApolloNextAppProvider,
  ApolloClient,
  InMemoryCache,
  SSRMultipartLink,
} from '@apollo/client-integration-nextjs';
import { authClient } from './auth-client';
import { getApiUrl } from './env';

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

/**
 * Creates and configures the Apollo Client instance.
 *
 * It handles:
 * 1. HTTP Link for Queries/Mutations.
 * 2. WebSocket Link for Subscriptions (with one-time token auth).
 * 3. Link splitting (WS for subscriptions, HTTP for others).
 * 4. SSR support via ApolloNextAppProvider.
 */
function makeClient() {
  const apiUrl = getApiUrl();
  const graphqlUrl = `${apiUrl}/graphql`;
  const wsUrl = apiUrl.replace(/^http/, 'ws') + '/graphql';

  /**
   * Standard HTTP Link for non-subscription operations.
   */
  const httpLink = new HttpLink({
    uri: graphqlUrl,
    fetchOptions: { cache: 'no-store' },
    credentials: 'include', // Ensures cookies (sessions) are sent
  });

  const workspaceLink = createWorkspaceLink();

  /**
   * WebSocket Link for real-time features.
   * On connection, it swaps the current session for a short-lived token
   * via a GraphQL mutation to authorize the WS handshake.
   */
  const wsLink =
    typeof window !== 'undefined'
      ? new GraphQLWsLink(
          createClient({
            url: wsUrl,
            connectionParams: async () => {
              // We loop a few times if session is still loading
              let session = await authClient.getSession();
              for (let i = 0; i < 5; i++) {
                if (session?.data?.session) break;
                await new Promise((resolve) => setTimeout(resolve, 500));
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
            retryAttempts: 10,
            shouldRetry: () => true,
          }),
        )
      : null;

  /**
   * Split operations based on type:
   * Subscriptions -> wsLink
   * Everything else -> httpLink
   */
  const splitLink =
    typeof window !== 'undefined' && wsLink != null
      ? split(
          ({ query }) => {
            const definition = getMainDefinition(query);
            return (
              definition.kind === 'OperationDefinition' &&
              definition.operation === 'subscription'
            );
          },
          wsLink,
          httpLink,
        )
      : httpLink;

  return new ApolloClient({
    cache: new InMemoryCache(),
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
  const client = useApolloClient();

  useEffect(() => {
    let throttleTimeout: NodeJS.Timeout | null = null;
    let lastBlurTime = Date.now();

    const handleBlur = () => {
      lastBlurTime = Date.now();
    };

    const handleFocus = () => {
      if (throttleTimeout) return;

      const timeSinceBlur = Date.now() - lastBlurTime;
      // Only refetch if the window has been out of focus for at least 10 seconds (e.g. not a quick inspect tool toggle)
      if (timeSinceBlur < 10000) {
        return;
      }

      // Throttle refetches to avoid spamming the backend
      throttleTimeout = setTimeout(() => {
        throttleTimeout = null;
      }, 3000);

      client.refetchQueries({ include: 'active' }).catch((err: unknown) => {
        console.error('[Apollo] Focus refetch failed:', err);
      });
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
      if (throttleTimeout) clearTimeout(throttleTimeout);
    };
  }, [client]);

  return null;
}

export function ApolloWrapper({ children }: React.PropsWithChildren) {
  return (
    <ApolloNextAppProvider makeClient={makeClient}>
      <FocusRefetcher />
      {children}
    </ApolloNextAppProvider>
  );
}
