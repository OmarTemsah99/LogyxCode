import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useSubscription, useMutation } from '@apollo/client/react';
import {
  PresenceChangedDocument,
  UpdatePresenceDocument,
  RemovePresenceDocument,
} from '@/src/gql/graphql';
import { useSession } from '@/lib/auth-client';
import { BlockNoteEditor } from '@blocknote/core';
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

export function usePresence(
  documentId: string,
  editor: BlockNoteEditor | null,
) {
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

  const focusedBlockIdRef = useRef<string | null>(null);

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
  const broadcastPresence = useCallback(
    (blockId: string | null) => {
      // ONLY broadcast if this document is the globally active one
      if (
        !documentId ||
        !session?.user?.id ||
        documentId !== activeDocumentId
      ) {
        return;
      }

      updatePresence({
        variables: {
          input: {
            docId: documentId,
            blockId: blockId || '',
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
    },
    [
      documentId,
      session?.user?.id,
      updatePresence,
      currentColor,
      currentName,
      activeDocumentId,
    ],
  );

  // 2.5 Ensure we remove presence/lock when this document is no longer active
  useEffect(() => {
    if (documentId && session?.user?.id && activeDocumentId !== documentId) {
      // If we are still marked as having a focused block, but the document is no longer active globally,
      // we should clear our block ref and remove presence (unlocking)
      if (focusedBlockIdRef.current) {
        focusedBlockIdRef.current = null;
        removePresence({
          variables: { docId: documentId },
        }).catch((err) =>
          console.error('Failed to remote presence on deactivation', err),
        );
      }
    } else if (
      documentId &&
      session?.user?.id &&
      activeDocumentId === documentId &&
      editor &&
      !focusedBlockIdRef.current
    ) {
      // If we switched BACK to this document, re-evaluate selection
      const selection = editor.getTextCursorPosition();
      if (selection?.block.id) {
        focusedBlockIdRef.current = selection.block.id;
        broadcastPresence(selection.block.id);
      }
    }
  }, [
    documentId,
    session?.user?.id,
    removePresence,
    activeDocumentId,
    editor,
    broadcastPresence,
  ]);

  // 3. Listen to cursor/selection changes in the editor
  useEffect(() => {
    if (!editor) return;

    const unsubscribe = editor.onSelectionChange(() => {
      const selection = editor.getTextCursorPosition();
      const currentBlockId = selection?.block.id || null;

      // Only broadcast if the block actually changed
      if (currentBlockId !== focusedBlockIdRef.current) {
        focusedBlockIdRef.current = currentBlockId;

        // Broadcast immediately on change
        broadcastPresence(currentBlockId);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [editor, broadcastPresence]);

  // 4. Set up a heartbeat to keep our lock alive (every 10s) if we are still focused on something
  useEffect(() => {
    const interval = setInterval(() => {
      if (focusedBlockIdRef.current) {
        broadcastPresence(focusedBlockIdRef.current);
      }
    }, 10000); // 10s heartbeat matches backend 30s expiry

    return () => clearInterval(interval);
  }, [broadcastPresence]);

  // 2.6 (Existing unmount cleanup)
  useEffect(() => {
    return () => {
      if (documentId && session?.user?.id) {
        removePresence({
          variables: { docId: documentId },
        }).catch((err) =>
          console.error('Failed to remote presence on exit', err),
        );
      }
    };
  }, [documentId, session?.user?.id, removePresence]);

  return {
    remoteUsers: activeUsers,
    lockedBy,
  };
}
