'use client';

import { useSubscription, useQuery } from '@apollo/client/react';
import { useEffect, useRef } from 'react';
import {
  OnNotificationDocument,
  GetNotificationsDocument,
} from '@/src/gql/graphql';
import {
  useNotificationStore,
  NotificationEvent,
} from '@/store/useNotificationStore';
import { reconnectWsClient } from '@/lib/apollo-wrapper';
import { useSession } from '@/lib/auth-client';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { toast } from 'sonner';

/**
 * NotificationListener is a global, invisible component that subscribes to
 * user-targeted notifications and adds them to the ephemeral notification store.
 */
export function NotificationListener() {
  const { data: session } = useSession();
  const { isDesktop, isCollaborative, cloudUserId } = useWorkspaceMode();
  const addEvent = useNotificationStore((state) => state.addEvent);
  const setEvents = useNotificationStore((state) => state.setEvents);
  const triggerInvitationRefresh = useNotificationStore(
    (state) => state.triggerInvitationRefresh,
  );

  const effectiveUserId = isDesktop
    ? isCollaborative
      ? cloudUserId
      : null
    : session?.user?.id;
  const prevUserIdRef = useRef<string | undefined | null>(undefined);

  useEffect(() => {
    if (isDesktop && !effectiveUserId) {
      setEvents([]);
    }
  }, [isDesktop, effectiveUserId, setEvents]);

  useEffect(() => {
    if (
      prevUserIdRef.current &&
      effectiveUserId &&
      prevUserIdRef.current !== effectiveUserId
    ) {
      reconnectWsClient();
    }
    prevUserIdRef.current = effectiveUserId;
  }, [effectiveUserId]);

  // 1. Fetch historical notifications
  const { data: initialData } = useQuery(GetNotificationsDocument, {
    variables: { userId: effectiveUserId ?? '' },
    skip: !effectiveUserId,
    fetchPolicy: 'cache-and-network',
  });

  useEffect(() => {
    if (initialData?.getNotifications) {
      setEvents(initialData.getNotifications as NotificationEvent[]);
    }
  }, [initialData, setEvents]);

  // 2. Real-time subscription
  useSubscription(OnNotificationDocument, {
    variables: { userId: effectiveUserId ?? '' },
    skip: !effectiveUserId,
    onData: ({ data: subData }) => {
      const notification = subData.data?.onNotification;
      if (!notification) return;

      if (notification.type === 'INVITATION') {
        triggerInvitationRefresh();
        toast.info('New workspace invitation', {
          description: `${notification.actorName} invited you to a workspace`,
        });
        return;
      }

      addEvent({
        ...notification,
        message: notification.message ?? '',
        createdAt: new Date(notification.createdAt),
        metadata: notification.metadata as
          | Record<string, unknown>
          | undefined,
      } as NotificationEvent);

      toast.info(notification.message || 'Notification received', {
        description: `By ${notification.actorName}`,
      });
    },
  });

  return null;
}
