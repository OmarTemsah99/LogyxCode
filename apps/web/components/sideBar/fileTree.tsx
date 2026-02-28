'use client';

import { ChevronRight, File, FolderIcon, MoreVertical } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';

import { useDragAndDrop } from '@/hooks/useDragAndDrop';
import {
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { MoveConfirmationModal } from './move-confirmation-modal';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type RenameTargetType = 'project' | 'folder' | 'document';

export interface DocumentNode {
  type: 'document';
  id: string;
  name?: string | null;
  rawContent?: string | null;
  folderId?: string | null;
}

export interface FolderNode {
  type: 'folder';
  id: string;
  name: string;
  parentId?: string | null;
  children: FolderNode[];
  documents: DocumentNode[];
}

export interface FileTreeProps {
  treeData: (FolderNode | DocumentNode)[];
  currentDocumentId: string | null;
  onSelectDocument: (id: string) => void;
  onOpenSplitDocument: (id: string) => void;
  onCreateFolder: (parentId: string) => void;
  onCreateDocument: (folderId: string) => void;
  onDeleteFolder: (id: string) => void;
  onDeleteDocument: (id: string) => void;
  onRename: (id: string, name: string, type: RenameTargetType) => void;
}

interface TreeNodeProps extends Omit<FileTreeProps, 'treeData'> {
  node: FolderNode | DocumentNode;
  parentName: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function buildFolderTree(
  folders: Array<{ id: string; name: string; parentId?: string | null }>,
  documents: Array<{
    id: string;
    name?: string | null;
    rawContent?: string | null;
    folderId?: string | null;
  }>,
): (FolderNode | DocumentNode)[] {
  const rootNodes: (FolderNode | DocumentNode)[] = [];
  const folderMap = new Map<string, FolderNode>();

  for (const folder of folders) {
    folderMap.set(folder.id, {
      ...folder,
      type: 'folder',
      children: [],
      documents: [],
    });
  }

  for (const doc of documents) {
    const docNode: DocumentNode = { type: 'document', ...doc };
    const parentFolder = doc.folderId ? folderMap.get(doc.folderId) : undefined;
    if (parentFolder) {
      parentFolder.documents.push(docNode);
    } else {
      rootNodes.push(docNode);
    }
  }

  for (const folder of folders) {
    const node = folderMap.get(folder.id)!;
    const parentFolder = folder.parentId
      ? folderMap.get(folder.parentId)
      : undefined;
    if (parentFolder) {
      parentFolder.children.push(node);
    } else {
      rootNodes.push(node);
    }
  }

  return rootNodes;
}

// ---------------------------------------------------------------------------
// FileTree
// ---------------------------------------------------------------------------

export function FileTree({ treeData, ...props }: FileTreeProps) {
  const {
    handleDragEnd,
    pendingMove,
    confirmMove,
    cancelMove,
    loading,
    error,
  } = useDragAndDrop();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  return (
    <>
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <RootDropZone>
          <SidebarMenu>
            {treeData.map((node, i) => (
              <TreeNode
                key={`${node.id}-${i}`}
                node={node}
                parentName="Root"
                {...props}
              />
            ))}
          </SidebarMenu>
        </RootDropZone>

        <DragOverlay
          dropAnimation={{
            sideEffects: defaultDropAnimationSideEffects({
              styles: {
                active: {
                  opacity: '0.5',
                },
              },
            }),
          }}
        >
          <DragPreview />
        </DragOverlay>
      </DndContext>

      <MoveConfirmationModal
        pendingMove={pendingMove}
        onClose={cancelMove}
        onConfirm={confirmMove}
        loading={loading}
      />

      {error && (
        <div className="mx-4 my-2 p-2 rounded bg-destructive/10 text-destructive text-xs border border-destructive/20">
          Failed to move item. Please try again.
        </div>
      )}
    </>
  );
}

import { useDndContext } from '@dnd-kit/core';

function DragPreview() {
  const { active } = useDndContext();
  if (!active) return null;

  const data = active.data.current;
  const Icon = data?.type === 'document' ? File : FolderIcon;

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-background border border-primary/20 rounded shadow-lg ring-1 ring-primary/5 opacity-90 backdrop-blur-sm pointer-events-none">
      <Icon className="h-4 w-4 text-primary" />
      <span className="text-sm font-medium pr-1">
        {data?.name || 'Untitled'}
      </span>
      <div className="h-4 w-4 flex items-center justify-center rounded-full bg-primary/10 border border-primary/20">
        <Plus className="h-2.5 w-2.5 text-primary" />
      </div>
    </div>
  );
}

import { Plus } from 'lucide-react';

function RootDropZone({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({
    id: 'root',
    data: { type: 'root' },
  });
  return (
    <div ref={setNodeRef} className={isOver ? 'bg-muted/40 rounded' : ''}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TreeNode
// ---------------------------------------------------------------------------

function TreeNode({ node, parentName, ...props }: TreeNodeProps) {
  if (node.type === 'document') {
    return <DocumentTreeNode node={node} parentName={parentName} {...props} />;
  }
  return <FolderTreeNode node={node} parentName={parentName} {...props} />;
}

// ---------------------------------------------------------------------------
// DocumentTreeNode
// ---------------------------------------------------------------------------

function DocumentTreeNode({
  node,
  currentDocumentId,
  onSelectDocument,
  onOpenSplitDocument,
  onDeleteDocument,
  onRename,
  parentName,
}: Omit<
  TreeNodeProps,
  'node' | 'onCreateFolder' | 'onCreateDocument' | 'onDeleteFolder'
> & {
  node: DocumentNode;
  parentName: string;
}) {
  const displayName = node.name || 'Untitled';

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: node.id,
    data: {
      type: 'document',
      name: displayName,
      parentId: node.folderId,
      parentName,
    },
  });

  const handleDelete = () => {
    if (window.confirm('Delete document?')) {
      onDeleteDocument(node.id);
    }
  };

  return (
    <SidebarMenuItem
      ref={setNodeRef}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      {...attributes}
      {...listeners}
    >
      <div className="flex items-center group/item w-full gap-1">
        <SidebarMenuButton
          className="flex-1 min-w-0 rounded"
          isActive={node.id === currentDocumentId}
          onClick={() => onSelectDocument(node.id)}
        >
          <File className="h-4 w-4" />
          <span className="truncate">{displayName}</span>
        </SidebarMenuButton>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Actions"
              className="opacity-0 group-hover/item:opacity-100 p-1 hover:bg-muted rounded text-muted-foreground transition-opacity"
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => onRename(node.id, displayName, 'document')}
            >
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onOpenSplitDocument(node.id)}>
              Split View
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={handleDelete}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </SidebarMenuItem>
  );
}

