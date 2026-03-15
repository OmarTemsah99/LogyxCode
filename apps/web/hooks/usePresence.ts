import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useSubscription, useMutation } from '@apollo/client/react';
import {
  PresenceChangedDocument,
  UpdatePresenceDocument,
  RemovePresenceDocument,
} from '@/src/gql/graphql';
import { useSession } from '@/lib/auth-client';
import { PresenceState } from '@/src/gql/graphql';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';

/**
 * usePresence is a hook that manages real-time collaboration presence and locking.
 * It broadcasts the current user's activity to others and listens for updates
 * from remote users via GraphQL Subscriptions.
 *
 * Key Features:
 * - Real-time active user list syncing.
 * - Exclusive document locking (first-come, first-served).
 * - Heartbeat mechanism to maintain locks/presence.
 * - Visibility handling to release locks when the tab is hidden.
 */
interface PresencePayload {
  activeUsers?: PresenceState[] | null;
  lockedBy?: string | null;
  lockedByName?: string | null;
}

export function usePresence(documentId: string) {
  const { data: session } = useSession();
  const activeDocumentId = useActiveDocumentStore((s) => s.activeDocumentId);
  const [activeUsers, setActiveUsers] = useState<
    Omit<PresenceState, '__typename'>[]
  >([]);
  const [lockedBy, setLockedBy] = useState<string | null>(null);

  const [updatePresence] = useMutation(UpdatePresenceDocument);
  const [removePresence] = useMutation(RemovePresenceDocument);

  const currentName = useMemo(
    () =>
      session?.user?.name || session?.user?.email?.split('@')[0] || 'Anonymous',
    [session],
  );

  const currentNameRef = useRef(currentName);
  useEffect(() => {
    currentNameRef.current = currentName;
  });

  const presenceActiveRef = useRef<boolean>(false);
  const currentBlockIdRef = useRef<string>('');
  const [lockedByName, setLockedByName] = useState<string | null>(null);

  const applyPayload = useCallback(
    (payload: PresencePayload | null | undefined) => {
      if (!payload) return;

      const presenceData = (payload.activeUsers as PresenceState[]) || [];
      const currentLockedBy = payload.lockedBy ?? null;
      const currentLockedByName = payload.lockedByName ?? null;

      // Filter out our own presence from the display list
      const remoteUsers = presenceData.filter(
        (u: PresenceState) => u.userId !== session?.user?.id,
      );

      setActiveUsers(remoteUsers);
      setLockedBy(currentLockedBy);
      setLockedByName(currentLockedByName);
    },
    [session?.user?.id],
  );

  // 1. Subscribe to incoming presence changes from other users
  useSubscription(PresenceChangedDocument, {
    variables: { docId: documentId },
    skip: !documentId || !session?.user?.id,
    onData: ({ data }) => {
      applyPayload(data.data?.presenceChanged);
    },
  });

  // 2. Broadcast our own presence
  const broadcastPresence = useCallback(
    (blockId: string = '') => {
      // ONLY broadcast if this document is the globally active one
      // and the document is actually visible to the user
      if (
        !documentId ||
        !session?.user?.id ||
        documentId !== activeDocumentId ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      presenceActiveRef.current = true;
      currentBlockIdRef.current = blockId;

      updatePresence({
        variables: {
          input: {
            docId: documentId,
            blockId: blockId,
            name: currentNameRef.current,
          },
        },
      })
        .then((res) => {
          applyPayload(res.data?.updatePresence);
        })
        .catch((err) => console.error('Failed to broadcast presence:', err));
    },
    [
      documentId,
      session?.user?.id,
      updatePresence,
      activeDocumentId,
      applyPayload,
    ],
  );

  // Specific block presence update
  const updatePresenceWithBlock = useCallback(
    (blockId: string) => {
      broadcastPresence(blockId);
    },
    [broadcastPresence],
  );

  // 3. Ensure we remove presence/lock when this document is no longer active globally (e.g. split view)
  useEffect(() => {
    if (documentId && session?.user?.id && activeDocumentId !== documentId) {
      if (presenceActiveRef.current) {
        presenceActiveRef.current = false;
        removePresence({
          variables: { docId: documentId },
        }).catch((err) =>
          console.error('Failed to remove presence on deactivation', err),
        );
      }
    } else if (
      documentId &&
      session?.user?.id &&
      activeDocumentId === documentId &&
      !presenceActiveRef.current
    ) {
      broadcastPresence(currentBlockIdRef.current);
    }
  }, [
    documentId,
    session?.user?.id,
    removePresence,
    activeDocumentId,
    broadcastPresence,
  ]);

  // 4. Handle Tab visibility changes (minimize, switch tabs, etc.) for instant unlock
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (presenceActiveRef.current && documentId) {
          presenceActiveRef.current = false;
          removePresence({
            variables: { docId: documentId },
          }).catch((err) =>
            console.error('Failed to remove presence on hide', err),
          );
        }
      } else if (document.visibilityState === 'visible') {
        if (activeDocumentId === documentId) {
          broadcastPresence(currentBlockIdRef.current);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [documentId, removePresence, activeDocumentId, broadcastPresence]);

  // 5. Set up a heartbeat to keep our lock alive (every 10s)
  useEffect(() => {
    if (activeDocumentId === documentId) {
      broadcastPresence(currentBlockIdRef.current);
    }

    const interval = setInterval(() => {
      if (presenceActiveRef.current) {
        broadcastPresence(currentBlockIdRef.current);
      }
    }, 10000); // 10s heartbeat matches backend 30s expiry

    return () => clearInterval(interval);
  }, [broadcastPresence, activeDocumentId, documentId]);

  // 6. Unmount cleanup
  useEffect(() => {
    return () => {
      if (documentId && session?.user?.id) {
        removePresence({
          variables: { docId: documentId },
        }).catch((err) =>
          console.error('Failed to remove presence on exit', err),
        );
      }
    };
  }, [documentId, session?.user?.id, removePresence]);

  return {
    remoteUsers: activeUsers,
    lockedBy,
    lockedByName,
    updatePresenceWithBlock,
  };
}
