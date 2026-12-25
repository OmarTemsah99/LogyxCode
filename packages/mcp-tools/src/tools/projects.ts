import { z } from 'zod';
import { looksLikeId } from '../resolver.js';
import type { LogyxMcpTool, McpToolDeps } from '../types.js';

export function createProjectTools(deps: McpToolDeps): LogyxMcpTool[] {
  const listProjectsTool: LogyxMcpTool<{ workspaceId: string }> = {
    name: 'list_projects',
    description: 'List all projects in a specific workspace',
    inputSchema: {
      workspaceId: z.string().describe('The ID of the workspace'),
    },
    handler: async (args, extra) => {
      const query = `
        query ListProjects($workspaceId: String!) {
          myProjects(workspaceId: $workspaceId) {
            id
            name
            organizationId
            documentCount
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        myProjects: Array<{
          id: string;
          name: string;
          organizationId: string;
          documentCount: number;
          createdAt: string;
        }>;
      }>(query, { workspaceId: args.workspaceId }, extra);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data.myProjects, null, 2),
          },
        ],
      };
    },
  };

  const createProjectTool: LogyxMcpTool<{
    name: string;
    workspaceId: string;
  }> = {
    name: 'create_project',
    description: 'Create a new project in a workspace',
    inputSchema: {
      name: z.string().describe('The name of the project'),
      workspaceId: z
        .string()
        .describe('The ID of the workspace to create the project in'),
    },
    handler: async (args, extra) => {
      const query = `
        mutation CreateProject($input: CreateProjectInput!) {
          createProject(createProjectInput: $input) {
            id
            name
            organizationId
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        createProject: {
          id: string;
          name: string;
          organizationId: string;
          createdAt: string;
        };
      }>(
        query,
        {
          input: {
            name: args.name,
            workspaceId: args.workspaceId,
          },
        },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: `Project created successfully:\n${JSON.stringify(data.createProject, null, 2)}`,
          },
        ],
      };
    },
  };

  const renameProjectTool: LogyxMcpTool<{
    id: string;
    name: string;
    workspaceId?: string;
  }> = {
    name: 'rename_project',
    description: 'Rename an existing project. Accepts ID or name.',
    inputSchema: {
      id: z.string().describe('The ID or current name of the project to rename'),
      name: z.string().describe('The new name for the project'),
      workspaceId: z
        .string()
        .optional()
        .describe(
          'Optional workspace ID to narrow lookup when resolving by name',
        ),
    },
    handler: async (args, extra) => {
      let projectId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(projectId)) {
        const resolved = await deps.resolvers.resolveProject(
          projectId,
          userId,
          args.workspaceId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              {
                type: 'text',
                text: `No project found matching "${projectId}".`,
              },
            ],
          };
        }
        projectId = resolved.id;
      }

      const query = `
        mutation RenameProject($input: RenameProjectInput!) {
          renameProject(renameProjectInput: $input) {
            id
            name
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        renameProject: { id: string; name: string; updatedAt: string };
      }>(query, { input: { id: projectId, name: args.name } }, extra);

      return {
        content: [
          {
            type: 'text',
            text: `Project renamed successfully:\n${JSON.stringify(data.renameProject, null, 2)}`,
          },
        ],
      };
    },
  };

  const deleteProjectTool: LogyxMcpTool<{
    id: string;
    workspaceId?: string;
  }> = {
    name: 'delete_project',
    description:
      'Delete (soft delete) a project — it can be restored from trash. Accepts ID or name.',
    inputSchema: {
      id: z.string().describe('The ID or name of the project to delete'),
      workspaceId: z
        .string()
        .optional()
        .describe(
          'Optional workspace ID to narrow lookup when resolving by name',
        ),
    },
    handler: async (args, extra) => {
      let projectId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(projectId)) {
        const resolved = await deps.resolvers.resolveProject(
          projectId,
          userId,
          args.workspaceId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              {
                type: 'text',
                text: `No project found matching "${projectId}".`,
              },
            ],
          };
        }
        projectId = resolved.id;
      }

      const query = `
        mutation DeleteProject($id: String!) {
          removeProject(id: $id) {
            id
            name
            deletedAt
          }
        }
      `;

      await deps.gqlRequest(query, { id: projectId }, extra);

      return {
        content: [{ type: 'text', text: 'Project deleted successfully.' }],
      };
    },
  };

  return [
    listProjectsTool as unknown as LogyxMcpTool,
    createProjectTool as unknown as LogyxMcpTool,
    renameProjectTool as unknown as LogyxMcpTool,
    deleteProjectTool as unknown as LogyxMcpTool,
  ];
}
