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
