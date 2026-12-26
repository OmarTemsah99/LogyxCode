import { z } from 'zod';
import { looksLikeId } from '../resolver.js';
import type { LogyxMcpTool, McpToolDeps } from '../types.js';

export const DELETE_DOCUMENT_QUERY = `
  mutation DeleteDocument($id: String!) {
    removeDocument(id: $id) {
      id
      name
      deletedAt
    }
  }
`;

function normalizeMcpDocumentContentInput(
  content: unknown,
  rawContent?: string,
): { content?: unknown; rawContent?: string } {
  if (typeof content !== 'string') {
    return { content, rawContent };
  }
  const trimmed = content.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return { content: parsed, rawContent };
      }
    } catch {
      // Fall through and treat invalid bracket-prefixed text as Markdown.
    }
  }
  return {
    content: undefined,
    rawContent: rawContent && rawContent.length > 0 ? rawContent : content,
  };
}

export function createDocumentTools(deps: McpToolDeps): LogyxMcpTool[] {
  const createDocumentTool: LogyxMcpTool<{
    name: string;
    projectId: string;
    folderId?: string;
    content?: unknown;
    rawContent?: string;
  }> = {
    name: 'create_document',
    description:
      'Create a new document in a project. Pass Markdown in `rawContent` (recommended) so the backend generates BlockNote JSON blocks automatically, or pass a BlockNote JSON block array in `content`.',
    inputSchema: {
      name: z.string().describe('The name of the document'),
      projectId: z
        .string()
        .describe('The ID of the project to create the document in'),
      folderId: z.string().optional().describe('Optional folder ID'),
      content: z
        .unknown()
        .optional()
        .describe(
          'Optional BlockNote JSON block array (prefer `rawContent` for Markdown strings)',
        ),
      rawContent: z
        .string()
        .optional()
        .describe(
          'Optional Markdown content (recommended; automatically converted to BlockNote JSON blocks)',
        ),
    },
    handler: async (args, extra) => {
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

      const normalized = normalizeMcpDocumentContentInput(
        args.content,
        args.rawContent,
      );

      const data = await deps.gqlRequest<{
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
            content: normalized.content,
            rawContent: normalized.rawContent,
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

  const getDocumentTool: LogyxMcpTool<{
    id: string;
    projectId?: string;
  }> = {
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
    handler: async (args, extra) => {
      let docId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(docId)) {
        const resolved = await deps.resolvers.resolveDocument(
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

      const data = await deps.gqlRequest<{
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

  const updateDocumentTool: LogyxMcpTool<{
    id: string;
    name?: string;
    content?: unknown;
    rawContent?: string;
    folderId?: string;
    projectId?: string;
  }> = {
    name: 'update_document',
    description:
      'Update an existing document. Accepts ID or name for resolution. ' +
      'Pass Markdown in `rawContent` (recommended) without `content` so the backend regenerates BlockNote JSON blocks automatically, or pass a BlockNote JSON block array in `content`.',
    inputSchema: {
      id: z.string().describe('The ID or name of the document to update'),
      name: z.string().optional().describe('Optional new name'),
      content: z
        .unknown()
        .optional()
        .describe(
          'Optional BlockNote JSON block array (prefer `rawContent` for Markdown strings)',
        ),
      rawContent: z
        .string()
        .optional()
        .describe(
          'Optional Markdown content (recommended; automatically converted to BlockNote JSON blocks)',
        ),
      folderId: z.string().optional().describe('Optional move to folder'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by name',
        ),
    },
    handler: async (args, extra) => {
      let docId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(docId)) {
        const resolved = await deps.resolvers.resolveDocument(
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

      const normalized = normalizeMcpDocumentContentInput(
        args.content,
        args.rawContent,
      );

      const data = await deps.gqlRequest<{
        updateDocument: { id: string; name: string; updatedAt: string };
      }>(
        query,
        {
          input: {
            id: docId,
            name: args.name,
            content: normalized.content,
            rawContent: normalized.rawContent,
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

  const deleteDocumentTool: LogyxMcpTool<{
    id: string;
    projectId?: string;
  }> = {
    name: 'delete_document',
    description: 'Delete (soft delete) a document. Accepts ID or name.',
    inputSchema: {
      id: z.string().describe('The ID or name of the document to delete'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by name',
        ),
    },
    handler: async (args, extra) => {
      let docId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(docId)) {
        const resolved = await deps.resolvers.resolveDocument(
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

      await deps.gqlRequest(DELETE_DOCUMENT_QUERY, { id: docId }, extra);

      return {
        content: [{ type: 'text', text: 'Document deleted successfully.' }],
      };
    },
  };

  const listDocumentsTool: LogyxMcpTool<{
    workspaceId: string;
    projectId?: string;
  }> = {
    name: 'list_documents',
    description: 'List all documents in a workspace or project',
    inputSchema: {
      workspaceId: z.string().describe('The ID of the workspace'),
      projectId: z.string().optional().describe('Optional project ID filter'),
    },
    handler: async (args, extra) => {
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

      const data = await deps.gqlRequest<{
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

  const moveDocumentTool: LogyxMcpTool<{
    id: string;
    folderId: string | null;
  }> = {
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
    handler: async (args, extra) => {
      const query = `
        mutation MoveDocument($id: String!, $folderId: String) {
          moveDocument(id: $id, folderId: $folderId) {
            id
            name
            folderId
          }
        }
      `;

      const data = await deps.gqlRequest<{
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

  const searchDocumentsTool: LogyxMcpTool<{
    workspaceId: string;
    query: string;
    projectId?: string;
  }> = {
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
    handler: async (args, extra) => {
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

      const data = await deps.gqlRequest<{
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

  const getDocumentBacklinksTool: LogyxMcpTool<{
    documentId: string;
    projectId?: string;
  }> = {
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
        .describe(
          'Optional project ID to narrow lookup when resolving by name',
        ),
    },
    handler: async (args, extra) => {
      let docId = args.documentId;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(docId)) {
        const resolved = await deps.resolvers.resolveDocument(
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

      const data = await deps.gqlRequest<{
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

  const getDocumentOutgoingLinksTool: LogyxMcpTool<{
    documentId: string;
    projectId?: string;
  }> = {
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
        .describe(
          'Optional project ID to narrow lookup when resolving by name',
        ),
    },
    handler: async (args, extra) => {
      let docId = args.documentId;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(docId)) {
        const resolved = await deps.resolvers.resolveDocument(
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

      const data = await deps.gqlRequest<{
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

  return [
    createDocumentTool as unknown as LogyxMcpTool,
    getDocumentTool as unknown as LogyxMcpTool,
    updateDocumentTool as unknown as LogyxMcpTool,
    deleteDocumentTool as unknown as LogyxMcpTool,
    listDocumentsTool as unknown as LogyxMcpTool,
    moveDocumentTool as unknown as LogyxMcpTool,
    searchDocumentsTool as unknown as LogyxMcpTool,
    getDocumentBacklinksTool as unknown as LogyxMcpTool,
    getDocumentOutgoingLinksTool as unknown as LogyxMcpTool,
  ];
}
