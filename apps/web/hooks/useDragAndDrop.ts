import {
  MoveDocumentDocument,
  MoveFolderDocument,
  UpdateUploadDocument,
} from '@/src/gql/graphql';
import { useMutation } from '@apollo/client/react';
import { DragEndEvent } from '@dnd-kit/core';
import { useState } from 'react';

export interface PendingMove {
  id: string;
  name: string;
  type: 'document' | 'folder' | 'attachment';
  newParentId: string | null;
  newParentName: string;
  oldParentId: string | null;
  oldParentName: string;
}

export function useDragAndDrop() {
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

    try {
      if (pendingMove.type === 'document') {
        await moveDocument({
          variables: {
            id: pendingMove.id,
            folderId: pendingMove.newParentId,
          },
        });
      } else if (pendingMove.type === 'attachment') {
        await updateUpload({
          variables: {
            input: {
              id: pendingMove.id,
              folderId: pendingMove.newParentId,
            },
          },
        });
      } else {
        await moveFolder({
          variables: {
            id: pendingMove.id,
            parentId: pendingMove.newParentId,
          },
        });
      }
    } finally {
      setPendingMove(null);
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
