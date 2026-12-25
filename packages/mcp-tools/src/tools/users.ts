import { z } from 'zod';
import type { LogyxMcpTool, McpToolDeps } from '../types.js';

export function createUserTools(deps: McpToolDeps): LogyxMcpTool[] {
  const getCurrentUserTool: LogyxMcpTool<Record<string, never>> = {
    name: 'get_current_user',
    description: "Get the current authenticated user's profile information",
    inputSchema: {},
    handler: async (_args, extra) => {
      const query = `
        query GetCurrentUser {
          me {
            id
            name
            email
            image
          }
        }
      `;

      const data = await deps.gqlRequest<{
        me: {
          id: string;
          name?: string;
          email: string;
          image?: string;
        };
      }>(query, {}, extra);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data.me, null, 2),
          },
        ],
      };
    },
  };

  const listWorkspaceMembersTool: LogyxMcpTool<{ workspaceId: string }> = {
    name: 'list_workspace_members',
    description: 'List all members of a workspace (organization)',
    inputSchema: {
      workspaceId: z.string().describe('The ID of the workspace'),
    },
    handler: async (args, extra) => {
      const query = `
        query ListWorkspaceMembers($workspaceId: String!) {
          workspaceMembers(workspaceId: $workspaceId) {
            id
            userId
            role
            email
            user {
              id
              name
              email
              image
            }
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        workspaceMembers: Array<{
          id: string;
          userId: string;
          role: string;
          email?: string;
          user?: {
            id: string;
            name?: string;
            email?: string;
            image?: string;
          };
          createdAt: string;
        }>;
      }>(query, { workspaceId: args.workspaceId }, extra);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data.workspaceMembers, null, 2),
          },
        ],
      };
    },
  };

  return [
    getCurrentUserTool as unknown as LogyxMcpTool,
    listWorkspaceMembersTool as unknown as LogyxMcpTool,
  ];
}
