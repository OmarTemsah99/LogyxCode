import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext, type VerifiedToken } from '../lib/auth.js';
import { resolveDocument, looksLikeId } from '../lib/resolver.js';

type AuthenticatedContext = RequestContext & { verifiedToken?: VerifiedToken };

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
  description:
    'Retrieve a document by its ID or by name. If you provide a human-readable name instead of an ID, ' +
    'the server will resolve it automatically. You can also provide a projectId to narrow the lookup.',
  inputSchema: {
    id: z.string().describe('The ID or name of the document'),
    projectId: z
      .string()
      .optional()
      .describe(
        'Optional project ID or name to narrow document lookup when resolving by name',
      ),
  },
  handler: async (
    args: { id: string; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let docId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(docId)) {
      const resolved = await resolveDocument(
        docId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No document found matching "${docId}".` },
          ],
        };
      }
      docId = resolved.id;
    }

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
    }>(query, { id: docId }, extra);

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
    'Update an existing document. Accepts ID or name for resolution. ' +
    'If you provide rawContent (Markdown) without providing content (JSON), the backend will automatically update the JSON blocks to match.',
  inputSchema: {
    id: z.string().describe('The ID or name of the document to update'),
    name: z.string().optional().describe('Optional new name'),
    content: z.unknown().optional().describe('Optional new content'),
    rawContent: z.string().optional().describe('Optional new raw content'),
    folderId: z.string().optional().describe('Optional move to folder'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: {
      id: string;
      name?: string;
      content?: unknown;
      rawContent?: string;
      folderId?: string;
      projectId?: string;
    },
    extra: AuthenticatedContext,
  ) => {
    let docId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(docId)) {
      const resolved = await resolveDocument(
        docId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No document found matching "${docId}".` },
          ],
        };
      }
      docId = resolved.id;
    }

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
          id: docId,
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
  description: 'Delete (soft delete) a document. Accepts ID or name.',
  inputSchema: {
    id: z.string().describe('The ID or name of the document to delete'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: { id: string; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let docId = args.id;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(docId)) {
      const resolved = await resolveDocument(
        docId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No document found matching "${docId}".` },
          ],
        };
      }
      docId = resolved.id;
    }

    await gqlRequest(delete_document_query, { id: docId }, extra);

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

export const moveDocumentTool = {
  name: 'move_document',
  description:
    'Move a document to a different folder. Set folderId to null to move to the project root.',
  inputSchema: {
    id: z.string().describe('The ID of the document to move'),
    folderId: z
      .string()
      .nullable()
      .describe('The target folder ID, or null for the project root'),
  },
  handler: async (
    args: { id: string; folderId: string | null },
    extra: RequestContext,
  ) => {
    const query = `
      mutation MoveDocument($id: String!, $folderId: String) {
        moveDocument(id: $id, folderId: $folderId) {
          id
          name
          folderId
        }
      }
    `;

    const data = await gqlRequest<{
      moveDocument: { id: string; name: string; folderId?: string };
    }>(query, { id: args.id, folderId: args.folderId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: `Document moved successfully:\n${JSON.stringify(data.moveDocument, null, 2)}`,
        },
      ],
    };
  },
};

export const searchDocumentsTool = {
  name: 'search_documents',
  description:
    'Search for documents by name within a workspace. Returns documents whose names contain the search query (case-insensitive).',
  inputSchema: {
    workspaceId: z.string().describe('The ID of the workspace to search in'),
    query: z
      .string()
      .describe('The search query to match against document names'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow the search'),
  },
  handler: async (
    args: { workspaceId: string; query: string; projectId?: string },
    extra: RequestContext,
  ) => {
    const gqlQuery = `
      query SearchDocuments($workspaceId: String!, $projectId: String) {
        myDocuments(workspaceId: $workspaceId, projectId: $projectId) {
          id
          sid
          name
          projectId
          folderId
          createdAt
          updatedAt
        }
      }
    `;

    const data = await gqlRequest<{
      myDocuments: Array<{
        id: string;
        sid: string;
        name: string;
        projectId: string;
        folderId?: string;
        createdAt: string;
        updatedAt: string;
      }>;
    }>(
      gqlQuery,
      { workspaceId: args.workspaceId, projectId: args.projectId },
      extra,
    );

    const searchLower = args.query.toLowerCase();
    const filtered = data.myDocuments.filter((doc) =>
      doc.name.toLowerCase().includes(searchLower),
    );

    return {
      content: [
        {
          type: 'text',
          text:
            filtered.length > 0
              ? JSON.stringify(filtered, null, 2)
              : `No documents found matching "${args.query}".`,
        },
      ],
    };
  },
};

export const getDocumentBacklinksTool = {
  name: 'get_document_backlinks',
  description:
    'Get all documents that link TO a specific document (backlinks / incoming references). Accepts ID or name.',
  inputSchema: {
    documentId: z
      .string()
      .describe('The ID or name of the document to find backlinks for'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: { documentId: string; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let docId = args.documentId;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(docId)) {
      const resolved = await resolveDocument(
        docId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No document found matching "${docId}".` },
          ],
        };
      }
      docId = resolved.id;
    }

    const query = `
      query GetBacklinks($documentId: String!) {
        documentBacklinks(documentId: $documentId) {
          id
          sid
          name
          projectId
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      documentBacklinks: Array<{
        id: string;
        sid: string;
        name: string;
        projectId: string;
        createdAt: string;
      }>;
    }>(query, { documentId: docId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.documentBacklinks, null, 2),
        },
      ],
    };
  },
};

export const getDocumentOutgoingLinksTool = {
  name: 'get_document_outgoing_links',
  description:
    'Get all documents that a specific document links TO (outgoing references). Accepts ID or name.',
  inputSchema: {
    documentId: z
      .string()
      .describe('The ID or name of the document to find outgoing links for'),
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to narrow lookup when resolving by name'),
  },
  handler: async (
    args: { documentId: string; projectId?: string },
    extra: AuthenticatedContext,
  ) => {
    let docId = args.documentId;
    const userId = extra.verifiedToken?.userId;

    if (userId && !looksLikeId(docId)) {
      const resolved = await resolveDocument(
        docId,
        userId,
        args.projectId,
        extra,
      );
      if (!resolved) {
        return {
          content: [
            { type: 'text', text: `No document found matching "${docId}".` },
          ],
        };
      }
      docId = resolved.id;
    }

    const query = `
      query GetOutgoingLinks($documentId: String!) {
        documentOutgoingLinks(documentId: $documentId) {
          id
          sid
          name
          projectId
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      documentOutgoingLinks: Array<{
        id: string;
        sid: string;
        name: string;
        projectId: string;
        createdAt: string;
      }>;
    }>(query, { documentId: docId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.documentOutgoingLinks, null, 2),
        },
      ],
    };
  },
};
