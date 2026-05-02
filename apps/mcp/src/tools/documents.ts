import { z } from 'zod';
import { getHeaders } from '../lib/auth.js';
import fetch from 'node-fetch';

/**
 * Generic GraphQL response shape.
 * Using any for data payload as it's dynamic based on the query.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface GraphQLResponse<T = any> {
  data?: T;
  errors?: Array<{ message: string }>;
}

const API_URL = process.env.API_URL || 'http://localhost:5000/graphql';

export const createDocumentTool = {
  name: 'create_document',
  description: 'Create a new document in a project',
  inputSchema: {
    name: z.string().describe('The name of the document'),
    projectId: z
      .string()
      .describe('The ID of the project to create the document in'),
    folderId: z.string().optional().describe('Optional folder ID'),
    content: z
      .unknown()
      .optional()
      .describe('Optional document content in JSON format'),
    rawContent: z
      .string()
      .optional()
      .describe('Optional plain text representation'),
  },
  handler: async (
    args: {
      name: string;
      projectId: string;
      folderId?: string;
      content?: unknown;
      rawContent?: string;
    },
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => {
    const query = `
      mutation CreateDocument($input: CreateDocumentInput!) {
        createDocument(createDocumentInput: $input) {
          id
          sid
          name
          createdAt
        }
      }
    `;

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: getHeaders(extra),

        body: JSON.stringify({
          query,
          variables: {
            input: {
              name: args.name,
              projectId: args.projectId,
              folderId: args.folderId,
              content: args.content,
              rawContent: args.rawContent,
            },
          },
        }),
      });

      const result = (await response.json()) as GraphQLResponse;
      if (result.errors) {
        return {
          content: [
            {
              type: 'text',
              text: `GraphQL Errors: ${JSON.stringify(result.errors, null, 2)}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: `Document created successfully:\n${JSON.stringify(result.data?.createDocument, null, 2)}`,
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          { type: 'text', text: `Error connecting to API: ${message}` },
        ],
        isError: true,
      };
    }
  },
};

export const getDocumentTool = {
  name: 'get_document',
  description: 'Retrieve a document by its ID',
  inputSchema: {
    id: z.string().describe('The ID of the document'),
  },
  handler: async (
    args: { id: string },
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => {
    const query = `
      query GetDocument($id: String!) {
        document(id: $id) {
          id
          sid
          name
          content
          rawContent
          projectId
          folderId
          createdAt
          updatedAt
        }
      }
    `;

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: getHeaders(extra),

        body: JSON.stringify({
          query,
          variables: { id: args.id },
        }),
      });

      const result = (await response.json()) as GraphQLResponse;
      if (result.errors) {
        return {
          content: [
            {
              type: 'text',
              text: `GraphQL Errors: ${JSON.stringify(result.errors, null, 2)}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result.data?.document, null, 2),
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          { type: 'text', text: `Error connecting to API: ${message}` },
        ],
        isError: true,
      };
    }
  },
};

export const updateDocumentTool = {
  name: 'update_document',
  description: 'Update an existing document',
  inputSchema: {
    id: z.string().describe('The ID of the document to update'),
    name: z.string().optional().describe('Optional new name'),
    content: z.unknown().optional().describe('Optional new content'),
    rawContent: z.string().optional().describe('Optional new raw content'),
    folderId: z.string().optional().describe('Optional move to folder'),
  },
  handler: async (
    args: {
      id: string;
      name?: string;
      content?: unknown;
      rawContent?: string;
      folderId?: string;
    },
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => {
    const query = `
      mutation UpdateDocument($input: UpdateDocumentInput!) {
        updateDocument(updateDocumentInput: $input) {
          id
          name
          updatedAt
        }
      }
    `;

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: getHeaders(extra),

        body: JSON.stringify({
          query,
          variables: {
            input: {
              id: args.id,
              name: args.name,
              content: args.content,
              rawContent: args.rawContent,
              folderId: args.folderId,
            },
          },
        }),
      });

      const result = (await response.json()) as GraphQLResponse;
      if (result.errors) {
        return {
          content: [
            {
              type: 'text',
              text: `GraphQL Errors: ${JSON.stringify(result.errors, null, 2)}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: `Document updated successfully:\n${JSON.stringify(result.data?.updateDocument, null, 2)}`,
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          { type: 'text', text: `Error connecting to API: ${message}` },
        ],
        isError: true,
      };
    }
  },
};

export const deleteDocumentTool = {
  name: 'delete_document',
  description: 'Delete (soft delete) a document',
  inputSchema: {
    id: z.string().describe('The ID of the document to delete'),
    hardDelete: z
      .boolean()
      .optional()
      .default(false)
      .describe('Whether to permanently delete the document'),
  },
  handler: async (
    args: { id: string; hardDelete?: boolean },
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => {
    const mutationName = args.hardDelete
      ? 'hardDeleteDocument'
      : 'removeDocument';
    const query = `
      mutation DeleteDocument($id: ${args.hardDelete ? 'ID!' : 'String!'}) {
        ${mutationName}(id: $id) ${args.hardDelete ? '' : '{ id name deletedAt }'}
      }
    `;

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: getHeaders(extra),

        body: JSON.stringify({
          query,
          variables: { id: args.id },
        }),
      });

      const result = (await response.json()) as GraphQLResponse;
      if (result.errors) {
        return {
          content: [
            {
              type: 'text',
              text: `GraphQL Errors: ${JSON.stringify(result.errors, null, 2)}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [{ type: 'text', text: `Document deleted successfully.` }],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          { type: 'text', text: `Error connecting to API: ${message}` },
        ],
        isError: true,
      };
    }
  },
};

export const listDocumentsTool = {
  name: 'list_documents',
  description: 'List all documents in a workspace or project',
  inputSchema: {
    workspaceId: z.string().describe('The ID of the workspace'),
    projectId: z.string().optional().describe('Optional project ID filter'),
  },
  handler: async (
    args: { workspaceId: string; projectId?: string },
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => {
    const query = `
      query ListDocuments($workspaceId: String!, $projectId: String) {
        myDocuments(workspaceId: $workspaceId, projectId: $projectId) {
          id
          sid
          name
          projectId
          createdAt
        }
      }
    `;

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: getHeaders(extra),

        body: JSON.stringify({
          query,
          variables: {
            workspaceId: args.workspaceId,
            projectId: args.projectId,
          },
        }),
      });

      const result = (await response.json()) as GraphQLResponse;
      if (result.errors) {
        return {
          content: [
            {
              type: 'text',
              text: `GraphQL Errors: ${JSON.stringify(result.errors, null, 2)}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result.data?.myDocuments, null, 2),
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          { type: 'text', text: `Error connecting to API: ${message}` },
        ],
        isError: true,
      };
    }
  },
};
