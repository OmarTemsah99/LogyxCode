import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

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
  description: 'Rename an existing project',
  inputSchema: {
    id: z.string().describe('The ID of the project to rename'),
    name: z.string().describe('The new name for the project'),
  },
  handler: async (
    args: { id: string; name: string },
    extra: RequestContext,
  ) => {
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
    }>(query, { input: { id: args.id, name: args.name } }, extra);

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
  description: 'Delete (soft delete) a project — it can be restored from trash',
  inputSchema: {
    id: z.string().describe('The ID of the project to delete'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
    const query = `
      mutation DeleteProject($id: String!) {
        removeProject(id: $id) {
          id
          name
          deletedAt
        }
      }
    `;

    await gqlRequest(query, { id: args.id }, extra);

    return {
      content: [{ type: 'text', text: 'Project deleted successfully.' }],
    };
  },
};
