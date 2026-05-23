import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext, type VerifiedToken } from '../lib/auth.js';
import { resolveFolder, looksLikeId } from '../lib/resolver.js';

type AuthenticatedContext = RequestContext & { verifiedToken?: VerifiedToken };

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

export const renameFolderTool = {
  name: 'rename_folder',
  description: 'Rename an existing folder. Accepts ID or name.',
  inputSchema: {
    id: z.string().describe('The ID or current name of the folder to rename'),
    name: z.string().describe('The new name for the folder'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: { id: string; name: string; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let folderId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(folderId)) {
      const resolved = await resolveFolder(
        folderId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No folder found matching "${folderId}".` },
          ],
        };
      }
      folderId = resolved.id;
    }

    const query = `
      mutation RenameFolder($input: RenameFolderInput!) {
        renameFolder(renameFolderInput: $input) {
          id
          name
          updatedAt
        }
      }
    `;

    const data = await gqlRequest<{
      renameFolder: { id: string; name: string; updatedAt: string };
    }>(query, { input: { id: folderId, name: args.name } }, extra);

    return {
      content: [
        {
          type: 'text',
          text: `Folder renamed successfully:\n${JSON.stringify(data.renameFolder, null, 2)}`,
        },
      ],
    };
  },
};

export const deleteFolderTool = {
  name: 'delete_folder',
  description:
    'Delete (soft delete) a folder — it can be restored from trash. Accepts ID or name.',
  inputSchema: {
    id: z.string().describe('The ID or name of the folder to delete'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: { id: string; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let folderId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(folderId)) {
      const resolved = await resolveFolder(
        folderId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No folder found matching "${folderId}".` },
          ],
        };
      }
      folderId = resolved.id;
    }

    const query = `
      mutation DeleteFolder($id: String!) {
        removeFolder(id: $id) {
          id
          name
          deletedAt
        }
      }
    `;

    await gqlRequest(query, { id: folderId }, extra);

    return {
      content: [{ type: 'text', text: 'Folder deleted successfully.' }],
    };
  },
};

export const moveFolderTool = {
  name: 'move_folder',
  description:
    'Move a folder to a different parent folder. Set parentId to null to move to the project root. Accepts ID or name.',
  inputSchema: {
    id: z.string().describe('The ID or name of the folder to move'),
    parentId: z
      .string()
      .nullable()
      .describe('The ID of the new parent folder, or null for project root'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: { id: string; parentId: string | null; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let folderId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(folderId)) {
      const resolved = await resolveFolder(
        folderId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No folder found matching "${folderId}".` },
          ],
        };
      }
      folderId = resolved.id;
    }

    const query = `
      mutation MoveFolder($id: String!, $parentId: String) {
        moveFolder(id: $id, parentId: $parentId) {
          id
          name
          parentId
        }
      }
    `;

    const data = await gqlRequest<{
      moveFolder: { id: string; name: string; parentId?: string };
    }>(query, { id: folderId, parentId: args.parentId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: `Folder moved successfully:\n${JSON.stringify(data.moveFolder, null, 2)}`,
        },
      ],
    };
  },
};
