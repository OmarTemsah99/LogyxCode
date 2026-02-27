// hooks/use-drag-and-drop.ts
import { DragEndEvent } from '@dnd-kit/core';
import { useMutation } from '@apollo/client/react';
import { MoveDocumentDocument, MoveFolderDocument } from '@/src/gql/graphql';

export function useDragAndDrop() {
  const [moveDocument] = useMutation(MoveDocumentDocument, {
    refetchQueries: ['myDocuments', 'myFolders'],
  });
  const [moveFolder] = useMutation(MoveFolderDocument, {
    refetchQueries: ['myFolders'],
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const draggedType = active.data.current?.type as 'document' | 'folder';
    const targetType = over.data.current?.type as 'folder' | 'root';

    // Dropping onto a folder or the root (null folderId)
    const newFolderId = targetType === 'folder' ? String(over.id) : null;

    if (draggedType === 'document') {
      moveDocument({
        variables: { id: String(active.id), folderId: newFolderId },
      });
    } else if (draggedType === 'folder') {
      moveFolder({
        variables: { id: String(active.id), parentId: newFolderId },
      });
    }
  };

  return { handleDragEnd };
}
