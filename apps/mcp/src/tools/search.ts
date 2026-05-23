import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext, type VerifiedToken } from '../lib/auth.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SearchResult {
  id: string;
  type: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
  title: string;
  excerpt: string;
  projectId?: string;
  status?: string;
  priority?: string;
  updatedAt?: string;
}

type AuthenticatedContext = RequestContext & { verifiedToken?: VerifiedToken };

// ---------------------------------------------------------------------------
// Tool definition
// ---------------------------------------------------------------------------

export const searchWorkspaceTool = {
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
  handler: async (
    args: {
      query: string;
      workspaceId?: string;
      type?: 'project' | 'folder' | 'document' | 'ticket' | 'fokera';
      limit?: number;
    },
    extra: AuthenticatedContext,
  ) => {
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

    const data = await gqlRequest<{ searchWorkspace: SearchResult[] }>(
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
