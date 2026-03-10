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

/**
 * Performs a semantic comparison of two blocks to ignore non-meaningful changes
 * like property order or keys added/restructured by BlockNote.
 */
function isEqualBlock(a: Block, b: Block): boolean {
  if (a.id !== b.id || a.type !== b.type) return false;

  // Compare content and props semantically
  const cleanA = {
    content: a.content,
    props: a.props,
  };
  const cleanB = {
    content: b.content,
    props: b.props,
  };

  return JSON.stringify(cleanA) === JSON.stringify(cleanB);
}

export function useSyncEngine({
  documentId,
  initialVersion,
  initialBlocks,
  isReadOnly = false,
}: SyncEngineProps) {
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

  // Synchronously initialize or reset state if documentId changes
  // This ensures we have a baseline before the first onChange fires
  if (prevDocumentIdRef.current !== documentId) {
    lastSyncedStateRef.current.clear();
    dirtyBlocksRef.current.clear();
    blockStatusRef.current.clear();

    const blocksToLoad = Array.isArray(initialBlocks) ? initialBlocks : [];
    blocksToLoad.forEach((block) => {
      lastSyncedStateRef.current.set(block.id, { ...block });
      blockStatusRef.current.set(block.id, 'idle');
    });
    clientVersionRef.current = initialVersion;
    prevDocumentIdRef.current = documentId;
  }

  // Effect to handle server-side version updates (e.g. from initial load or sync response)
  useEffect(() => {
    if (initialVersion > clientVersionRef.current) {
      // Server version advanced; if we have no dirty blocks, we can just update baseline
      if (dirtyBlocksRef.current.size === 0) {
        lastSyncedStateRef.current.clear();
        const blocksToLoad = Array.isArray(initialBlocks) ? initialBlocks : [];
        blocksToLoad.forEach((block) => {
          lastSyncedStateRef.current.set(block.id, { ...block });
        });
        setClientVersion(initialVersion);
      }
    }
  }, [initialVersion, initialBlocks, setClientVersion]);

  // Handle server sync conflicts (now prevented by document lock, but act as fallback)
  const handleConflict = useCallback(
    async (serverDoc: Record<string, unknown>) => {
      const serverBlocks = (serverDoc.content || []) as Block[];
      const newServerVersion = serverDoc.version as number;

      // Update our baseline to the new server truth
      const newLastSyncedState = new Map<string, Block>();
      serverBlocks.forEach((b) => newLastSyncedState.set(b.id, { ...b }));

      // We can no longer edit this safely
      dirtyBlocksRef.current.clear();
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

    // IMPORTANT: Only proceed if there are actual dirty blocks
    const currentDirtyBlocks = Array.from(dirtyBlocksRef.current.values());
    if (currentDirtyBlocks.length === 0) return;

    setSyncStatus('saving');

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
        errorPolicy: 'none',
      });

      if (data?.syncDocumentBlocks) {
        setClientVersion(data.syncDocumentBlocks.version);

        currentDirtyBlocks.forEach((b) => {
          lastSyncedStateRef.current.set(b.id, { ...b });
          dirtyBlocksRef.current.delete(b.id);
          blockStatusRef.current.set(b.id, 'synced');
        });

        setSyncStatus(dirtyBlocksRef.current.size > 0 ? 'unsaved' : 'saved');
      }
    } catch (err) {
      console.error('Sync failed:', err);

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

  const handleEditorChangeDebounced = useCallback(
    (blocks: Block[]) => {
      if (isReadOnly) return;

      let hasChanges = false;

      // Diff current blocks against lastSyncedState
      for (const block of blocks) {
        const syncedBlock = lastSyncedStateRef.current.get(block.id);

        if (!syncedBlock || !isEqualBlock(block, syncedBlock)) {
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

  useEffect(() => {
    const handleBeforeUnload = () => {
      flushSync();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      // Only flush on unmount if we have actual dirty blocks
      if (dirtyBlocksRef.current.size > 0) {
        flushSync();
      }
    };
  }, [flushSync]);

  return {
    syncStatus,
    handleEditorChangeDebounced,
    flushSync,
    blockStatus: blockStatusRef.current,
  };
}
