import { useState, useCallback, useRef, useEffect } from 'react';
import { Block } from '@blocknote/core';
import { useMutation, useApolloClient } from '@apollo/client/react';
import {
  GetDocumentDocument,
  SyncDocumentBlocksDocument,
} from '@/src/gql/graphql';
import { toast } from 'sonner';
import { mergeBlock } from '@/lib/threeWayMerge';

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

  // Manual conflict resolution state exposed to UI
  const [activeConflicts, setActiveConflicts] = useState<
    { id: string; serverBlock: Block | null; clientBlock: Block | null }[]
  >([]);

  // Rebases local dirty blocks on top of server state, using 3-way merge
  const handleConflict = useCallback(
    async (serverDoc: any) => {
      const serverBlocks = (serverDoc.content || []) as Block[];
      const newServerVersion = serverDoc.version;

      // 1. Update our baseline to the new server truth (base for next merge)
      const newLastSyncedState = new Map<string, Block>();
      serverBlocks.forEach((b) => newLastSyncedState.set(b.id, { ...b }));

      const serverStateMap = new Map(newLastSyncedState); // For quick lookup

      // 2. Perform 3-way merge for all dirty blocks
      const activeDirtyIds = Array.from(dirtyBlocksRef.current.keys());
      const manualConflicts: {
        id: string;
        serverBlock: Block | null;
        clientBlock: Block | null;
      }[] = [];

      for (const id of activeDirtyIds) {
        const baseBlock = lastSyncedStateRef.current.get(id); // What we thought server had
        const serverBlock = serverStateMap.get(id); // What server actually has
        const clientBlock = dirtyBlocksRef.current.get(id); // What we want to save

        const mergeResult = mergeBlock(baseBlock, serverBlock, clientBlock);

        if (mergeResult.conflict) {
          manualConflicts.push({
            id,
            serverBlock: serverBlock || null,
            clientBlock: clientBlock || null,
          });
        } else {
          // Auto-merged! Update our dirty state to the merged result to push back to server.
          // If merged result is null (deleted), remove from dirty (it's handled).
          if (!mergeResult.mergedBlock) {
            dirtyBlocksRef.current.delete(id);
          } else {
            dirtyBlocksRef.current.set(id, mergeResult.mergedBlock);
          }
        }
      }

      // Update baseline to new server truth
      lastSyncedStateRef.current = newLastSyncedState;
      setClientVersion(newServerVersion);

      // If we have manual conflicts, pop up the UI and abort auto-sync
      if (manualConflicts.length > 0) {
        setActiveConflicts(manualConflicts);
        setSyncStatus('error');
        toast.error('Merge conflicts detected. Please resolve manually.');
        return;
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
            content: serverBlocks
              .map((b) =>
                dirtyBlocksRef.current.has(b.id)
                  ? dirtyBlocksRef.current.get(b.id)
                  : b,
              )
              .filter(Boolean), // Filter out deletions
          },
        },
      });

      // 4. Retry sync with remaining dirty blocks
      if (dirtyBlocksRef.current.size > 0) {
        setSyncStatus('unsaved');
      } else {
        setSyncStatus('saved');
      }
    },
    [documentId, apolloClient],
  );

  const resolveConflicts = useCallback(
    (resolvedBlocks: Map<string, Block | null>) => {
      setActiveConflicts([]); // Close UI

      // Apply manual resolutions to our dirty state
      for (const [id, block] of resolvedBlocks.entries()) {
        if (!block) {
          dirtyBlocksRef.current.delete(id);
        } else {
          dirtyBlocksRef.current.set(id, block);
        }
      }

      // Trigger save next cycle
      setSyncStatus('unsaved');
      toast.success('Conflicts resolved.');
    },
    [],
  );

  const cancelConflicts = useCallback(() => {
    setActiveConflicts([]); // Close UI
    // User gave up, clear our dirty state to revert to server state
    dirtyBlocksRef.current.clear();
    setSyncStatus('saved');
    toast.info('Reverted to server version.');
    // Page reload might be needed to cleanly reset BlockNote UI, or Apollo writeQuery.
    window.location.reload();
  }, []);

  const handleOrphans = useCallback((orphanIds: string[]) => {
    // Treat orphans as server-deleted conflicts
    const manualConflicts = orphanIds.map((id) => ({
      id,
      serverBlock: null, // Deleted on server
      clientBlock: dirtyBlocksRef.current.get(id) || null,
    }));

    if (manualConflicts.length > 0) {
      setActiveConflicts((prev) => [...prev, ...manualConflicts]);
      setSyncStatus('error');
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
    activeConflicts,
    resolveConflicts,
    cancelConflicts,
  };
}
