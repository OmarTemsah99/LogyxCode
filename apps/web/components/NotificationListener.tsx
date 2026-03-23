'use client';

import { useSubscription } from '@apollo/client/react';

import { OnKanbanNotificationDocument } from '@/src/gql/graphql';
import { useNotificationStore } from '@/store/useNotificationStore';
import { useSession } from '@/lib/auth-client';
import { toast } from 'sonner';

/**
 * NotificationListener is a global, invisible component that subscribes to
 * user-targeted notifications and adds them to the ephemeral notification store.
 */
export function NotificationListener() {
  const { data: session } = useSession();
  const addEvent = useNotificationStore((s) => s.addEvent);

  const userId = session?.user?.id;

  useSubscription(OnKanbanNotificationDocument, {
    variables: { userId: userId ?? '' },
    skip: !userId,
    onData: ({ data: subData }) => {
      const notification = subData.data?.kanbanNotification;
      if (notification) {
        const isCreation = notification.type === 'TICKET_CREATED';

        addEvent({
          type: isCreation ? 'ticket_created' : 'ticket_update',
          message:
            notification.message ||
            (isCreation ? 'New ticket created' : 'Ticket updated'),
          description: `Ticket: ${notification.ticketTitle} by ${notification.actorName}`,
          ticketId: notification.ticketId,
          ticketTitle: notification.ticketTitle,
          userName: notification.actorName,
          action: notification.action || undefined,
        });

        // Also show a toast for immediate feedback
        toast.info(
          notification.message || `Kanban: ${notification.ticketTitle}`,
          {
            description: `By ${notification.actorName}`,
          },
        );
      }
    },
  });

  return null;
}
