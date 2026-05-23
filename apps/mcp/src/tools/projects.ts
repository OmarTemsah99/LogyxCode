import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext, type VerifiedToken } from '../lib/auth.js';
import { resolveProject, looksLikeId } from '../lib/resolver.js';

type AuthenticatedContext = RequestContext & { verifiedToken?: VerifiedToken };

export const listProjectsTool = {
  name: 'list_projects',
  description: 'List all projects in a specific workspace',
  inputSchema: {
    workspaceId: z.string().describe('The ID of the workspace'),
  },
  handler: async (args: { workspaceId: string }, extra: RequestContext) => {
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

    const data = await gqlRequest<{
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

export const createProjectTool = {
  name: 'create_project',
  description: 'Create a new project in a workspace',
  inputSchema: {
    name: z.string().describe('The name of the project'),
    workspaceId: z
      .string()
      .describe('The ID of the workspace to create the project in'),
  },
  handler: async (
    args: { name: string; workspaceId: string },
    extra: RequestContext,
  ) => {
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

    const data = await gqlRequest<{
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

export const renameProjectTool = {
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
  handler: async (
    args: { id: string; name: string; workspaceId?: string },
    extra: AuthenticatedContext,
  ) => {
    let projectId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(projectId)) {
      const resolved = await resolveProject(
        projectId,
        userId,
        args.workspaceId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No project found matching "${projectId}".` },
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

    const data = await gqlRequest<{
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

export const deleteProjectTool = {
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
  handler: async (
    args: { id: string; workspaceId?: string },
    extra: AuthenticatedContext,
  ) => {
    let projectId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(projectId)) {
      const resolved = await resolveProject(
        projectId,
        userId,
        args.workspaceId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No project found matching "${projectId}".` },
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

    await gqlRequest(query, { id: projectId }, extra);

    return {
      content: [{ type: 'text', text: 'Project deleted successfully.' }],
    };
  },
};
