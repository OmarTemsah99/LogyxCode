import { z } from 'zod';
import type { LogyxMcpTool, McpToolDeps } from '../types.js';

export function createGraphqlTools(deps: McpToolDeps): LogyxMcpTool[] {
  const graphqlQueryTool: LogyxMcpTool<{
    query: string;
    variables?: Record<string, unknown>;
  }> = {
    name: 'graphql_query',
    description: 'Execute a GraphQL query or mutation against the LogyxCode API.',
    inputSchema: {
      query: z.string().describe('The GraphQL query or mutation string'),
      variables: z
        .record(z.string(), z.unknown())
        .optional()
        .describe('Optional variables for the query'),
    },
    handler: async ({ query, variables }, extra) => {
      const data = await deps.gqlRequest<unknown>(query, variables || {}, extra);
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    },
  };

  return [graphqlQueryTool as unknown as LogyxMcpTool];
}
