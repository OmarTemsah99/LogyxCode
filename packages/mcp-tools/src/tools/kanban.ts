import { z } from 'zod';
import { looksLikeId } from '../resolver.js';
import type {
  LogyxMcpTool,
  McpRequestContext,
  McpToolDeps,
} from '../types.js';

async function resolveStatusToColumnId(
  deps: McpToolDeps,
  status: string,
  ticketId: string,
  projectIdHint?: string,
  extra?: McpRequestContext,
): Promise<string> {
  if (status.startsWith('col_')) {
    return status;
  }

  let projectId = projectIdHint;
  if (!projectId) {
    const ticketQuery = `
      query GetTicketProject($id: String!) {
        kanbanTicket(id: $id) {
          projectId
        }
      }
    `;
    const tData = await deps.gqlRequest<{
      kanbanTicket: { projectId: string } | null;
    }>(ticketQuery, { id: ticketId }, extra);
    projectId = tData.kanbanTicket?.projectId;
  }

  if (!projectId) {
    return status;
  }

  const columnsQuery = `
    query GetColumns($projectId: String!) {
      kanbanColumns(projectId: $projectId) {
        id
        name
        position
      }
    }
  `;
  const cData = await deps.gqlRequest<{
    kanbanColumns: Array<{ id: string; name: string; position: number }>;
  }>(columnsQuery, { projectId }, extra);

  const columns = cData.kanbanColumns || [];
  const statusUpper = status.toUpperCase();

  let matchedColumn: { id: string } | undefined;
  if (statusUpper === 'TODO') {
    matchedColumn =
      columns.find((c) => c.id.startsWith('col_todo_')) ||
      columns.find(
        (c) =>
          c.name.toLowerCase().includes('todo') ||
          c.name.toLowerCase().includes('to do'),
      ) ||
      columns[0];
  } else if (statusUpper === 'IN_PROGRESS') {
    matchedColumn =
      columns.find((c) => c.id.startsWith('col_inp_')) ||
      columns.find((c) => c.name.toLowerCase().includes('progress')) ||
      columns[1];
  } else if (statusUpper === 'IN_REVIEW') {
    matchedColumn =
      columns.find((c) => c.id.startsWith('col_rev_')) ||
      columns.find((c) => c.name.toLowerCase().includes('review')) ||
      columns[2];
  } else if (statusUpper === 'COMPLETED') {
    matchedColumn =
      columns.find((c) => c.id.startsWith('col_cmp_')) ||
      columns.find(
        (c) =>
          c.name.toLowerCase().includes('completed') ||
          c.name.toLowerCase().includes('done'),
      ) ||
      columns[3];
  }

  return matchedColumn ? matchedColumn.id : status;
}

