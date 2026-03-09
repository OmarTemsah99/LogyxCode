import { useState, useCallback, useRef, useEffect } from 'react';
import { Block } from '@blocknote/core';
import { useMutation, useApolloClient } from '@apollo/client/react';
import {
  GetDocumentDocument,
  SyncDocumentBlocksDocument,
} from '@/src/gql/graphql';
import { toast } from 'sonner';

type BlockStatus = 'idle' | 'pending' | 'synced' | 'error';

interface SyncEngineProps {
  documentId: string;
  initialVersion: number;
  initialBlocks: Block[];
  isReadOnly?: boolean;
}

export function useSyncEngine({
  documentId,
  initialVersion,
  initialBlocks,
  isReadOnly = false,
}: SyncEngineProps) {
  const [clientVersion, setClientVersion] = useState(initialVersion);
  const [syncStatus, setSyncStatus] = useState<
    'saved' | 'saving' | 'unsaved' | 'error'
  >('saved');

  // Track the last known state from the server
  const lastSyncedStateRef = useRef<Map<string, Block>>(new Map());
  // Track blocks modified locally but not yet synced
  const dirtyBlocksRef = useRef<Map<string, Block>>(new Map());
  // Track sync status per block
  const blockStatusRef = useRef<Map<string, BlockStatus>>(new Map());

  const apolloClient = useApolloClient();
  const [syncBlocksMutation] = useMutation(SyncDocumentBlocksDocument);

  // Initialize lastSyncedState only once on mount or when initialBlocks fully changes (e.g. new doc)
  useEffect(() => {
    lastSyncedStateRef.current.clear();
    dirtyBlocksRef.current.clear();
    blockStatusRef.current.clear();

    initialBlocks.forEach((block) => {
      lastSyncedStateRef.current.set(block.id, { ...block });
      blockStatusRef.current.set(block.id, 'idle');
    });
    setClientVersion(initialVersion);
    setSyncStatus('saved');
  }, [documentId, initialVersion]); // Don't depend on initialBlocks to avoid resetting dirty state on normal edits

  // Rebases local dirty blocks on top of server state
  const handleConflict = useCallback(
    async (serverDoc: any) => {
      toast.warning('Conflict detected. Synchronizing...');

      const serverBlocks = (serverDoc.content || []) as Block[];
      const newServerVersion = serverDoc.version;

      // 1. Update our baseline to the new server truth
      const newLastSyncedState = new Map<string, Block>();
      serverBlocks.forEach((b) => newLastSyncedState.set(b.id, { ...b }));
      lastSyncedStateRef.current = newLastSyncedState;
      setClientVersion(newServerVersion);

      // 2. Diff dirty blocks against new truth.
      // In Phase 4 we will do 3-way merge. For now, we just keep our dirty blocks if they still exist.
      const activeDirtyIds = Array.from(dirtyBlocksRef.current.keys());
      for (const id of activeDirtyIds) {
        if (!newLastSyncedState.has(id)) {
          // Block was deleted on server!
          // We handle this as an orphan in Phase 4. For now, drop the local change to prevent 422 loops.
          dirtyBlocksRef.current.delete(id);
        }
      }

      // 3. Update UI implicitly (the caller will re-render because Editor uses Apollo Query which we should update)
      // We update the local Apollo cache to reflect the merged state
      apolloClient.writeQuery({
        query: GetDocumentDocument,
        variables: { id: documentId },
        data: {
          document: {
            ...serverDoc,
            // Re-apply dirty blocks on top of server blocks for the UI
            content: serverBlocks.map((b) =>
              dirtyBlocksRef.current.has(b.id)
                ? dirtyBlocksRef.current.get(b.id)
                : b,
            ),
          },
        },
      });

      // 4. Retry sync with remaining dirty blocks
      // We'll hoist flushSync as a ref or use it implicitly later in the effect
      // Actually we need to avoid circular dependency. Instead of calling flushSync
      // here, we just set the version. The next change triggers a flush or we set unsaved status.
      if (dirtyBlocksRef.current.size > 0) {
        setSyncStatus('unsaved');
      } else {
        setSyncStatus('saved');
      }
    },
    [documentId, apolloClient], // removed flushSync to break cycle
  );

  const handleOrphans = useCallback((orphanIds: string[]) => {
    // Remove orphans from dirty tracker to unblock syncing the rest
    orphanIds.forEach((id) => dirtyBlocksRef.current.delete(id));
    if (dirtyBlocksRef.current.size > 0) {
      setSyncStatus('unsaved'); // replaced flushSync to break cycle
    } else {
      setSyncStatus('saved');
    }
  }, []);

  const flushSync = useCallback(
    async (forceBlocks?: Block[]) => {
      if (isReadOnly || !documentId) return;

      const currentDirtyBlocks = Array.from(dirtyBlocksRef.current.values());
      if (currentDirtyBlocks.length === 0) return;

      setSyncStatus('saving');

      // Mark pending
      currentDirtyBlocks.forEach((b) =>
        blockStatusRef.current.set(b.id, 'pending'),
      );

      try {
        const { data } = await syncBlocksMutation({
          variables: {
            input: {
              docId: documentId,
              clientVersion,
              changes: currentDirtyBlocks,
            },
          },
          errorPolicy: 'none', // Changed to none to ensure throws
        });

        if (data?.syncDocumentBlocks) {
          // Success
          setClientVersion(data.syncDocumentBlocks.version);

          // Move dirty -> synced state
          currentDirtyBlocks.forEach((b) => {
            lastSyncedStateRef.current.set(b.id, { ...b });
            dirtyBlocksRef.current.delete(b.id);
            blockStatusRef.current.set(b.id, 'synced');
          });

          setSyncStatus(dirtyBlocksRef.current.size > 0 ? 'unsaved' : 'saved');
        }
      } catch (err: any) {
        console.error('Sync failed:', err);

        // Handle 409 Conflict via ApolloError graphQLErrors
        const graphQLError = err.graphQLErrors?.[0];
        if (graphQLError) {
          if (
            graphQLError.extensions?.code === 'CONFLICT' ||
            graphQLError.message.includes('ConflictException')
          ) {
            const conflictData = graphQLError.extensions?.response as any;
            if (conflictData && conflictData.currentDoc) {
              handleConflict(conflictData.currentDoc);
              return; // Exit early, handleConflict will trigger another sync
            }
          }

          // Handle 422 Orphan
          if (
            graphQLError.extensions?.code === 'UNPROCESSABLE_ENTITY' ||
            graphQLError.message.includes('BLOCK_DELETED')
          ) {
            toast.error('Some blocks were deleted by another user.');
            const orphanData = graphQLError.extensions?.response as any;
            if (orphanData && orphanData.orphans) {
              handleOrphans(orphanData.orphans);
              return;
            }
          }
        }

        setSyncStatus('error');
        currentDirtyBlocks.forEach((b) =>
          blockStatusRef.current.set(b.id, 'error'),
        );
        toast.error('Failed to save changes. Will retry.');
      }
    },
    [
      documentId,
      clientVersion,
      isReadOnly,
      syncBlocksMutation,
      handleConflict,
      handleOrphans,
    ],
  );

  // Removed handleConflict and handleOrphans as they were hoisted above flushSync

  // Called by Editor.onChange
  const handleEditorChangeDebounced = useCallback(
    (blocks: Block[]) => {
      if (isReadOnly) return;

      let hasChanges = false;

      // Diff current blocks against lastSyncedState
      // We strictly use block UUID, never array index
      for (const block of blocks) {
        const syncedBlock = lastSyncedStateRef.current.get(block.id);

        // Deep compare could go here; for now we use JSON.stringify as a quick heuristic
        if (
          !syncedBlock ||
          JSON.stringify(block) !== JSON.stringify(syncedBlock)
        ) {
          dirtyBlocksRef.current.set(block.id, { ...block });
          blockStatusRef.current.set(block.id, 'idle');
          hasChanges = true;
        }
      }

      // Detect deleted blocks
      const currentBlockIds = new Set(blocks.map((b) => b.id));
      for (const [
        syncedId,
        syncedBlock,
      ] of lastSyncedStateRef.current.entries()) {
        if (!currentBlockIds.has(syncedId)) {
          // Block was deleted locally
          dirtyBlocksRef.current.set(syncedId, {
            ...syncedBlock,
            _deleted: true,
          } as any);
          hasChanges = true;
        }
      }

      if (hasChanges) {
        setSyncStatus('unsaved');
      }
    },
    [isReadOnly],
  );

  // Flush on unmount or blur
  useEffect(() => {
    const handleBeforeUnload = () => {
      flushSync();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushSync();
    };
  }, [flushSync]);

  return {
    syncStatus,
    handleEditorChangeDebounced,
    flushSync,
    blockStatus: blockStatusRef.current,
  };
}
