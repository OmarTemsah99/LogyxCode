'use client';

import { ApolloLink, HttpLink, split } from '@apollo/client';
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

function makeClient() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  const graphqlUrl = `${apiUrl}/graphql`;
  const wsUrl = apiUrl.replace(/^http/, 'ws') + '/graphql';

  const httpLink = new HttpLink({
    uri: graphqlUrl,
    fetchOptions: { cache: 'no-store' },
    credentials: 'include',
  });

  const workspaceLink = createWorkspaceLink();

  const wsLink =
    typeof window !== 'undefined'
      ? new GraphQLWsLink(
          createClient({
            url: wsUrl,
            connectionParams: async () => {
              // Wait for session to be initialized to avoid race conditions on page refresh
              await authClient.getSession();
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
          }),
        )
      : null;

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
            new SSRMultipartLink({
              stripDefer: true,
            }),
            httpLink,
          ])
        : ApolloLink.from([workspaceLink, splitLink]),
  });
}

export function ApolloWrapper({ children }: React.PropsWithChildren) {
  return (
    <ApolloNextAppProvider makeClient={makeClient}>
      {children}
    </ApolloNextAppProvider>
  );
}