export function createKanbanTools(deps: McpToolDeps): LogyxMcpTool[] {
  const listTicketsTool: LogyxMcpTool<{ projectId: string }> = {
    name: 'list_tickets',
    description: 'List all Kanban tickets in a project',
    inputSchema: {
      projectId: z.string().describe('The ID of the project'),
    },
    handler: async (args, extra) => {
      const query = `
        query ListTickets($projectId: String!) {
          kanbanTickets(projectId: $projectId) {
            id
            title
            status
            priority
            position
            dueDate
            assigneeIds
            commentCount
            attachmentCount
            createdAt
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        kanbanTickets: Array<{
          id: string;
          title: string;
          status: string;
          priority: string;
          position: number;
          dueDate?: string;
          assigneeIds?: string[];
          commentCount: number;
          attachmentCount: number;
          createdAt: string;
          updatedAt: string;
        }>;
      }>(query, { projectId: args.projectId }, extra);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data.kanbanTickets, null, 2),
          },
        ],
      };
    },
  };

  const getTicketTool: LogyxMcpTool<{
    id: string;
    projectId?: string;
  }> = {
    name: 'get_ticket',
    description:
      'Get a single Kanban ticket by ID or title with full details including comments, assignees, and linked documents.',
    inputSchema: {
      id: z.string().describe('The ID or title of the ticket'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by title',
        ),
    },
    handler: async (args, extra) => {
      let ticketId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(ticketId)) {
        const resolved = await deps.resolvers.resolveTicket(
          ticketId,
          userId,
          args.projectId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              { type: 'text', text: `No ticket found matching "${ticketId}".` },
            ],
          };
        }
        ticketId = resolved.id;
      }

      const query = `
        query GetTicket($id: String!) {
          kanbanTicket(id: $id) {
            id
            title
            description
            status
            priority
            position
            dueDate
            assigneeIds
            assignees { id name email }
            comments { id content authorId createdAt }
            documentLinks { id documentId document { id name } }
            fokeraLinks { id fokeraId fokera { id name } }
            commentCount
            attachmentCount
            createdAt
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{ kanbanTicket: unknown }>(
        query,
        { id: ticketId },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data.kanbanTicket, null, 2),
          },
        ],
      };
    },
  };

  const createTicketTool: LogyxMcpTool<{
    title: string;
    projectId: string;
    description?: string;
    priority?: string;
    assigneeIds?: string[];
    dueDate?: string;
  }> = {
    name: 'create_ticket',
    description: 'Create a new Kanban ticket in a project',
    inputSchema: {
      title: z.string().describe('The title of the ticket'),
      projectId: z.string().describe('The ID of the project'),
      description: z.string().optional().describe('Optional ticket description'),
      priority: z
        .enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
        .optional()
        .describe('Ticket priority (LOW, MEDIUM, HIGH, URGENT)'),
      assigneeIds: z
        .array(z.string())
        .optional()
        .describe('Optional list of user IDs to assign'),
      dueDate: z
        .string()
        .optional()
        .describe('Optional due date in ISO 8601 format'),
    },
    handler: async (args, extra) => {
      const query = `
        mutation CreateTicket($input: CreateTicketInput!) {
          createKanbanTicket(input: $input) {
            id
            title
            status
            priority
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        createKanbanTicket: {
          id: string;
          title: string;
          status: string;
          priority: string;
          createdAt: string;
        };
      }>(
        query,
        {
          input: {
            title: args.title,
            projectId: args.projectId,
            description: args.description,
            priority: args.priority,
            assigneeIds: args.assigneeIds,
            dueDate: args.dueDate,
          },
        },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: `Ticket created successfully:\n${JSON.stringify(data.createKanbanTicket, null, 2)}`,
          },
        ],
      };
    },
  };

  const updateTicketTool: LogyxMcpTool<{
    id: string;
    title?: string;
    description?: string;
    status?: string;
    priority?: string;
    assigneeIds?: string[];
    dueDate?: string;
    projectId?: string;
  }> = {
    name: 'update_ticket',
    description:
      'Update an existing Kanban ticket (title, description, status, priority, assignees, dueDate). Accepts ID or title.',
    inputSchema: {
      id: z.string().describe('The ID or title of the ticket to update'),
      title: z.string().optional().describe('New title'),
      description: z.string().optional().describe('New description'),
      status: z
        .enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED'])
        .optional()
        .describe('New status'),
      priority: z
        .enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
        .optional()
        .describe('New priority'),
      assigneeIds: z
        .array(z.string())
        .optional()
        .describe('Updated assignee user IDs'),
      dueDate: z.string().optional().describe('Updated due date (ISO 8601)'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by title',
        ),
    },
    handler: async (args, extra) => {
      let ticketId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(ticketId)) {
        const resolved = await deps.resolvers.resolveTicket(
          ticketId,
          userId,
          args.projectId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              { type: 'text', text: `No ticket found matching "${ticketId}".` },
            ],
          };
        }
        ticketId = resolved.id;
      }

      let targetStatus = args.status;
      if (targetStatus) {
        targetStatus = await resolveStatusToColumnId(
          deps,
          targetStatus,
          ticketId,
          args.projectId,
          extra,
        );
      }

      const query = `
        mutation UpdateTicket($input: UpdateTicketInput!) {
          updateKanbanTicket(input: $input) {
            id
            title
            status
            priority
            updatedAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        updateKanbanTicket: {
          id: string;
          title: string;
          status: string;
          priority: string;
          updatedAt: string;
        };
      }>(
        query,
        {
          input: {
            id: ticketId,
            title: args.title,
            description: args.description,
            status: targetStatus,
            priority: args.priority,
            assigneeIds: args.assigneeIds,
            dueDate: args.dueDate,
          },
        },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: `Ticket updated successfully:\n${JSON.stringify(data.updateKanbanTicket, null, 2)}`,
          },
        ],
      };
    },
  };

  const moveTicketTool: LogyxMcpTool<{
    id: string;
    status: string;
    position: number;
    projectId?: string;
  }> = {
    name: 'move_ticket',
    description:
      'Move a Kanban ticket to a different status column and/or position. Accepts ID or title.',
    inputSchema: {
      id: z.string().describe('The ID or title of the ticket to move'),
      status: z
        .enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED'])
        .describe('The target status column'),
      position: z.number().describe('The target position within the column'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by title',
        ),
    },
    handler: async (args, extra) => {
      let ticketId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(ticketId)) {
        const resolved = await deps.resolvers.resolveTicket(
          ticketId,
          userId,
          args.projectId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              { type: 'text', text: `No ticket found matching "${ticketId}".` },
            ],
          };
        }
        ticketId = resolved.id;
      }

      const targetStatus = await resolveStatusToColumnId(
        deps,
        args.status,
        ticketId,
        args.projectId,
        extra,
      );

      const query = `
        mutation MoveTicket($input: MoveTicketInput!) {
          moveKanbanTicket(input: $input) {
            id
            title
            status
            position
          }
        }
      `;

      const data = await deps.gqlRequest<{
        moveKanbanTicket: {
          id: string;
          title: string;
          status: string;
          position: number;
        };
      }>(
        query,
        {
          input: {
            id: ticketId,
            status: targetStatus,
            position: args.position,
          },
        },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: `Ticket moved successfully:\n${JSON.stringify(data.moveKanbanTicket, null, 2)}`,
          },
        ],
      };
    },
  };

  const deleteTicketTool: LogyxMcpTool<{
    id: string;
    projectId?: string;
  }> = {
    name: 'delete_ticket',
    description: 'Delete a Kanban ticket. Accepts ID or title.',
    inputSchema: {
      id: z.string().describe('The ID or title of the ticket to delete'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by title',
        ),
    },
    handler: async (args, extra) => {
      let ticketId = args.id;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(ticketId)) {
        const resolved = await deps.resolvers.resolveTicket(
          ticketId,
          userId,
          args.projectId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              { type: 'text', text: `No ticket found matching "${ticketId}".` },
            ],
          };
        }
        ticketId = resolved.id;
      }

      const query = `
        mutation DeleteTicket($id: ID!) {
          deleteKanbanTicket(id: $id)
        }
      `;

      await deps.gqlRequest(query, { id: ticketId }, extra);

      return {
        content: [{ type: 'text', text: 'Ticket deleted successfully.' }],
      };
    },
  };

  const addTicketCommentTool: LogyxMcpTool<{
    ticketId: string;
    content: string;
    projectId?: string;
  }> = {
    name: 'add_ticket_comment',
    description:
      'Add a comment to a Kanban ticket. Accepts ticket ID or title.',
    inputSchema: {
      ticketId: z.string().describe('The ID or title of the ticket'),
      content: z.string().describe('The comment text'),
      projectId: z
        .string()
        .optional()
        .describe(
          'Optional project ID to narrow lookup when resolving by title',
        ),
    },
    handler: async (args, extra) => {
      let ticketIdResolved = args.ticketId;
      const userId = extra.verifiedToken?.userId;

      if (userId && !looksLikeId(ticketIdResolved)) {
        const resolved = await deps.resolvers.resolveTicket(
          ticketIdResolved,
          userId,
          args.projectId,
          extra,
        );
        if (!resolved) {
          return {
            content: [
              {
                type: 'text',
                text: `No ticket found matching "${ticketIdResolved}".`,
              },
            ],
          };
        }
        ticketIdResolved = resolved.id;
      }

      const query = `
        mutation AddTicketComment($input: CreateCommentInput!) {
          addTicketComment(input: $input) {
            id
            content
            authorId
            createdAt
          }
        }
      `;

      const data = await deps.gqlRequest<{
        addTicketComment: {
          id: string;
          content: string;
          authorId: string;
          createdAt: string;
        };
      }>(
        query,
        {
          input: {
            ticketId: ticketIdResolved,
            content: args.content,
          },
        },
        extra,
      );

      return {
        content: [
          {
            type: 'text',
            text: `Comment added successfully:\n${JSON.stringify(data.addTicketComment, null, 2)}`,
          },
        ],
      };
    },
  };

  const deleteTicketCommentTool: LogyxMcpTool<{ id: string }> = {
    name: 'delete_ticket_comment',
    description: 'Delete a comment from a Kanban ticket',
    inputSchema: {
      id: z.string().describe('The ID of the comment to delete'),
    },
    handler: async (args, extra) => {
      const query = `
        mutation DeleteTicketComment($id: ID!) {
          deleteTicketComment(id: $id)
        }
      `;

      await deps.gqlRequest(query, { id: args.id }, extra);

      return {
        content: [{ type: 'text', text: 'Comment deleted successfully.' }],
      };
    },
  };

  return [
    listTicketsTool as unknown as LogyxMcpTool,
    getTicketTool as unknown as LogyxMcpTool,
    createTicketTool as unknown as LogyxMcpTool,
    updateTicketTool as unknown as LogyxMcpTool,
    moveTicketTool as unknown as LogyxMcpTool,
    deleteTicketTool as unknown as LogyxMcpTool,
    addTicketCommentTool as unknown as LogyxMcpTool,
    deleteTicketCommentTool as unknown as LogyxMcpTool,
  ];
}
