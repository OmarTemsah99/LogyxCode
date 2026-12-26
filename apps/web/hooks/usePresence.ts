import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useSubscription, useMutation } from '@apollo/client/react';
import {
  PresenceChangedDocument,
  UpdatePresenceDocument,
  RemovePresenceDocument,
  LockState,
} from '@/src/gql/graphql';
import { useSession } from '@/lib/auth-client';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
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
  locks?: LockState[] | null;
}

export function usePresence(documentId: string) {
  const { data: session } = useSession();
  const { isDesktop, cloudUserId, isLoading: isModeLoading } = useWorkspaceMode();
  const sessionUserId = session?.user?.id;
  const effectiveUserId =
    isDesktop && cloudUserId ? cloudUserId : sessionUserId;
  const isIdentityPending = isDesktop && isModeLoading;

  const isOwnUserId = useCallback(
    (candidateId: string | null | undefined): boolean => {
      if (!candidateId) return false;
      return Boolean(
        (effectiveUserId && candidateId === effectiveUserId) ||
          (sessionUserId && candidateId === sessionUserId),
      );
    },
    [effectiveUserId, sessionUserId],
  );

  const activeDocumentId = useActiveDocumentStore((s) => s.activeDocumentId);
  const [activeUsers, setActiveUsers] = useState<
    Omit<PresenceState, '__typename'>[]
  >([]);
  const [lockedBy, setLockedBy] = useState<string | null>(null);
  const [locks, setLocks] = useState<Omit<LockState, '__typename'>[]>([]);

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

  // Clear stale lock/presence state whenever switching documents so a lock from
  // one document never bleeds into another.
  useEffect(() => {
    setLockedBy(null);
    setLockedByName(null);
    setLocks([]);
    setActiveUsers([]);
    presenceActiveRef.current = false;
    currentBlockIdRef.current = '';
  }, [documentId]);

  const applyPayload = useCallback(
    (payload: PresencePayload | null | undefined) => {
      if (!payload) return;

      const currentLockedBy = payload.lockedBy ?? null;
      const currentLockedByName = payload.lockedByName ?? null;
      const currentLocks = (payload.locks as LockState[]) || [];
      const currentActiveUsers = (payload.activeUsers as PresenceState[]) || [];

      // Filter out our own presence from the display list
      const remoteUsers = currentActiveUsers.filter(
        (u: PresenceState) => !isOwnUserId(u.userId),
      );

      // Only update if something meaningful changed
      setLockedBy((prev) =>
        prev === currentLockedBy ? prev : currentLockedBy,
      );
      setLockedByName((prev) =>
        prev === currentLockedByName ? prev : currentLockedByName,
      );

      // Deep compare locks to avoid re-renders if the list is deep-identical
      setLocks((prev) => {
        if (prev.length !== currentLocks.length) return currentLocks;
        const isIdentical = prev.every((pl, i) => {
          const cl = currentLocks[i];
          if (!cl) return false;
          return (
            pl.blockId === cl.blockId &&
            pl.userId === cl.userId &&
            pl.name === cl.name
          );
        });
        return isIdentical ? prev : currentLocks;
      });

      // Simple length check + id check for remote users
      setActiveUsers((prev) => {
        if (prev.length !== remoteUsers.length) return remoteUsers;
        const isIdentical = prev.every((pu, i) => {
          const ru = remoteUsers[i];
          if (!ru) return false;
          return pu.userId === ru.userId;
        });
        return isIdentical ? prev : remoteUsers;
      });
    },
    [isOwnUserId],
  );

  // 1. Subscribe to incoming presence changes from other users
  useSubscription(PresenceChangedDocument, {
    variables: { docId: documentId },
    skip: !documentId || !effectiveUserId || isIdentityPending,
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
        !effectiveUserId ||
        isIdentityPending ||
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
      effectiveUserId,
      isIdentityPending,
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

  /**
   * getBlockLock returns the lock status for a specific block element.
   * Only returns non-null if the block is locked by someone ELSE.
   */
  const getBlockLock = useCallback(
    (blockId: string) => {
      const lock = locks.find((l) => l.blockId === blockId);
      if (!lock) return { lockedBy: null, lockedByName: null };
      if (isOwnUserId(lock.userId))
        return { lockedBy: null, lockedByName: null };
      return { lockedBy: lock.userId, lockedByName: lock.name };
    },
    [locks, isOwnUserId],
  );

  // 3. Ensure we remove presence/lock when this document is no longer active globally (e.g. split view)
  useEffect(() => {
    if (documentId && effectiveUserId && activeDocumentId !== documentId) {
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
      effectiveUserId &&
      activeDocumentId === documentId &&
      !presenceActiveRef.current
    ) {
      broadcastPresence(currentBlockIdRef.current);
    }
  }, [
    documentId,
    effectiveUserId,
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
      if (documentId && effectiveUserId) {
        removePresence({
          variables: { docId: documentId },
        }).catch((err) =>
          console.error('Failed to remove presence on exit', err),
        );
      }
    };
  }, [documentId, effectiveUserId, removePresence]);

  const isLockedByOther = Boolean(
    lockedBy && !isOwnUserId(lockedBy) && !isIdentityPending,
  );

  return {
    remoteUsers: activeUsers,
    lockedBy,
    lockedByName,
    isLockedByOther,
    locks,
    getBlockLock,
    updatePresenceWithBlock,
  };
}
