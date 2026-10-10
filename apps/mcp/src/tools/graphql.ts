import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const graphqlQueryTool = {
  name: 'graphql_query',
  description: 'Execute a GraphQL query or mutation against the LogyxCode API.',
  inputSchema: {
    query: z.string().describe('The GraphQL query or mutation string'),
    variables: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Optional variables for the query'),
  },
  handler: async (
    {
      query,
      variables,
    }: {
      query: string;
      variables?: Record<string, unknown>;
    },
    extra: RequestContext,
  ) => {
    const data = await gqlRequest<unknown>(query, variables || {}, extra);
    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
  },
};
