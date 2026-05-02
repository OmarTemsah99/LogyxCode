import fetch from 'node-fetch';
import { z } from 'zod';
import { getHeaders } from '../lib/auth.js';

export const graphqlQueryTool = {
  name: 'graphql_query',
  description: 'Execute a GraphQL query or mutation against the LogyxCode API.',
  inputSchema: {
    query: z.string().describe('The GraphQL query or mutation string'),
    variables: z
      .record(z.unknown())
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
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => {
    const API_URL = process.env.API_URL || 'http://localhost:5000/graphql';

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: getHeaders(extra),
        body: JSON.stringify({ query, variables }),
      });

      const result = await response.json();
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Failed to execute GraphQL query: ${message}`,
          },
        ],
      };
    }
  },
};
