import {
  MoveDocumentDocument,
  MoveFolderDocument,
  UpdateUploadDocument,
  UploadContext,
  UploadType,
} from '@/src/gql/graphql';
import { useMutation } from '@apollo/client/react';
import { DragEndEvent } from '@dnd-kit/core';
import { useState } from 'react';
import { toast } from 'sonner';

export interface PendingMove {
  id: string;
  name: string;
  type: 'document' | 'folder' | 'attachment';
  newParentId: string | null;
  newParentName: string;
  oldParentId: string | null;
  oldParentName: string;
}

export interface UseDragAndDropOptions {
  onMoveSuccess?: (move: PendingMove) => void;
}

export function useDragAndDrop(options?: UseDragAndDropOptions) {
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);

  const [moveDocument, { loading: docLoading, error: docError }] = useMutation(
    MoveDocumentDocument,
    {
      refetchQueries: ['GetMyDocuments', 'GetMyFolders'],
    },
  );

  const [moveFolder, { loading: folderLoading, error: folderError }] =
    useMutation(MoveFolderDocument, {
      refetchQueries: ['GetMyFolders'],
    });

  const [updateUpload, { loading: attachmentLoading, error: attachmentError }] =
    useMutation(UpdateUploadDocument, {
      refetchQueries: ['ProjectAttachments'],
    });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const data = active.data.current;
    if (!data) return;

    const draggedType = data.type as 'document' | 'folder' | 'attachment';
    const targetData = over.data.current;
    const targetType = targetData?.type as 'folder' | 'root';

    // Dropping onto a folder or the root (null folderId)
    const newFolderId = targetType === 'folder' ? String(over.id) : null;
    const newFolderName = targetType === 'folder' ? targetData?.name : 'Root';

    // Don't trigger if it's the same parent
    const oldParentId = data.parentId ?? null;
    if (newFolderId === oldParentId) return;

    setPendingMove({
      id: String(active.id),
      name: data.name,
      type: draggedType,
      newParentId: newFolderId,
      newParentName: newFolderName,
      oldParentId,
      oldParentName: data.parentName ?? 'Root',
    });
  };

  const confirmMove = async () => {
    if (!pendingMove) return;

    const move = pendingMove;
    setPendingMove(null);
    options?.onMoveSuccess?.(move);

    try {
      if (move.type === 'document') {
        await moveDocument({
          variables: {
            id: move.id,
            folderId: move.newParentId,
          },
          optimisticResponse: {
            __typename: 'Mutation',
            moveDocument: {
              __typename: 'Document',
              id: move.id,
              folderId: move.newParentId,
            },
          },
          update(cache, { data }) {
            if (!data?.moveDocument) return;
            cache.modify({
              id: cache.identify({ __typename: 'Document', id: move.id }),
              fields: {
                folderId() {
                  return data.moveDocument.folderId;
                },
              },
            });
          },
        });
      } else if (move.type === 'attachment') {
        await updateUpload({
          variables: {
            input: {
              id: move.id,
              folderId: move.newParentId,
            },
          },
          optimisticResponse: {
            __typename: 'Mutation',
            updateUpload: {
              __typename: 'Upload',
              id: move.id,
              folderId: move.newParentId,
              filename: move.name,
              url: '',
              mimeType: '',
              size: 0,
              type: UploadType.File,
              context: UploadContext.DocumentAttachment,
            },
          },
          update(cache, { data }) {
            if (!data?.updateUpload) return;
            cache.modify({
              id: cache.identify({ __typename: 'Upload', id: move.id }),
              fields: {
                folderId() {
                  return data.updateUpload.folderId;
                },
              },
            });
          },
        });
      } else {
        await moveFolder({
          variables: {
            id: move.id,
            parentId: move.newParentId,
          },
          optimisticResponse: {
            __typename: 'Mutation',
            moveFolder: {
              __typename: 'Folder',
              id: move.id,
              parentId: move.newParentId,
            },
          },
          update(cache, { data }) {
            if (!data?.moveFolder) return;
            cache.modify({
              id: cache.identify({ __typename: 'Folder', id: move.id }),
              fields: {
                parentId() {
                  return data.moveFolder.parentId;
                },
              },
            });
          },
        });
      }
    } catch {
      toast.error(`Failed to move ${move.type}. Restoring original position.`);
    }
  };

  const cancelMove = () => {
    setPendingMove(null);
  };

  return {
    handleDragEnd,
    pendingMove,
    confirmMove,
    cancelMove,
    loading: docLoading || folderLoading || attachmentLoading,
    error: docError || folderError || attachmentError,
  };
}
