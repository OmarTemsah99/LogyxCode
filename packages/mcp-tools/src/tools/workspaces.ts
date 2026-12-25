import type { LogyxMcpTool, McpToolDeps } from '../types.js';

export function createWorkspaceTools(deps: McpToolDeps): LogyxMcpTool[] {
  const listWorkspacesTool: LogyxMcpTool<Record<string, never>> = {
    name: 'list_workspaces',
    description: 'List all workspaces (organizations) the user belongs to',
    inputSchema: {},
    handler: async (_args, extra) => {
      const query = `
        query ListWorkspaces {
          myOrganizations {
            id
            name
            slug
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        myOrganizations: Array<{
          id: string;
          name: string;
          slug: string;
          createdAt: string;
        }>;
      }>(query, {}, extra);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data.myOrganizations, null, 2),
          },
        ],
      };
    },
  };

  return [listWorkspacesTool as unknown as LogyxMcpTool];
}
