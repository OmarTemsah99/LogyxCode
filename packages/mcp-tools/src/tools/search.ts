import { z } from 'zod';
import type { LogyxMcpTool, McpToolDeps } from '../types.js';

interface SearchResult {
  readonly id: string;
  readonly type: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
  readonly title: string;
  readonly excerpt: string;
  readonly projectId?: string;
  readonly status?: string;
  readonly priority?: string;
  readonly updatedAt?: string;
}

export function createSearchTools(deps: McpToolDeps): LogyxMcpTool[] {
  const searchWorkspaceTool: LogyxMcpTool<{
    query: string;
    workspaceId?: string;
    type?: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
    limit?: number;
  }> = {
    name: 'search_workspace',
    description:
      'Search across ALL resource types in a workspace (projects, folders, documents, tickets, fokeras). ' +
      'Returns matching results with UUID, type, title, and excerpt. ' +
      'Use this instead of navigating the tree with list_workspaces → list_projects → list_documents. ' +
      'Just describe what you want and get direct results in 1 call.',
    inputSchema: {
      query: z
        .string()
        .min(1)
        .describe(
          'Natural language search query (e.g. "auth refactor ticket", "system architecture doc")',
        ),
      workspaceId: z
        .string()
        .optional()
        .describe(
          'Optional workspace ID to narrow search scope. If omitted, searches all user workspaces.',
        ),
      type: z
        .enum(['project', 'folder', 'document', 'ticket', 'fokera'])
        .optional()
        .describe('Optional filter to a specific resource type'),
      limit: z
        .number()
        .min(1)
        .max(50)
        .optional()
        .describe('Max results to return (default: 20)'),
    },
    handler: async (args, extra) => {
      const userId = extra.verifiedToken?.userId;
      if (!userId) {
        return {
          content: [{ type: 'text', text: 'Authentication required.' }],
        };
      }

      const query = `
        query SearchWorkspace($query: String!, $workspaceId: String, $type: String, $limit: Int) {
          searchWorkspace(query: $query, workspaceId: $workspaceId, type: $type, limit: $limit) {
            id
            type
            title
            excerpt
            projectId
            status
            priority
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{ searchWorkspace: SearchResult[] }>(
        query,
        {
          query: args.query,
          workspaceId: args.workspaceId,
          type: args.type,
          limit: args.limit,
        },
        extra,
      );

      const text =
        data.searchWorkspace.length > 0
          ? JSON.stringify(data.searchWorkspace, null, 2)
          : `No results found for "${args.query}".`;

      return {
        content: [{ type: 'text', text }],
      };
    },
  };

  return [searchWorkspaceTool as unknown as LogyxMcpTool];
}