// ---------------------------------------------------------------------------
// FolderTreeNode
// ---------------------------------------------------------------------------

function FolderTreeNode({
  node,
  parentName,
  ...sharedProps
}: Omit<TreeNodeProps, 'node'> & { node: FolderNode; parentName: string }) {
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({
    id: node.id,
    data: {
      type: 'folder',
      name: node.name,
      parentId: node.parentId,
      parentName,
    },
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: node.id,
    data: {
      type: 'folder',
      name: node.name,
    },
  });

  // Merge both refs
  const setRef = (el: HTMLElement | null) => {
    setDragRef(el);
    setDropRef(el);
  };

  const handleDelete = () => {
    if (window.confirm('Delete folder and contents?')) {
      sharedProps.onDeleteFolder(node.id);
    }
  };

  return (
    <SidebarMenuItem
      ref={setRef}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      className={isOver ? 'ring-1 ring-primary rounded' : ''}
      {...listeners}
      {...attributes}
    >
      <Collapsible className="group/collapsible [&[data-state=open]>button>svg:first-child]:rotate-90 w-full">
        <div className="flex items-center group/item w-full gap-1">
          <CollapsibleTrigger asChild>
            <SidebarMenuButton className="flex-1 min-w-0 rounded">
              <ChevronRight className="transition-transform h-4 w-4" />
              <FolderIcon className="h-4 w-4" />
              <span className="truncate">{node.name}</span>
            </SidebarMenuButton>
          </CollapsibleTrigger>

          <div className="opacity-0 group-hover/item:opacity-100 flex items-center transition-opacity">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Actions"
                  className="p-1 hover:bg-muted rounded text-muted-foreground"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() =>
                    sharedProps.onRename(node.id, node.name, 'folder')
                  }
                >
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => sharedProps.onCreateDocument(node.id)}
                >
                  <File className="h-4 w-4 mr-2" />
                  New Document
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => sharedProps.onCreateFolder(node.id)}
                >
                  <FolderIcon className="h-4 w-4 mr-2" />
                  New Folder
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={handleDelete}>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <CollapsibleContent>
          <div className="mt-1 ml-3 pl-2 border-l border-border">
            <SidebarMenu>
              {node.children.map((child) => (
                <TreeNode
                  key={child.id}
                  node={child}
                  parentName={node.name}
                  {...sharedProps}
                />
              ))}
              {node.documents.map((doc) => (
                <TreeNode
                  key={doc.id}
                  node={doc}
                  parentName={node.name}
                  {...sharedProps}
                />
              ))}
            </SidebarMenu>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}
