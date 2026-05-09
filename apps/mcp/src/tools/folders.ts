import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const listFoldersTool = {
  name: 'list_folders',
  description: 'List all folders in a specific project',
  inputSchema: {
    projectId: z.string().describe('The ID of the project'),
  },
  handler: async (args: { projectId: string }, extra: RequestContext) => {
    const query = `
      query ListFolders($projectId: String!) {
        myFolders(projectId: $projectId) {
          id
          name
          parentId
          projectId
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      myFolders: Array<{
        id: string;
        name: string;
        parentId?: string;
        projectId: string;
        createdAt: string;
      }>;
    }>(query, { projectId: args.projectId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.myFolders, null, 2),
        },
      ],
    };
  },
};

export const createFolderTool = {
  name: 'create_folder',
  description: 'Create a new folder in a project',
  inputSchema: {
    name: z.string().describe('The name of the folder'),
    projectId: z
      .string()
      .describe('The ID of the project to create the folder in'),
    parentId: z.string().optional().describe('Optional parent folder ID'),
  },
  handler: async (
    args: { name: string; projectId: string; parentId?: string },
    extra: RequestContext,
  ) => {
    const query = `
      mutation CreateFolder($input: CreateFolderInput!) {
        createFolder(createFolderInput: $input) {
          id
          name
          parentId
          projectId
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      createFolder: {
        id: string;
        name: string;
        parentId?: string;
        projectId: string;
        createdAt: string;
      };
    }>(
      query,
      {
        input: {
          name: args.name,
          projectId: args.projectId,
          parentId: args.parentId,
        },
      },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: `Folder created successfully:\n${JSON.stringify(data.createFolder, null, 2)}`,
        },
      ],
    };
  },
};
