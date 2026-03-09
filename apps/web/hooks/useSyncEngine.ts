import { useState, useCallback, useRef, useEffect } from 'react';
import { Block } from '@blocknote/core';
import { useMutation } from '@apollo/client/react';
import { SyncDocumentBlocksDocument } from '@/src/gql/graphql';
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
  // removed clientVersion to use clientVersionRef instead below
  const [syncStatus, setSyncStatus] = useState<
    'saved' | 'saving' | 'unsaved' | 'error'
  >('saved');

  // Track the last known state from the server
  const lastSyncedStateRef = useRef<Map<string, Block>>(new Map());
  // Track blocks modified locally but not yet synced
  const dirtyBlocksRef = useRef<Map<string, Block>>(new Map());
  // Track sync status per block
  const blockStatusRef = useRef<Map<string, BlockStatus>>(new Map());

  const [syncBlocksMutation] = useMutation(SyncDocumentBlocksDocument);

  const [, setClientVersionState] = useState(initialVersion);
  const clientVersionRef = useRef(initialVersion);

  const setClientVersion = useCallback((v: number) => {
    clientVersionRef.current = v;
    setClientVersionState(v);
  }, []);

  const prevDocumentIdRef = useRef(documentId);

  // Initialize lastSyncedState only once on mount or when initialBlocks fully changes (e.g. new doc)
  useEffect(() => {
    const isNewDocument = prevDocumentIdRef.current !== documentId;

    // Only completely reset if we have no baseline, OR if the server pushed a newer version
    // than we were locally tracking (e.g. from a separate subscription or initial load), or doc changed.
    // This prevents wiping out dirtyBlocks when we explicitly update clientVersion after an auto-merge.
    if (
      isNewDocument ||
      lastSyncedStateRef.current.size === 0 ||
      initialVersion > clientVersionRef.current
    ) {
      lastSyncedStateRef.current.clear();
      dirtyBlocksRef.current.clear();
      blockStatusRef.current.clear();

      const blocksToLoad = Array.isArray(initialBlocks) ? initialBlocks : [];
      blocksToLoad.forEach((block) => {
        lastSyncedStateRef.current.set(block.id, { ...block });
        blockStatusRef.current.set(block.id, 'idle');
      });
      setClientVersion(initialVersion);
      setSyncStatus('saved');
      prevDocumentIdRef.current = documentId;
    }
  }, [documentId, initialVersion, initialBlocks, setClientVersion]); // Removed clientVersion dependency from React baseline tracking to avoid infinite resets

  // Handle server sync conflicts (now prevented by document lock, but act as fallback)
  const handleConflict = useCallback(
    async (serverDoc: Record<string, unknown>) => {
      const serverBlocks = (serverDoc.content || []) as Block[];
      const newServerVersion = serverDoc.version as number;

      // 1. Update our baseline to the new server truth (base for next merge)
      const newLastSyncedState = new Map<string, Block>();
      serverBlocks.forEach((b) => newLastSyncedState.set(b.id, { ...b }));

      // 2. We can no longer edit this safely, discard dirty blocks
      dirtyBlocksRef.current.clear();

      // Update baseline to new server truth
      lastSyncedStateRef.current = newLastSyncedState;
      setClientVersion(newServerVersion);

      setSyncStatus('error');
      toast.error(
        'Document is locked or changed by another user. Reloading...',
      );

      setTimeout(() => {
        window.location.reload();
      }, 2000);
    },
    [setClientVersion],
  );

  const handleOrphans = useCallback((orphanIds: string[]) => {
    // Treat orphans as server-deleted
    dirtyBlocksRef.current.clear();
    setSyncStatus('error');
    toast.error(
      `Some blocks (${orphanIds.length}) were deleted by another user. Reloading...`,
    );
    setTimeout(() => {
      window.location.reload();
    }, 2000);
  }, []);

  const flushSync = useCallback(async () => {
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
            clientVersion: clientVersionRef.current,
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
    } catch (err) {
      console.error('Sync failed:', err);

      // Handle 409 Conflict via ApolloError graphQLErrors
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
          (firstGqlErr.message as string).includes('ConflictException') ||
          (firstGqlErr.message as string).includes('locked')
        ) {
          const conflictData = gqlExtensions?.response as
            | Record<string, unknown>
            | undefined;
          if (conflictData && conflictData.currentDoc) {
            handleConflict(conflictData.currentDoc as Record<string, unknown>);
          } else {
            setSyncStatus('error');
            toast.error('Document is locked or changed by another user.');
            setTimeout(() => {
              window.location.reload();
            }, 2000);
          }
          return;
        }

        // Handle 422 Orphan
        if (
          gqlExtensions?.code === 'UNPROCESSABLE_ENTITY' ||
          (firstGqlErr.message as string).includes('BLOCK_DELETED')
        ) {
          toast.error('Some blocks were deleted by another user.');
          const orphanData = gqlExtensions?.response as
            | Record<string, unknown>
            | undefined;
          if (orphanData && orphanData.orphans) {
            handleOrphans(orphanData.orphans as string[]);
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
  }, [
    documentId,
    isReadOnly,
    syncBlocksMutation,
    handleConflict,
    handleOrphans,
    setClientVersion,
  ]);

  const flushSyncRef = useRef(flushSync);
  useEffect(() => {
    flushSyncRef.current = flushSync;
  }, [flushSync]);

  const debouncedSaveRef = useRef<NodeJS.Timeout | null>(null);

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
          } as unknown as Block);
          hasChanges = true;
        }
      }

      if (hasChanges) {
        setSyncStatus('unsaved');
        if (debouncedSaveRef.current) clearTimeout(debouncedSaveRef.current);
        debouncedSaveRef.current = setTimeout(() => {
          flushSyncRef.current();
        }, 1000);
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
