'use client';

import { useSubscription, useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import {
  OnNotificationDocument,
  GetNotificationsDocument,
} from '@/src/gql/graphql';
import {
  useNotificationStore,
  NotificationEvent,
} from '@/store/useNotificationStore';
import { useSession } from '@/lib/auth-client';
import { toast } from 'sonner';

/**
 * NotificationListener is a global, invisible component that subscribes to
 * user-targeted notifications and adds them to the ephemeral notification store.
 */
export function NotificationListener() {
  const { data: session } = useSession();
  const { addEvent, setEvents } = useNotificationStore();

  const userId = session?.user?.id;

  // 1. Fetch historical notifications
  const { data: initialData } = useQuery(GetNotificationsDocument, {
    variables: { userId: userId ?? '' },
    skip: !userId,
  });

  useEffect(() => {
    if (initialData?.getNotifications) {
      setEvents(initialData.getNotifications as NotificationEvent[]);
    }
  }, [initialData, setEvents]);

  // 2. Real-time subscription
  useSubscription(OnNotificationDocument, {
    variables: { userId: userId ?? '' },
    skip: !userId,
    onData: ({ data: subData }) => {
      const notification = subData.data?.onNotification;
      if (notification) {
        addEvent({
          ...notification,
          message: notification.message ?? '',
          createdAt: new Date(notification.createdAt),
          metadata: notification.metadata as
            | Record<string, unknown>
            | undefined,
        } as NotificationEvent);

        toast.info(
          `${notification.action} ${notification.ticketTitle || notification.docName || ''}`,
          {
            description: `By ${notification.actorName}`,
          },
        );
      }
    },
  });

  return null;
}
