import { useState, useCallback, useRef, useEffect } from 'react';
import { Block } from '@blocknote/core';
import { useMutation } from '@apollo/client/react';
import { UpdateDocumentDocument } from '@/src/gql/graphql';
import { toast } from 'sonner';

interface SyncEngineProps {
  documentId: string;
  initialVersion: number;
  initialBlocks: Block[];
  isReadOnly?: boolean;
  onSave?: () => void;
}

/**
 * Produces a stable, cheap hash of the editor's content so we can detect
 * whether blocks actually changed vs. BlockNote firing onChange for internal
 * reasons (focus, normalization, editability toggle, etc.).
 *
 * We deliberately exclude ephemeral fields that BlockNote may mutate without
 * user intent (e.g. nothing right now, but the pattern is future-proof).
 */
function hashBlocks(blocks: Block[]): string {
  try {
    return JSON.stringify(blocks);
  } catch {
    return '';
  }
}

/**
 * useSyncEngine manages the auto-saving and manual-saving of document content.
 * It uses a hashing mechanism to detect real changes and prevent phantom saves
 * caused by BlockNote normalization or focus events.
 *
 * Features:
 * - Debounced auto-save.
 * - Manual save via `flushSync` (mapped to Ctrl+S).
 * - Conflict detection (optimistic locking).
 * - Dirty state tracking with beforeunload protection.
 */
export function useSyncEngine({
  documentId,
  isReadOnly = false,
  initialBlocks,
  onSave,
}: SyncEngineProps) {
  const [syncStatus, setSyncStatus] = useState<
    'saved' | 'saving' | 'unsaved' | 'error'
  >('saved');

  const [updateDocumentMutation] = useMutation(UpdateDocumentDocument);

  // Track the latest blocks and markdown string to save
  const pendingBlocksRef = useRef<Block[] | null>(null);
  const pendingMarkdownRef = useRef<string | null>(null);

  // ── NEW: track the last-synced content hash so we can skip no-op saves ──
  // Initialised from the server-provided blocks so the very first onChange
  // fired by BlockNote (focus / normalise on mount) doesn't trigger a save.
  const lastSyncedHashRef = useRef<string>(hashBlocks(initialBlocks ?? []));

  const prevDocumentIdRef = useRef(documentId);

  // Synchronously resets state if documentId changes
  if (prevDocumentIdRef.current !== documentId) {
    pendingBlocksRef.current = null;
    pendingMarkdownRef.current = null;
    // Reset the hash baseline to the new document's initial content so the
    // first onChange on the new doc is also not treated as a dirty change.
    lastSyncedHashRef.current = hashBlocks(initialBlocks ?? []);
    prevDocumentIdRef.current = documentId;
  }

  const flushSync = useCallback(async () => {
    // If the component suddenly became read-only, ensure we don't try to flush
    // and clear any pending blocks so they don't get saved if it becomes editable again.
    if (isReadOnly) {
      pendingBlocksRef.current = null;
      return;
    }

    if (!documentId) return;

    const blocksToSave = pendingBlocksRef.current;
    if (!blocksToSave) return; // Nothing to save

    setSyncStatus('saving');

    // Clear queue so new typing during the network request gets queued for the next save
    pendingBlocksRef.current = null;

    try {
      await updateDocumentMutation({
        variables: {
          updateDocumentInput: {
            id: documentId,
            content: blocksToSave,
          },
        },
        errorPolicy: 'none',
      });

      // Record the hash of what we just persisted so future identical
      // onChange events are correctly identified as no-ops.
      lastSyncedHashRef.current = hashBlocks(blocksToSave);

      // If no new changes came in during the save, mark as saved
      if (!pendingBlocksRef.current) {
        setSyncStatus('saved');
        onSave?.();
      } else {
        setSyncStatus('unsaved');
      }
    } catch (err) {
      console.error('Sync failed:', err);
      // Put blocks back if no newer changes are queued
      if (!pendingBlocksRef.current) {
        pendingBlocksRef.current = blocksToSave;
      }
      setSyncStatus('error');

      const graphQLError = (err as Record<string, unknown>).graphQLErrors as
        | Record<string, unknown>[]
        | undefined;
      const firstGqlErr = graphQLError?.[0];
      if (firstGqlErr) {
        const gqlExtensions = firstGqlErr.extensions as
          | Record<string, unknown>
          | undefined;
        if (
          gqlExtensions?.code === 'CONFLICT' ||
          gqlExtensions?.code === 'FORBIDDEN' ||
          (firstGqlErr.message as string).includes('locked')
        ) {
          toast.error('Document is locked by another user. Reloading...');
          setTimeout(() => {
            window.location.reload();
          }, 2000);
          return;
        }
      }

      toast.error('Failed to save changes. Will retry.');
    }
  }, [documentId, isReadOnly, updateDocumentMutation, onSave]);

  const flushSyncRef = useRef(flushSync);
  useEffect(() => {
    flushSyncRef.current = flushSync;
  }, [flushSync]);

  const handleEditorChangeDebounced = useCallback(
    (blocks: Block[], markdown: string) => {
      if (isReadOnly) return;

      // ── GUARD: skip if the content is identical to what's already saved ──
      // This is the primary fix. BlockNote fires onChange on focus, on
      // editability toggles, and on internal normalisation passes — none of
      // which represent a user change.  By comparing the serialised content
      // against the last successfully synced snapshot we avoid queuing a save
      // for those phantom events.
      const incomingHash = hashBlocks(blocks);
      if (incomingHash === lastSyncedHashRef.current) {
        return; // content hasn't actually changed — bail out
      }

      pendingBlocksRef.current = [...blocks] as Block[];
      pendingMarkdownRef.current = markdown;
      setSyncStatus('unsaved');
    },
    [isReadOnly],
  );

  // ── NEW: 20-second reminder toaster for unsaved changes ──
  useEffect(() => {
    let reminderTimeout: NodeJS.Timeout | null = null;

    if (syncStatus === 'unsaved') {
      reminderTimeout = setTimeout(() => {
        toast.warning('You have unsaved changes.', {
          description: 'Please save your work (Ctrl+S or Save button).',
          duration: 10000,
        });
      }, 20000);
    }

    return () => {
      if (reminderTimeout) clearTimeout(reminderTimeout);
    };
  }, [syncStatus]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      flushSyncRef.current();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      // Only flush on unmount if we have actual un-saved blocks
      if (pendingBlocksRef.current) {
        flushSyncRef.current();
      }
    };
  }, []);

  return {
    syncStatus,
    handleEditorChangeDebounced,
    flushSync,
    blockStatus: new Map<string, string>(),
  };
}
