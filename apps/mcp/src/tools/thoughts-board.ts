import { randomUUID } from 'crypto';
import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext } from '../lib/auth.js';

interface McpBoardElementRow {
  readonly id: string;
  readonly type: string;
  readonly parentId?: string | null;
  readonly index: string;
  readonly version: number;
  readonly versionNonce: number;
  readonly seq: number;
  readonly isDeleted: boolean;
  readonly data: Record<string, unknown>;
}

interface McpBoardSummary {
  readonly id: string;
  readonly type: string;
  readonly isPublic: boolean;
  readonly seq: number;
  readonly engineVersion: number;
  readonly strings: unknown;
  readonly updatedAt: string;
  readonly bubbles: unknown[];
  readonly fokeras: unknown[];
}

const BOARD_FIELDS_SELECTION = `
  id
  type
  isPublic
  seq
  engineVersion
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
    elementId
    name
    color
    content
    positionX
    positionY
    width
    height
    thoughtBubbleId
  }
`;

const BOARD_ELEMENTS_QUERY = `
  query GetBoardElements($boardId: ID!) {
    boardElements(boardId: $boardId) {
      id
      type
      parentId
      index
      version
      versionNonce
      seq
      isDeleted
      data
      updatedAt
    }
  }
`;

async function attachBoardElements(
  board: McpBoardSummary | null | undefined,
  extra: RequestContext,
): Promise<Record<string, unknown> | null> {
  if (!board) return null;
  const elementsData = await gqlRequest<{ boardElements: unknown[] }>(
    BOARD_ELEMENTS_QUERY,
    { boardId: board.id },
    extra,
  );
  return {
    ...board,
    elements: elementsData.boardElements ?? [],
  };
}

export const getThoughtsBoardTool = {
  name: 'get_thoughts_board',
  description:
    "Get a project's thoughts board with all canvas elements, bubbles, fokeras (note cards), and connections",
  inputSchema: {
    projectId: z.string().describe('The ID of the project'),
  },
  handler: async (args: { projectId: string }, extra: RequestContext) => {
    const query = `
      query GetThoughtsBoard($projectId: ID) {
        thoughtsBoard(projectId: $projectId) {
          ${BOARD_FIELDS_SELECTION}
        }
      }
    `;

    const data = await gqlRequest<{ thoughtsBoard: McpBoardSummary | null }>(
      query,
      { projectId: args.projectId },
      extra,
    );
    const enriched = await attachBoardElements(data.thoughtsBoard, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(enriched, null, 2),
        },
      ],
    };
  },
};

