import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const listBookmarksTool = {
  name: 'list_bookmarks',
  description:
    "List the current user's bookmarked documents, optionally filtered by project",
  inputSchema: {
    projectId: z
      .string()
      .optional()
      .describe('Optional project ID to filter bookmarks'),
  },
  handler: async (args: { projectId?: string }, extra: RequestContext) => {
    const query = `
      query ListBookmarks($projectId: String) {
        myBookmarks(projectId: $projectId) {
          id
          documentId
          projectId
          document {
            id
            name
            projectId
            createdAt
          }
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      myBookmarks: Array<{
        id: string;
        documentId: string;
        projectId: string;
        document: {
          id: string;
          name: string;
          projectId: string;
          createdAt: string;
        };
        createdAt: string;
      }>;
    }>(query, { projectId: args.projectId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.myBookmarks, null, 2),
        },
      ],
    };
  },
};

export const toggleBookmarkTool = {
  name: 'toggle_bookmark',
  description:
    'Bookmark or unbookmark a document. If already bookmarked, removes the bookmark; otherwise adds it.',
  inputSchema: {
    documentId: z
      .string()
      .describe('The ID of the document to bookmark/unbookmark'),
  },
  handler: async (args: { documentId: string }, extra: RequestContext) => {
    const query = `
      mutation ToggleBookmark($documentId: String!) {
        toggleBookmark(documentId: $documentId)
      }
    `;

    const data = await gqlRequest<{ toggleBookmark: boolean }>(
      query,
      { documentId: args.documentId },
      extra,
    );

    const action = data.toggleBookmark ? 'added' : 'removed';

    return {
      content: [
        {
          type: 'text',
          text: `Bookmark ${action} successfully.`,
        },
      ],
    };
  },
};
