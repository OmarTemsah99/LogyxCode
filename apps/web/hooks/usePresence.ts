import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useSubscription, useMutation } from '@apollo/client/react';
import {
  PresenceChangedDocument,
  UpdatePresenceDocument,
  RemovePresenceDocument,
} from '@/src/gql/graphql';
import { useSession } from '@/lib/auth-client';
import { PresenceState } from '@/src/gql/graphql';
import { useActiveDocument } from '@/components/active-document-context';

// A simple deterministic color generator based on userId string
function stringToColor(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const c = (hash & 0x00ffffff).toString(16).toUpperCase();
  return '#' + '00000'.substring(0, 6 - c.length) + c;
}

export function usePresence(documentId: string) {
  const { data: session } = useSession();
  const { activeDocumentId } = useActiveDocument();
  const [activeUsers, setActiveUsers] = useState<
    Omit<PresenceState, '__typename'>[]
  >([]);
  const [lockedBy, setLockedBy] = useState<string | null>(null);

  const [updatePresence] = useMutation(UpdatePresenceDocument);
  const [removePresence] = useMutation(RemovePresenceDocument);
  const currentColor = useMemo(
    () => (session?.user?.id ? stringToColor(session.user.id) : '#000000'),
    [session?.user?.id],
  );
  const currentName = useMemo(
    () =>
      session?.user?.name || session?.user?.email?.split('@')[0] || 'Anonymous',
    [session],
  );

  const presenceActiveRef = useRef<boolean>(false);

  // 1. Subscribe to incoming presence changes from other users
  useSubscription(PresenceChangedDocument, {
    variables: { docId: documentId },
    skip: !documentId || !session?.user?.id,
    onData: ({ data }: { data: Record<string, unknown> }) => {
      const payload = data.data as Record<string, unknown> | undefined;
      const presencePayload = payload?.presenceChanged as
        | Record<string, unknown>
        | undefined;
      const presenceData =
        (presencePayload?.activeUsers as PresenceState[]) || [];
      const currentLockedBy =
        (presencePayload?.lockedBy as string | null) || null;
      // Filter out our own presence from the display list
      const remoteUsers = presenceData.filter(
        (u: PresenceState) => u.userId !== session?.user?.id,
      );
      setActiveUsers(remoteUsers);
      setLockedBy(currentLockedBy);
    },
  });

  // 2. Broadcast our own presence
  const broadcastPresence = useCallback(() => {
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

    updatePresence({
      variables: {
        input: {
          docId: documentId,
          blockId: '', // cursor tracking removed
          color: currentColor,
          name: currentName,
        },
      },
    })
      .then((res) => {
        if (res.data?.updatePresence?.lockedBy !== undefined) {
          setLockedBy(res.data.updatePresence.lockedBy);
        }
      })
      .catch((err) => console.error('Failed to broadcast presence:', err));
  }, [
    documentId,
    session?.user?.id,
    updatePresence,
    currentColor,
    currentName,
    activeDocumentId,
  ]);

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
      broadcastPresence();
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
          broadcastPresence();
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
      broadcastPresence();
    }

    const interval = setInterval(() => {
      if (presenceActiveRef.current) {
        broadcastPresence();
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

  const lockedByName = useMemo(() => {
    if (!lockedBy) return null;
    if (lockedBy === session?.user?.id) return currentName;
    const remoteUser = activeUsers.find((u) => u.userId === lockedBy);
    return remoteUser?.name || 'Another User';
  }, [lockedBy, activeUsers, session?.user?.id, currentName]);

  return {
    remoteUsers: activeUsers,
    lockedBy,
    lockedByName,
  };
}