export const getPersonalBoardTool = {
  name: 'get_personal_board',
  description:
    "Get the current user's personal thoughts board with all canvas elements, bubbles, fokeras, and connections",
  inputSchema: {},
  handler: async (_args: Record<string, never>, extra: RequestContext) => {
    const query = `
      query GetPersonalBoard {
        personalThoughtsBoard {
          ${BOARD_FIELDS_SELECTION}
        }
      }
    `;

    const data = await gqlRequest<{
      personalThoughtsBoard: McpBoardSummary | null;
    }>(query, {}, extra);
    const enriched = await attachBoardElements(
      data.personalThoughtsBoard,
      extra,
    );

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(enriched, null, 2),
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

const APPLY_BOARD_OPS_MUTATION = `
  mutation ApplyBoardOps($boardId: ID!, $ops: [BoardElementOpInput!]!) {
    applyBoardOps(boardId: $boardId, ops: $ops) {
      seq
      accepted {
        id
        type
        parentId
        index
        version
        versionNonce
        seq
        isDeleted
        data
        updatedAt
      }
      rejected {
        id
        version
      }
    }
  }
`;

const boardElementOpSchema = z.object({
  id: z
    .string()
    .optional()
    .describe('Unique element ID (auto-generated UUID if omitted for new elements)'),
  type: z
    .enum([
      'card',
      'container',
      'rect',
      'ellipse',
      'diamond',
      'text',
      'arrow',
      'line',
      'draw',
    ])
    .describe('Canvas element type (card = Fokera note, container = Thought Bubble, arrow = connector)'),
  parentId: z
    .string()
    .nullable()
    .optional()
    .describe('Optional parent container (Thought Bubble) ID for nesting'),
  index: z
    .string()
    .optional()
    .describe('Optional fractional z-order index (e.g. "a0001")'),
  version: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Optional LWW version number (auto-incremented from current server state if omitted)'),
  isDeleted: z
    .boolean()
    .optional()
    .describe('Set true to tombstone-delete the element'),
  data: z
    .record(z.string(), z.unknown())
    .describe(
      'Element geometry, style, and content payload (e.g. { x, y, width, height, title, text, label, points, startBinding, endBinding, collapsed, expandedSize, style })',
    ),
});

export const upsertBoardElementsTool = {
  name: 'upsert_board_elements',
  description:
    'Create, update, nest inside a Thought Bubble container, connect with arrows, or delete elements on a v2 Thoughts Board using LWW batch operations.',
  inputSchema: {
    boardId: z.string().min(1).describe('ID of the target Thoughts Board'),
    elements: z
      .array(boardElementOpSchema)
      .min(1)
      .max(500)
      .describe('Array of canvas element operations to apply to the board'),
  },
  handler: async (
    args: {
      boardId: string;
      elements: Array<z.infer<typeof boardElementOpSchema>>;
    },
    extra: RequestContext,
  ) => {
    try {
      const existingData = await gqlRequest<{
        boardElements: McpBoardElementRow[];
      }>(BOARD_ELEMENTS_QUERY, { boardId: args.boardId }, extra);
      const existingMap = new Map<string, McpBoardElementRow>(
        (existingData.boardElements ?? []).map((row) => [row.id, row]),
      );

      const ops = args.elements.map((item, idx) => {
        const id = item.id || randomUUID();
        const prev = existingMap.get(id);
        const nextVersion = item.version ?? (prev ? prev.version + 1 : 1);
        const mergedData = prev
          ? { ...prev.data, ...item.data }
          : {
              x: 100 + idx * 40,
              y: 100 + idx * 40,
              width: item.type === 'container' ? 560 : 300,
              height: item.type === 'container' ? 420 : 190,
              ...item.data,
            };
        return {
          id,
          type: item.type,
          parentId:
            item.parentId !== undefined ? item.parentId : (prev?.parentId ?? null),
          index:
            item.index ||
            prev?.index ||
            `a${String(existingMap.size + idx + 1).padStart(4, '0')}`,
          version: nextVersion,
          versionNonce: Math.floor(Math.random() * 1_000_000_000) + 1,
          isDeleted: item.isDeleted ?? false,
          data: mergedData,
        };
      });

      const result = await gqlRequest<{
        applyBoardOps: {
          seq: number;
          accepted: unknown[];
          rejected: unknown[];
        };
      }>(APPLY_BOARD_OPS_MUTATION, { boardId: args.boardId, ops }, extra);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result.applyBoardOps, null, 2),
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Failed to upsert board elements: ${message}`,
          },
        ],
      };
    }
  },
};

export const toggleBubbleCollapseTool = {
  name: 'toggle_bubble_collapse',
  description:
    'Collapse or expand a Thought Bubble (container element) on a Thoughts Board, shared in real time across all collaborators.',
  inputSchema: {
    boardId: z.string().min(1).describe('ID of the Thoughts Board'),
    elementId: z
      .string()
      .min(1)
      .describe('ID of the container (Thought Bubble) element'),
    collapsed: z
      .boolean()
      .describe('True to collapse the bubble, false to expand it'),
  },
  handler: async (
    args: { boardId: string; elementId: string; collapsed: boolean },
    extra: RequestContext,
  ) => {
    try {
      const existingData = await gqlRequest<{
        boardElements: McpBoardElementRow[];
      }>(BOARD_ELEMENTS_QUERY, { boardId: args.boardId }, extra);
      const target = (existingData.boardElements ?? []).find(
        (el) => el.id === args.elementId && el.type === 'container',
      );
      if (!target) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Container element "${args.elementId}" not found on board "${args.boardId}"`,
            },
          ],
        };
      }

      const currentWidth = Number(target.data.width ?? 560);
      const currentHeight = Number(target.data.height ?? 420);
      const prevExpanded = target.data.expandedSize as
        | { width: number; height: number }
        | null
        | undefined;
      const expandedSize = args.collapsed
        ? prevExpanded ?? { width: currentWidth, height: currentHeight }
        : null;
      const nextWidth = args.collapsed
        ? 360
        : (prevExpanded?.width ?? currentWidth);
      const nextHeight = args.collapsed
        ? 116
        : (prevExpanded?.height ?? currentHeight);

      const op = {
        id: target.id,
        type: 'container',
        parentId: target.parentId ?? null,
        index: target.index,
        version: target.version + 1,
        versionNonce: Math.floor(Math.random() * 1_000_000_000) + 1,
        isDeleted: false,
        data: {
          ...target.data,
          collapsed: args.collapsed,
          width: nextWidth,
          height: nextHeight,
          expandedSize,
        },
      };

      const result = await gqlRequest<{ applyBoardOps: unknown }>(
        APPLY_BOARD_OPS_MUTATION,
        { boardId: args.boardId, ops: [op] },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result.applyBoardOps, null, 2),
          },
        ],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Failed to toggle bubble collapse: ${message}`,
          },
        ],
      };
    }
  },
};
