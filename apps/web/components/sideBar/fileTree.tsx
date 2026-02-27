'use client';

import * as React from 'react';
import { ChevronRight, File, FolderIcon, MoreVertical } from 'lucide-react';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

import {
  DndContext,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useDragAndDrop } from '@/hooks/useDragAndDrop';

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
  const { handleDragEnd } = useDragAndDrop();
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }, // prevents accidental drags on clicks
    }),
  );

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      {/* make the root a drop zone for moving items out of folders */}
      <RootDropZone>
        <SidebarMenu>
          {treeData.map((node, i) => (
            <TreeNode key={`${node.id}-${i}`} node={node} {...props} />
          ))}
        </SidebarMenu>
      </RootDropZone>
    </DndContext>
  );
}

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

function TreeNode({ node, ...props }: TreeNodeProps) {
  if (node.type === 'document') {
    return <DocumentTreeNode node={node} {...props} />;
  }
  return <FolderTreeNode node={node} {...props} />;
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
}: Omit<
  TreeNodeProps,
  'node' | 'onCreateFolder' | 'onCreateDocument' | 'onDeleteFolder'
> & {
  node: DocumentNode;
}) {
  const displayName = node.name || 'Untitled';

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: node.id,
    data: { type: 'document' },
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
  ...sharedProps
}: Omit<TreeNodeProps, 'node'> & { node: FolderNode }) {
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({
    id: node.id,
    data: { type: 'folder' },
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: node.id,
    data: { type: 'folder' },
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
                <TreeNode key={child.id} node={child} {...sharedProps} />
              ))}
              {node.documents.map((doc) => (
                <TreeNode key={doc.id} node={doc} {...sharedProps} />
              ))}
            </SidebarMenu>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}
