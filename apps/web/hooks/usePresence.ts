import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useSubscription, useMutation } from '@apollo/client/react';
import {
  PresenceChangedDocument,
  UpdatePresenceDocument,
} from '@/src/gql/graphql';
import { useSession } from '@/lib/auth-client';
import { BlockNoteEditor } from '@blocknote/core';

// A simple deterministic color generator based on userId string
function stringToColor(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const c = (hash & 0x00ffffff).toString(16).toUpperCase();
  return '#' + '00000'.substring(0, 6 - c.length) + c;
}

export function usePresence(documentId: string, editor: any) {
  const { data: session } = useSession();
  const [activeUsers, setActiveUsers] = useState<any[]>([]);

  const [updatePresence] = useMutation(UpdatePresenceDocument);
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
    onData: ({ data }: { data: any }) => {
      const presenceData = data.data?.presenceChanged?.activeUsers || [];
      // Filter out our own presence from the display list
      const remoteUsers = presenceData.filter(
        (u: any) => u.userId !== session?.user?.id,
      );
      setActiveUsers(remoteUsers);
    },
  });

  // 2. Broadcast our own presence
  const broadcastPresence = useCallback(
    (blockId: string | null) => {
      if (!documentId || !session?.user?.id) return;
      updatePresence({
        variables: {
          input: {
            docId: documentId,
            blockId: blockId || '',
            color: currentColor,
            name: currentName,
          },
        },
      }).catch((err: any) =>
        console.error('Failed to broadcast presence:', err),
      );
    },
    [documentId, session?.user?.id, updatePresence, currentColor, currentName],
  );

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

  return {
    remoteUsers: activeUsers,
  };
}
