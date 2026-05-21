import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const listTrashTool = {
  name: 'list_trash',
  description:
    'List all trashed (soft-deleted) items in a workspace — documents, folders, and projects',
  inputSchema: {
    workspaceId: z.string().describe('The ID of the workspace'),
  },
  handler: async (args: { workspaceId: string }, extra: RequestContext) => {
    const query = `
      query ListTrash($workspaceId: String!) {
        deletedDocuments(workspaceId: $workspaceId) {
          id
          name
          projectId
          deletedAt
        }
        deletedFolders(workspaceId: $workspaceId) {
          id
          name
          projectId
          deletedAt
        }
        deletedProjects(workspaceId: $workspaceId) {
          id
          name
          deletedAt
        }
      }
    `;

    const data = await gqlRequest<{
      deletedDocuments: Array<{
        id: string;
        name: string;
        projectId: string;
        deletedAt?: string;
      }>;
      deletedFolders: Array<{
        id: string;
        name: string;
        projectId: string;
        deletedAt?: string;
      }>;
      deletedProjects: Array<{
        id: string;
        name: string;
        deletedAt?: string;
      }>;
    }>(query, { workspaceId: args.workspaceId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              documents: data.deletedDocuments,
              folders: data.deletedFolders,
              projects: data.deletedProjects,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
};

export const restoreDocumentTool = {
  name: 'restore_document',
  description: 'Restore a soft-deleted document from the trash',
  inputSchema: {
    id: z.string().describe('The ID of the document to restore'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
    const query = `
      mutation RestoreDocument($id: String!) {
        restoreDocument(id: $id) {
          id
          name
        }
      }
    `;

    const data = await gqlRequest<{
      restoreDocument: { id: string; name: string };
    }>(query, { id: args.id }, extra);

    return {
      content: [
        {
          type: 'text',
          text: `Document restored successfully:\n${JSON.stringify(data.restoreDocument, null, 2)}`,
        },
      ],
    };
  },
};

export const restoreFolderTool = {
  name: 'restore_folder',
  description: 'Restore a soft-deleted folder from the trash',
  inputSchema: {
    id: z.string().describe('The ID of the folder to restore'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
    const query = `
      mutation RestoreFolder($id: String!) {
        restoreFolder(id: $id) {
          id
          name
        }
      }
    `;

    const data = await gqlRequest<{
      restoreFolder: { id: string; name: string };
    }>(query, { id: args.id }, extra);

    return {
      content: [
        {
          type: 'text',
          text: `Folder restored successfully:\n${JSON.stringify(data.restoreFolder, null, 2)}`,
        },
      ],
    };
  },
};

export const restoreProjectTool = {
  name: 'restore_project',
  description: 'Restore a soft-deleted project from the trash',
  inputSchema: {
    id: z.string().describe('The ID of the project to restore'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
    const query = `
      mutation RestoreProject($id: String!) {
        restoreProject(id: $id) {
          id
          name
        }
      }
    `;

    const data = await gqlRequest<{
      restoreProject: { id: string; name: string };
    }>(query, { id: args.id }, extra);

    return {
      content: [
        {
          type: 'text',
          text: `Project restored successfully:\n${JSON.stringify(data.restoreProject, null, 2)}`,
        },
      ],
    };
  },
};

export const emptyTrashTool = {
  name: 'empty_trash',
  description:
    'Permanently delete all trashed items in a workspace. This action cannot be undone.',
  inputSchema: {
    workspaceId: z.string().describe('The ID of the workspace'),
  },
  handler: async (args: { workspaceId: string }, extra: RequestContext) => {
    const query = `
      mutation EmptyAllTrash($workspaceId: ID) {
        emptyAllTrash(workspaceId: $workspaceId)
      }
    `;

    const data = await gqlRequest<{ emptyAllTrash: number }>(
      query,
      { workspaceId: args.workspaceId },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: `Trash emptied successfully. ${data.emptyAllTrash} items permanently deleted.`,
        },
      ],
    };
  },
};
