import { z } from 'zod';
import { gqlRequest } from '../lib/graphql-client.js';
import { type RequestContext, type VerifiedToken } from '../lib/auth.js';

export const listNotificationsTool = {
  name: 'list_notifications',
  description: 'List notifications for the current user',
  inputSchema: {},
  handler: async (
    _args: Record<string, never>,
    extra: RequestContext & { verifiedToken?: VerifiedToken },
  ) => {
    const userId = extra.verifiedToken?.userId;
    if (!userId) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: Could not determine user ID from auth token.',
          },
        ],
      };
    }

    const query = `
      query GetNotifications($userId: ID!) {
        getNotifications(userId: $userId) {
          id
          type
          message
          actorName
          docName
          ticketTitle
          projectId
          read
          priority
          createdAt
        }
      }
    `;

    const data = await gqlRequest<{
      getNotifications: Array<{
        id: string;
        type: string;
        message?: string;
        actorName: string;
        docName?: string;
        ticketTitle?: string;
        projectId?: string;
        read: boolean;
        priority?: string;
        createdAt: string;
      }>;
    }>(query, { userId }, extra);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data.getNotifications, null, 2),
        },
      ],
    };
  },
};

export const markNotificationReadTool = {
  name: 'mark_notification_read',
  description: 'Mark a single notification as read',
  inputSchema: {
    id: z.string().describe('The ID of the notification to mark as read'),
  },
  handler: async (args: { id: string }, extra: RequestContext) => {
    const query = `
      mutation MarkNotificationAsRead($id: ID!) {
        markNotificationAsRead(id: $id) {
          id
          read
        }
      }
    `;

    await gqlRequest(query, { id: args.id }, extra);

    return {
      content: [{ type: 'text', text: 'Notification marked as read.' }],
    };
  },
};

export const markAllNotificationsReadTool = {
  name: 'mark_all_notifications_read',
  description: 'Mark all notifications as read for the current user',
  inputSchema: {},
  handler: async (
    _args: Record<string, never>,
    extra: RequestContext & { verifiedToken?: VerifiedToken },
  ) => {
    const userId = extra.verifiedToken?.userId;
    if (!userId) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: Could not determine user ID from auth token.',
          },
        ],
      };
    }

    const query = `
      mutation MarkAllNotificationsAsRead($userId: ID!) {
        markAllNotificationsAsRead(userId: $userId)
      }
    `;

    await gqlRequest(query, { userId }, extra);

    return {
      content: [{ type: 'text', text: 'All notifications marked as read.' }],
    };
  },
};
