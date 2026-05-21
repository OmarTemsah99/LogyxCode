import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

export const getThoughtsBoardTool = {
  name: 'get_thoughts_board',
  description:
    "Get a project's thoughts board with all bubbles, fokeras (note cards), and red string connections",
  inputSchema: {
    projectId: z.string().describe('The ID of the project'),
  },
  handler: async (args: { projectId: string }, extra: RequestContext) => {
    const query = `
      query GetThoughtsBoard($projectId: ID) {
        thoughtsBoard(projectId: $projectId) {
          id
          type
          isPublic
          strings
          updatedAt
          bubbles {
            id
            label
            color
            positionX
            positionY
            width
            height
            thoughtBubbleId
            fokeras { id name }
          }
          fokeras {
            id
            name
            color
            content
            positionX
            positionY
            width
            height
            thoughtBubbleId
          }
        }
      }
    `;

    const data = await gqlRequest<{ thoughtsBoard: unknown }>(
      query,
      { projectId: args.projectId },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.thoughtsBoard, null, 2),
        },
      ],
    };
  },
};

export const getPersonalBoardTool = {
  name: 'get_personal_board',
  description:
    "Get the current user's personal thoughts board with all bubbles, fokeras, and red string connections",
  inputSchema: {},
  handler: async (_args: Record<string, never>, extra: RequestContext) => {
    const query = `
      query GetPersonalBoard {
        personalThoughtsBoard {
          id
          type
          isPublic
          strings
          updatedAt
          bubbles {
            id
            label
            color
            positionX
            positionY
            width
            height
            thoughtBubbleId
            fokeras { id name }
          }
          fokeras {
            id
            name
            color
            content
            positionX
            positionY
            width
            height
            thoughtBubbleId
          }
        }
      }
    `;

    const data = await gqlRequest<{ personalThoughtsBoard: unknown }>(
      query,
      {},
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.personalThoughtsBoard, null, 2),
        },
      ],
    };
  },
};

export const updateBoardStringsTool = {
  name: 'update_board_strings',
  description:
    'Update the red string connections on a thoughts board. Red strings connect fokeras (note cards) to each other. Provide the complete list of strings for the board — this replaces all existing connections.',
  inputSchema: {
    boardId: z.string().describe('The ID of the thoughts board'),
    strings: z
      .array(
        z.object({
          id: z.string().describe('Unique ID for this string connection'),
          fromFokeraId: z.string().describe('ID of the source fokera'),
          toFokeraId: z.string().describe('ID of the target fokera'),
          sourceHandle: z
            .string()
            .optional()
            .describe('Optional handle position on the source fokera'),
          targetHandle: z
            .string()
            .optional()
            .describe('Optional handle position on the target fokera'),
        }),
      )
      .describe('The complete list of red string connections for the board'),
  },
  handler: async (
    args: {
      boardId: string;
      strings: Array<{
        id: string;
        fromFokeraId: string;
        toFokeraId: string;
        sourceHandle?: string;
        targetHandle?: string;
      }>;
    },
    extra: RequestContext,
  ) => {
    const query = `
      mutation UpdateBoardStrings($boardId: ID!, $strings: [RedStringInput!]!) {
        updateBoardStrings(boardId: $boardId, strings: $strings) {
          id
          strings
        }
      }
    `;

    const data = await gqlRequest<{
      updateBoardStrings: { id: string; strings: unknown };
    }>(
      query,
      {
        boardId: args.boardId,
        strings: args.strings,
      },
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: `Board strings updated successfully:\n${JSON.stringify(data.updateBoardStrings, null, 2)}`,
        },
      ],
    };
  },
};
