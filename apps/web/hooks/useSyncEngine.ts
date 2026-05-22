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
  onSaveSuccess?: (newUpdatedAt: string) => void;
}

/**
 * Produces a stable, cheap hash of the editor's content so we can detect
 * whether blocks actually changed vs. BlockNote firing onChange for internal
 * reasons (focus, normalization, editability toggle, etc.).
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
 *
 * Key design decisions:
 *
 * 1. DEFERRED BASELINE: The baseline hash is NOT set from raw server blocks on
 *    init.  Instead it starts as `null` (sentinel) and is only committed once
 *    the editor reports its first post-normalization onChange.  This eliminates
 *    the false-dirty state caused by BlockNote normalizing server content on
 *    mount (adding default props, filling missing IDs, etc.).
 *
 * 2. EXPLICIT RESET: `resetBaseline(blocks)` lets the parent force-sync the
 *    baseline when the server sends fresh content (background refetch by
 *    another user's save).  The parent is responsible for also re-mounting the
 *    editor (via key change) so the editor's internal state matches; otherwise
 *    the next onChange would immediately mark dirty again.
 *
 * 3. DOCUMENT SWITCH: When `documentId` changes all pending state is cleared
 *    and the baseline sentinel is reset so the new document's first onChange
 *    establishes a fresh baseline.
 */
export function useSyncEngine({
  documentId,
  isReadOnly = false,
  // initialBlocks is accepted for API compatibility but baseline is now seeded
  // lazily from the editor's first post-normalization onChange (see below).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  initialBlocks: _initialBlocks,
  onSave,
  onSaveSuccess,
}: SyncEngineProps) {
  const [syncStatus, setSyncStatus] = useState<
    'saved' | 'saving' | 'unsaved' | 'error'
  >('saved');

  const [updateDocumentMutation] = useMutation(UpdateDocumentDocument);

  // Track the latest blocks and markdown string to save
  const pendingBlocksRef = useRef<Block[] | null>(null);
  const pendingMarkdownRef = useRef<string | null>(null);

  /**
   * `null`  → baseline not yet established; first onChange will set it.
   * string  → JSON snapshot of the last successfully synced (or seeded) state.
   *
   * Using null as sentinel prevents treating the BlockNote normalization pass
   * as a dirty change: the very first onChange fires with normalized blocks
   * which we immediately adopt as the baseline (status stays 'saved').
   */
  const lastSyncedHashRef = useRef<string | null>(null);

  const prevDocumentIdRef = useRef(documentId);

  // ── Document switch: hard-reset all state ──────────────────────────────
  if (prevDocumentIdRef.current !== documentId) {
    pendingBlocksRef.current = null;
    pendingMarkdownRef.current = null;
    // Sentinel reset: the new document's first onChange will seed the baseline.
    lastSyncedHashRef.current = null;
    prevDocumentIdRef.current = documentId;
  }

  // ── flushSync ──────────────────────────────────────────────────────────

  const flushSync = useCallback(async () => {
    if (isReadOnly) {
      pendingBlocksRef.current = null;
      return;
    }

    if (!documentId) return;

    const blocksToSave = pendingBlocksRef.current;
    if (!blocksToSave) return;

    setSyncStatus('saving');
    pendingBlocksRef.current = null;

    try {
      const res = await updateDocumentMutation({
        variables: {
          updateDocumentInput: {
            id: documentId,
            content: blocksToSave,
            rawContent: pendingMarkdownRef.current,
          },
        },
        errorPolicy: 'none',
      });

      lastSyncedHashRef.current = hashBlocks(blocksToSave);

      if (!pendingBlocksRef.current) {
        pendingMarkdownRef.current = null;
        setSyncStatus('saved');
        onSave?.();

        const updatedDoc = res.data?.updateDocument;
        if (updatedDoc?.updatedAt) {
          onSaveSuccess?.(updatedDoc.updatedAt.toString());
        }
      } else {
        setSyncStatus('unsaved');
      }
    } catch (err) {
      console.error('Sync failed:', err);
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
  }, [documentId, isReadOnly, updateDocumentMutation, onSave, onSaveSuccess]);

  const flushSyncRef = useRef(flushSync);
  useEffect(() => {
    flushSyncRef.current = flushSync;
  }, [flushSync]);

  // ── handleEditorChangeDebounced ────────────────────────────────────────

  const handleEditorChangeDebounced = useCallback(
    (blocks: Block[], markdown: string) => {
      if (isReadOnly) return;

      const incomingHash = hashBlocks(blocks);

      // DEFERRED BASELINE: if no baseline yet, adopt the first normalized
      // snapshot as the clean baseline and stay 'saved'.
      if (lastSyncedHashRef.current === null) {
        lastSyncedHashRef.current = incomingHash;
        return;
      }

      if (incomingHash === lastSyncedHashRef.current) {
        // Content matches the last saved state — this covers two cases:
        //   1. BlockNote internal re-fires (focus, normalization) — no-op.
        //   2. User fully undid their changes back to the saved state.
        // In both cases we should NOT be dirty. Cancel any pending save and
        // revert the status indicator to 'saved'.
        if (pendingBlocksRef.current !== null) {
          pendingBlocksRef.current = null;
          pendingMarkdownRef.current = null;
          setSyncStatus('saved');
        }
        return;
      }

      pendingBlocksRef.current = [...blocks] as Block[];
      pendingMarkdownRef.current = markdown;
      setSyncStatus('unsaved');
    },
    [isReadOnly],
  );

  // ── resetBaseline ──────────────────────────────────────────────────────
  /**
   * Clears pending changes and resets the baseline to the null sentinel.
   *
   * Call this after bumping the editor `key` (re-mount with new server content).
   * The sentinel ensures the re-mounted editor's first post-normalization
   * onChange seeds the real baseline — identical to what happens on initial mount.
   */
  const resetBaseline = useCallback(() => {
    pendingBlocksRef.current = null;
    pendingMarkdownRef.current = null;
    // Reset to sentinel: the re-mounted editor's first post-normalization
    // onChange will seed the real baseline, same as initial mount.
    // Hashing raw server blocks here would cause a mismatch because BlockNote
    // normalizes them before firing onChange.
    lastSyncedHashRef.current = null;
    setSyncStatus('saved');
  }, []);

  /**
   * Seeds the baseline directly from already-normalized blocks.
   * Call this from onEditorReady with editor.document — at that point BlockNote
   * has finished normalizing initialContent so the hash is stable and correct.
   * This replaces the null-sentinel path for initial mount and re-mounts alike.
   */
  const seedBaseline = useCallback((normalizedBlocks: Block[]) => {
    // Only seed if baseline is still unset (null sentinel). If it's already
    // been set (e.g. from a prior save in this session), leave it alone.
    if (lastSyncedHashRef.current === null) {
      lastSyncedHashRef.current = hashBlocks(normalizedBlocks);
    }
  }, []);

  // ── 20-second reminder for unsaved changes ────────────────────────────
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

  // ── beforeunload / unmount guard ──────────────────────────────────────
  useEffect(() => {
    const handleBeforeUnload = () => {
      flushSyncRef.current();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (pendingBlocksRef.current) {
        flushSyncRef.current();
      }
    };
  }, []);

  return {
    syncStatus,
    handleEditorChangeDebounced,
    flushSync,
    resetBaseline,
    seedBaseline,
    blockStatus: new Map<string, string>(),
  };
}
