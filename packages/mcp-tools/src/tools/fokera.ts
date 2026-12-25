import { z } from 'zod';
import type { LogyxMcpTool, McpToolDeps } from '../types.js';

export function createFokeraTools(deps: McpToolDeps): LogyxMcpTool[] {
  const createFokeraTool: LogyxMcpTool<{
    thoughtsBoardId: string;
    name?: string;
    positionX: number;
    positionY: number;
  }> = {
    name: 'create_fokera',
    description:
      'Create a new fokera (note card) on a thoughts board at the specified position',
    inputSchema: {
      thoughtsBoardId: z.string().describe('The ID of the thoughts board'),
      name: z.string().optional().describe('Optional name for the fokera'),
      positionX: z.number().describe('X position on the board'),
      positionY: z.number().describe('Y position on the board'),
    },
    handler: async (args, extra) => {
      const query = `
        mutation CreateFokera(
          $thoughtsBoardId: ID!
          $name: String
          $positionX: Float!
          $positionY: Float!
        ) {
          createFokera(
            thoughtsBoardId: $thoughtsBoardId
            name: $name
            positionX: $positionX
            positionY: $positionY
          ) {
            id
            name
            positionX
            positionY
            width
            height
            thoughtsBoardId
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        createFokera: {
          id: string;
          name?: string;
          positionX: number;
          positionY: number;
          width: number;
          height: number;
          thoughtsBoardId: string;
          createdAt: string;
        };
      }>(
        query,
        {
          thoughtsBoardId: args.thoughtsBoardId,
          name: args.name,
          positionX: args.positionX,
          positionY: args.positionY,
        },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: `Fokera created successfully:\n${JSON.stringify(data.createFokera, null, 2)}`,
          },
        ],
      };
    },
  };

  const updateFokeraContentTool: LogyxMcpTool<{
    id: string;
    content: unknown;
  }> = {
    name: 'update_fokera_content',
    description: 'Update the content of a fokera (note card)',
    inputSchema: {
      id: z.string().describe('The ID of the fokera'),
      content: z.unknown().describe('The new content in JSON format'),
    },
    handler: async (args, extra) => {
      const query = `
        mutation UpdateFokeraContent($id: ID!, $content: JSON!) {
          updateFokeraContent(id: $id, content: $content) {
            id
            name
            content
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        updateFokeraContent: {
          id: string;
          name?: string;
          content: unknown;
          updatedAt: string;
        };
      }>(query, { id: args.id, content: args.content }, extra);

      return {
        content: [
          {
            type: 'text',
            text: `Fokera content updated successfully:\n${JSON.stringify(data.updateFokeraContent, null, 2)}`,
          },
        ],
      };
    },
  };

  const renameFokeraTool: LogyxMcpTool<{
    id: string;
    name: string;
  }> = {
    name: 'rename_fokera',
    description: 'Rename a fokera (note card)',
    inputSchema: {
      id: z.string().describe('The ID of the fokera'),
      name: z.string().describe('The new name for the fokera'),
    },
    handler: async (args, extra) => {
      const query = `
        mutation UpdateFokeraName($id: ID!, $name: String!) {
          updateFokeraName(id: $id, name: $name) {
            id
            name
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        updateFokeraName: {
          id: string;
          name: string;
          updatedAt: string;
        };
      }>(query, { id: args.id, name: args.name }, extra);

      return {
        content: [
          {
            type: 'text',
            text: `Fokera renamed successfully:\n${JSON.stringify(data.updateFokeraName, null, 2)}`,
          },
        ],
      };
    },
  };

  const deleteFokeraTool: LogyxMcpTool<{
    id: string;
    boardId: string;
    strings: Array<{
      id: string;
      fromFokeraId: string;
      toFokeraId: string;
      sourceHandle?: string;
      targetHandle?: string;
    }>;
  }> = {
    name: 'delete_fokera',
    description:
      'Delete a fokera (note card) from a thoughts board. Also requires the current board strings so connections can be cleaned up.',
    inputSchema: {
      id: z.string().describe('The ID of the fokera to delete'),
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
              .describe('Optional source handle'),
            targetHandle: z
              .string()
              .optional()
              .describe('Optional target handle'),
          }),
        )
        .describe(
          'The remaining red string connections after removing strings involving this fokera',
        ),
    },
    handler: async (args, extra) => {
      const query = `
        mutation DeleteFokera($id: ID!, $boardId: ID!, $strings: [RedStringInput!]!) {
          deleteFokera(id: $id, boardId: $boardId, strings: $strings)
        }
      `;

      await deps.gqlRequest(
        query,
        {
          id: args.id,
          boardId: args.boardId,
          strings: args.strings,
        },
        extra,
      );

      return {
        content: [{ type: 'text', text: 'Fokera deleted successfully.' }],
      };
    },
  };

  return [
    createFokeraTool as unknown as LogyxMcpTool,
    updateFokeraContentTool as unknown as LogyxMcpTool,
    renameFokeraTool as unknown as LogyxMcpTool,
    deleteFokeraTool as unknown as LogyxMcpTool,
  ];
}
