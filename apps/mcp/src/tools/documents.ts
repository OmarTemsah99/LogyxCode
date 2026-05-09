import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const createDocumentTool = {
  name: 'create_document',
  description:
    'Create a new document in a project. You can provide rawContent (Markdown) and the backend will automatically generate the corresponding JSON blocks.',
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
    extra: RequestContext,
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

    const data = await gqlRequest<{
      createDocument: {
        id: string;
        sid: string;
        name: string;
        createdAt: string;
      };
    }>(
      query,
      {
        input: {
          name: args.name,
          projectId: args.projectId,
          folderId: args.folderId,
          content: args.content,
          rawContent: args.rawContent,
        },
      },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: `Document created successfully:\n${JSON.stringify(data.createDocument, null, 2)}`,
        },
      ],
    };
  },
};

export const getDocumentTool = {
  name: 'get_document',
  description: 'Retrieve a document by its ID',
  inputSchema: {
    id: z.string().describe('The ID of the document'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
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

    const data = await gqlRequest<{
      document: {
        id: string;
        sid: string;
        name: string;
        content: unknown;
        rawContent: string;
        projectId: string;
        folderId?: string;
        createdAt: string;
        updatedAt: string;
      };
    }>(query, { id: args.id }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.document, null, 2),
        },
      ],
    };
  },
};

export const updateDocumentTool = {
  name: 'update_document',
  description:
    'Update an existing document. If you provide rawContent (Markdown) without providing content (JSON), the backend will automatically update the JSON blocks to match.',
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
    extra: RequestContext,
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

    const data = await gqlRequest<{
      updateDocument: { id: string; name: string; updatedAt: string };
    }>(
      query,
      {
        input: {
          id: args.id,
          name: args.name,
          content: args.content,
          rawContent: args.rawContent,
          folderId: args.folderId,
        },
      },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: `Document updated successfully:\n${JSON.stringify(data.updateDocument, null, 2)}`,
        },
      ],
    };
  },
};

export const delete_document_query = `
  mutation DeleteDocument($id: String!) {
    removeDocument(id: $id) {
      id
      name
      deletedAt
    }
  }
`;

export const deleteDocumentTool = {
  name: 'delete_document',
  description: 'Delete (soft delete) a document',
  inputSchema: {
    id: z.string().describe('The ID of the document to delete'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
    await gqlRequest(delete_document_query, { id: args.id }, extra);

    return {
      content: [{ type: 'text', text: `Document deleted successfully.` }],
    };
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
    extra: RequestContext,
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

    const data = await gqlRequest<{
      myDocuments: Array<{
        id: string;
        sid: string;
        name: string;
        projectId: string;
        createdAt: string;
      }>;
    }>(
      query,
      {
        workspaceId: args.workspaceId,
        projectId: args.projectId,
      },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.myDocuments, null, 2),
        },
      ],
    };
  },
};
