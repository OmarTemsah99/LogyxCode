'use client';

import {
  Bookmark,
  BookmarkCheck,
  ChevronRight,
  Download,
  File,
  FolderIcon,
  GripVertical,
  MoreVertical,
  Pencil,
  Share2,
  SquareSplitHorizontal,
  Trash2,
  FilePlus,
  FolderPlus,
  FileDown,
} from 'lucide-react';
import * as React from 'react';
import { AttachmentTypeIcon } from '@/components/AttachmentPreviewContent';
import {
  formatAttachmentDisplayName,
  getAttachmentKind,
} from '@/lib/attachment-types';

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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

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
import { MoveConfirmationModal } from '../move-confirmation-modal';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type RenameTargetType = 'project' | 'folder' | 'document' | 'attachment';

export interface DocumentNode {
  type: 'document';
  id: string;
  name?: string | null;
  authorId?: string | null;
  rawContent?: string | null;
  folderId?: string | null;
  isPublic?: boolean | null;
  shareToken?: string | null;
}

export interface AttachmentNode {
  type: 'attachment';
  id: string; // Upload ID
  name: string; // original filename
  url: string;
  mimeType: string;
  size: number;
  folderId?: string | null;
}

export interface FolderNode {
  type: 'folder';
  id: string;
  name: string;
  authorId?: string | null;
  parentId?: string | null;
  children: FolderNode[];
  documents: DocumentNode[];
  attachments: AttachmentNode[];
}

export interface FileTreeProps {
  treeData: (FolderNode | DocumentNode | AttachmentNode)[];
  currentDocumentId: string | null;
  openFolderIds?: Set<string>;
  onSetFolderOpen?: (folderId: string, open: boolean) => void;
  onSelectDocument: (id: string) => void;
  onOpenSplitDocument: (id: string) => void;
  onCreateFolder: (parentId: string) => void;
  onCreateDocument: (folderId: string) => void;
  onDeleteFolder: (id: string, name: string) => void;
  onDeleteDocument: (id: string, name: string) => void;
  onRename: (id: string, name: string, type: RenameTargetType) => void;
  onExportShare: (id: string, name: string) => void;
  onToggleBookmark: (id: string) => void;
  bookmarkedIds: Set<string>;
  onSelectAttachment?: (id: string) => void;
  onOpenSplitAttachment?: (id: string) => void;
  onDeleteAttachment?: (id: string, name: string) => void;
  onRenameAttachment?: (id: string, name: string) => void;
  onDropFiles?: (files: File[], parentId?: string) => void;
  onImportMarkdown?: (parentId?: string) => void;
  activeAttachmentId?: string | null;
  splitDocumentId?: string | null;
  splitAttachmentId?: string | null;
  onSelectFolder?: (id: string | null) => void;
  selectedFolderId?: string | null;
  editingId: string | null;
  creatingType: 'project' | 'folder' | 'document' | null;
  creatingParentId?: string;
  onConfirmCreate: (name: string) => void;
  onConfirmRename: (newName: string) => void;
  onCancelEdit: () => void;
  canEditContent?: boolean;
  canDeleteItem?: (authorId?: string | null) => boolean;
}

interface TreeNodeProps extends Omit<FileTreeProps, 'treeData'> {
  node: FolderNode | DocumentNode | AttachmentNode;
  parentName: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * buildFolderTree transforms flat lists of folders, documents, and
 * attachments from GraphQL into a nested hierarchical structure for
 * the sidebar's tree view.
 */
export function buildFolderTree(
  folders: Array<{
    id: string;
    name: string;
    authorId?: string | null;
    parentId?: string | null;
  }>,
  documents: Array<{
    id: string;
    name?: string | null;
    authorId?: string | null;
    rawContent?: string | null;
    folderId?: string | null;
    isPublic?: boolean | null;
    shareToken?: string | null;
  }>,
  attachments: Array<{
    id: string;
    filename: string;
    url: string;
    mimeType: string;
    size: number;
    folderId?: string | null;
  }> = [],
): (FolderNode | DocumentNode | AttachmentNode)[] {
  const rootNodes: (FolderNode | DocumentNode | AttachmentNode)[] = [];
  const folderMap = new Map<string, FolderNode>();

  for (const folder of folders) {
    folderMap.set(folder.id, {
      ...folder,
      type: 'folder',
      children: [],
      documents: [],
      attachments: [],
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

  // Attachments mapping
  for (const att of attachments) {
    const attNode: AttachmentNode = {
      type: 'attachment',
      id: att.id,
      name: att.filename,
      url: att.url,
      mimeType: att.mimeType,
      size: att.size,
      folderId: att.folderId ?? null,
    };
    const parentFolder = att.folderId ? folderMap.get(att.folderId) : undefined;
    if (parentFolder) {
      parentFolder.attachments.push(attNode);
    } else {
      rootNodes.push(attNode);
    }
  }

  return rootNodes;
}

/**
 * Finds the path of folder IDs that contain the given document ID.
 */
function findFolderParentPath(
  nodes: (FolderNode | DocumentNode | AttachmentNode)[],
  targetDocId: string,
  currentPath: string[] = [],
): string[] | null {
  for (const node of nodes) {
    if (node.type === 'document' || node.type === 'attachment') {
      if (node.id === targetDocId) {
        return currentPath;
      }
    } else if (node.type === 'folder') {
      // Search in children, documents, and attachments of this folder
      const newPath = [...currentPath, node.id];
      const result = findFolderParentPath(
        [...node.children, ...node.documents, ...node.attachments],
        targetDocId,
        newPath,
      );
      if (result) return result;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// FileTree
// ---------------------------------------------------------------------------

export function FileTree({ treeData, ...props }: FileTreeProps) {
  const [internalOpenFolderIds, setInternalOpenFolderIds] = React.useState<
    Set<string>
  >(() => new Set());

  const openFolderIds = props.openFolderIds ?? internalOpenFolderIds;
  const fallbackSetFolderOpen = React.useCallback(
    (folderId: string, open: boolean) => {
      setInternalOpenFolderIds((prev) => {
        const next = new Set(prev);
        if (open) {
          next.add(folderId);
        } else {
          next.delete(folderId);
        }
        return next;
      });
    },
    [],
  );
  const onSetFolderOpen = props.onSetFolderOpen ?? fallbackSetFolderOpen;

  const {
    handleDragEnd,
    pendingMove,
    confirmMove,
    cancelMove,
    loading,
    error,
  } = useDragAndDrop({
    onMoveSuccess: (move) => {
      if (move.newParentId) {
        onSetFolderOpen(move.newParentId, true);
      }
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  const lastActiveDocRef = React.useRef<string | null>(null);

  // Auto-expand parent folders of active document when active document changes or on mount
  React.useEffect(() => {
    const docId = props.currentDocumentId;
    if (docId && docId !== lastActiveDocRef.current) {
      lastActiveDocRef.current = docId;
      const path = findFolderParentPath(treeData, docId);
      if (path && path.length > 0) {
        for (const folderId of path) {
          onSetFolderOpen(folderId, true);
        }
      }
    }
  }, [treeData, props.currentDocumentId, onSetFolderOpen]);

  // If a folder or doc is being created inside a folder, auto-expand that folder
  React.useEffect(() => {
    if (props.creatingParentId) {
      onSetFolderOpen(props.creatingParentId, true);
    }
  }, [props.creatingParentId, onSetFolderOpen]);

  const rootCreateInputRef = React.useRef<HTMLInputElement>(null);
  const mountTimeRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (
      !props.creatingParentId &&
      (props.creatingType === 'folder' || props.creatingType === 'document')
    ) {
      mountTimeRef.current = Date.now();
      rootCreateInputRef.current?.focus();
    }
  }, [props.creatingParentId, props.creatingType]);

  return (
    <>
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <RootDropZone
          onDropFiles={
            props.canEditContent !== false ? props.onDropFiles : undefined
          }
        >
          <SidebarMenu>
            {!props.creatingParentId &&
              (props.creatingType === 'folder' ||
                props.creatingType === 'document') && (
                <SidebarMenuItem>
                  <div className="flex items-center gap-2 px-2 py-1.5 w-full">
                    {props.creatingType === 'folder' ? (
                      <FolderIcon className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <File className="h-4 w-4 text-primary shrink-0" />
                    )}
                    <Input
                      ref={rootCreateInputRef}
                      placeholder={
                        props.creatingType === 'folder'
                          ? 'Folder name...'
                          : 'Document name...'
                      }
                      className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
                      onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter')
                          props.onConfirmCreate(e.currentTarget.value);
                        if (e.key === 'Escape') props.onCancelEdit();
                      }}
                      onBlur={(e) => {
                        const isPremature =
                          Date.now() - mountTimeRef.current < 500;
                        if (e.target.value.trim()) {
                          props.onConfirmCreate(e.target.value);
                        } else if (!isPremature) {
                          setTimeout(() => {
                            if (document.activeElement !== e.target) {
                              props.onCancelEdit();
                            }
                          }, 100);
                        }
                      }}
                    />
                  </div>
                </SidebarMenuItem>
              )}
            {treeData.map((node) => (
              <TreeNode
                key={node.id}
                node={node}
                parentName="Root"
                openFolderIds={openFolderIds}
                onSetFolderOpen={onSetFolderOpen}
                onSelectFolder={props.onSelectFolder}
                selectedFolderId={props.selectedFolderId}
                activeAttachmentId={props.activeAttachmentId}
                splitDocumentId={props.splitDocumentId}
                splitAttachmentId={props.splitAttachmentId}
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
import { Input } from '../ui/input';

function hasFilesTransfer(dataTransfer: DataTransfer | null): boolean {
  return Array.from(dataTransfer?.types ?? []).includes('Files');
}

function RootDropZone({
  children,
  onDropFiles,
}: {
  children: React.ReactNode;
  onDropFiles?: (files: File[]) => void;
}) {
  const { setNodeRef, isOver: isDndOver } = useDroppable({
    id: 'root',
    data: { type: 'root' },
  });

  const [isNativeOver, setIsNativeOver] = React.useState(false);
  const dragCounter = React.useRef(0);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsNativeOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (onDropFiles) onDropFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (hasFilesTransfer(e.dataTransfer)) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (hasFilesTransfer(e.dataTransfer)) {
      dragCounter.current += 1;
      setIsNativeOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) {
      setIsNativeOver(false);
    }
  };

  const isOver = isDndOver || isNativeOver;

  return (
    <div
      ref={setNodeRef}
      onDropCapture={() => {
        dragCounter.current = 0;
        setIsNativeOver(false);
      }}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      className={`min-h-75 h-full flex-1 flex flex-col relative rounded-md transition-all duration-200 ${
        isOver
          ? 'bg-primary/5 ring-2 ring-primary border-primary border-dashed'
          : ''
      }`}
    >
      {isNativeOver && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm border-2 border-primary border-dashed rounded-lg">
          <p className="text-primary font-medium pointer-events-none px-4 py-2 bg-background border rounded-lg shadow-sm">
            Drop files to upload
          </p>
        </div>
      )}
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TreeNode
// ---------------------------------------------------------------------------

function TreeNode({
  node,
  parentName,
  openFolderIds,
  onSetFolderOpen,
  onSelectFolder,
  selectedFolderId,
  activeAttachmentId,
  splitDocumentId,
  splitAttachmentId,
  ...props
}: TreeNodeProps & {
  openFolderIds: Set<string>;
  onSetFolderOpen: (folderId: string, open: boolean) => void;
}) {
  if (node.type === 'document') {
    return (
      <DocumentTreeNode
        node={node}
        parentName={parentName}
        isActive={
          node.id === props.currentDocumentId || node.id === splitDocumentId
        }
        {...props}
      />
    );
  }
  if (node.type === 'attachment') {
    return (
      <AttachmentTreeNode
        node={node}
        parentName={parentName}
        onSelectAttachment={props.onSelectAttachment}
        onOpenSplitAttachment={props.onOpenSplitAttachment}
        onDeleteAttachment={
          props.canEditContent !== false ? props.onDeleteAttachment : undefined
        }
        onRenameAttachment={
          props.canEditContent !== false ? props.onRenameAttachment : undefined
        }
        isActive={
          node.id === activeAttachmentId || node.id === splitAttachmentId
        }
      />
    );
  }
  return (
    <FolderTreeNode
      node={node}
      parentName={parentName}
      openFolderIds={openFolderIds}
      onSetFolderOpen={onSetFolderOpen}
      onSelectFolder={onSelectFolder}
      selectedFolderId={selectedFolderId}
      activeAttachmentId={activeAttachmentId}
      splitDocumentId={splitDocumentId}
      splitAttachmentId={splitAttachmentId}
      {...props}
    />
  );
}

// ---------------------------------------------------------------------------
// AttachmentTreeNode
// ---------------------------------------------------------------------------

function AttachmentTreeNode({
  node,
  parentName,
  onSelectAttachment,
  onOpenSplitAttachment,
  onDeleteAttachment,
  onRenameAttachment,
  isActive,
}: {
  node: AttachmentNode;
  parentName: string;
  onSelectAttachment?: (id: string) => void;
  onOpenSplitAttachment?: (id: string) => void;
  onDeleteAttachment?: (id: string, name: string) => void;
  onRenameAttachment?: (id: string, name: string) => void;
  isActive?: boolean;
}) {
  const displayName = node.name || 'Attachment';
  const kind = getAttachmentKind(node.mimeType, displayName);
  const label = formatAttachmentDisplayName(displayName, kind);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: node.id,
    data: {
      type: 'attachment',
      name: displayName,
      parentId: node.folderId ?? null,
      parentName,
    },
  });

  return (
    <SidebarMenuItem ref={setNodeRef} style={{ opacity: isDragging ? 0.4 : 1 }}>
      <div
        className={cn(
          'group/item relative flex w-full items-center overflow-hidden rounded-md transition-colors',
          isActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
            : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        )}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0.5 top-1/2 z-10 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary"
          />
        )}
        <button
          type="button"
          aria-label={`Drag ${displayName}`}
          className="ml-0.5 flex h-6 w-3.5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/60 opacity-100 transition-opacity hover:text-foreground focus-visible:opacity-100 active:cursor-grabbing sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3 w-3" aria-hidden="true" />
        </button>
        <SidebarMenuButton
          className="flex-1 min-w-0 rounded-md bg-transparent pl-1 pr-1 hover:bg-transparent active:bg-transparent data-[active=true]:bg-transparent data-[active=true]:text-inherit"
          isActive={isActive}
          onClick={() => {
            if (onSelectAttachment) onSelectAttachment(node.id);
          }}
        >
          <AttachmentTypeIcon kind={kind} className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </SidebarMenuButton>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Actions for ${displayName}`}
                  className="mr-0.5 h-6 w-6 shrink-0 rounded text-muted-foreground opacity-100 transition-opacity hover:bg-background/50 hover:text-foreground sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100"
                >
                  <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={6}>
              Actions
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            {onRenameAttachment && (
              <DropdownMenuItem
                onClick={() => onRenameAttachment(node.id, displayName)}
              >
                <Pencil className="h-4 w-4 mr-2" aria-hidden="true" />
                Rename
              </DropdownMenuItem>
            )}
            {onOpenSplitAttachment && (
              <DropdownMenuItem onClick={() => onOpenSplitAttachment(node.id)}>
                <SquareSplitHorizontal
                  className="h-4 w-4 mr-2"
                  aria-hidden="true"
                />
                Split View
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => window.open(node.url, '_blank')}>
              <Download className="h-4 w-4 mr-2" aria-hidden="true" />
              Download
            </DropdownMenuItem>
            {onDeleteAttachment && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onDeleteAttachment(node.id, displayName)}
                >
                  <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </SidebarMenuItem>
  );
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
  onExportShare,
  parentName,
  onToggleBookmark,
  bookmarkedIds,
  editingId,
  onConfirmRename,
  onCancelEdit,
  canEditContent = true,
  canDeleteItem,
  isActive: propIsActive,
}: Omit<
  TreeNodeProps,
  'node' | 'onCreateFolder' | 'onCreateDocument' | 'onDeleteFolder'
> & {
  node: DocumentNode;
  parentName: string;
  isActive?: boolean;
}) {
  const displayName = node.name || 'Untitled';
  const canDelete = canDeleteItem
    ? canDeleteItem(node.authorId)
    : canEditContent;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: node.id,
    disabled: !canEditContent,
    data: {
      type: 'document',
      name: displayName,
      parentId: node.folderId,
      parentName,
    },
  });

  const isActive = propIsActive ?? node.id === currentDocumentId;
  const itemRef = React.useRef<HTMLLIElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const mountTimeRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (isActive) {
      itemRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [isActive]);

  React.useEffect(() => {
    if (editingId === node.id) {
      mountTimeRef.current = Date.now();
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingId, node.id]);

  const handleDelete = () => {
    onDeleteDocument(node.id, displayName);
  };

  const isEditing = node.id === editingId;

  if (isEditing) {
    return (
      <SidebarMenuItem ref={itemRef}>
        <div className="flex items-center gap-2 px-2 py-1.5 w-full">
          <File className="h-4 w-4 text-primary shrink-0" />
          <Input
            ref={inputRef}
            defaultValue={displayName === 'Untitled' ? '' : displayName}
            className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
            onKeyDown={(e) => {
              if (e.key === 'Enter') onConfirmRename(e.currentTarget.value);
              if (e.key === 'Escape') onCancelEdit();
            }}
            onBlur={(e) => {
              const isPremature = Date.now() - mountTimeRef.current < 500;
              if (e.target.value.trim() && e.target.value !== displayName) {
                onConfirmRename(e.target.value);
              } else if (!isPremature) {
                setTimeout(() => {
                  if (document.activeElement !== e.target) {
                    onCancelEdit();
                  }
                }, 100);
              }
            }}
          />
        </div>
      </SidebarMenuItem>
    );
  }

  const docSlug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return (
    <SidebarMenuItem
      ref={(el) => {
        setNodeRef(el);
        if (el) itemRef.current = el as HTMLLIElement;
      }}
      style={{ opacity: isDragging ? 0.4 : 1 }}
    >
      <div
        className={cn(
          'group/item relative flex w-full items-center overflow-hidden rounded-md transition-colors',
          isActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
            : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        )}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0.5 top-1/2 z-10 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary"
          />
        )}
        {canEditContent && (
          <button
            type="button"
            aria-label={`Drag ${displayName}`}
            className="ml-0.5 flex h-6 w-3.5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/60 opacity-100 transition-opacity hover:text-foreground focus-visible:opacity-100 active:cursor-grabbing sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
        <SidebarMenuButton
          data-testid={`tree-doc-${docSlug}`}
          className="flex-1 min-w-0 rounded-md bg-transparent pl-1 pr-1 hover:bg-transparent active:bg-transparent data-[active=true]:bg-transparent data-[active=true]:text-inherit"
          isActive={isActive}
          onClick={() => onSelectDocument(node.id)}
        >
          <File className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate flex-1">{displayName}</span>
        </SidebarMenuButton>

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  data-testid={`tree-doc-actions-${docSlug}`}
                  aria-label={`Actions for ${displayName}`}
                  className="mr-0.5 h-6 w-6 shrink-0 rounded text-muted-foreground opacity-100 transition-opacity hover:bg-background/50 hover:text-foreground sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100"
                >
                  <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={6}>
              Actions
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            {canEditContent && (
              <DropdownMenuItem
                onClick={() => onRename(node.id, displayName, 'document')}
              >
                <Pencil className="h-4 w-4 mr-2" aria-hidden="true" />
                Rename
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              data-testid={`tree-split-doc-${docSlug}`}
              onClick={() => onOpenSplitDocument(node.id)}
            >
              <SquareSplitHorizontal
                className="h-4 w-4 mr-2"
                aria-hidden="true"
              />
              Split View
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onExportShare(node.id, displayName)}
            >
              <Share2 className="h-4 w-4 mr-2" aria-hidden="true" />
              Share &amp; Export
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onToggleBookmark(node.id)}>
              {bookmarkedIds.has(node.id) ? (
                <>
                  <BookmarkCheck
                    className="h-4 w-4 mr-2 text-amber-500"
                    aria-hidden="true"
                  />{' '}
                  Remove Bookmark
                </>
              ) : (
                <>
                  <Bookmark className="h-4 w-4 mr-2" aria-hidden="true" />{' '}
                  Bookmark
                </>
              )}
            </DropdownMenuItem>
            {canEditContent && (
              <>
                <DropdownMenuSeparator />
                {canDelete ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={handleDelete}
                  >
                    <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        tabIndex={0}
                        className="block w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <DropdownMenuItem variant="destructive" disabled>
                          <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                          Delete
                        </DropdownMenuItem>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="left" sideOffset={6}>
                      Only the document author or workspace admins can delete
                      this document
                    </TooltipContent>
                  </Tooltip>
                )}
              </>
            )}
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
  openFolderIds,
  onSetFolderOpen,
  onSelectFolder,
  selectedFolderId,
  activeAttachmentId,
  splitDocumentId,
  splitAttachmentId,
  ...sharedProps
}: Omit<TreeNodeProps, 'node'> & {
  node: FolderNode;
  parentName: string;
  openFolderIds: Set<string>;
  onSetFolderOpen: (folderId: string, open: boolean) => void;
  onSelectFolder?: (id: string | null) => void;
  selectedFolderId?: string | null;
  activeAttachmentId?: string | null;
  splitDocumentId?: string | null;
  splitAttachmentId?: string | null;
}) {
  const canEditContent = sharedProps.canEditContent !== false;
  const canDelete = sharedProps.canDeleteItem
    ? sharedProps.canDeleteItem(node.authorId)
    : canEditContent;

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({
    id: node.id,
    disabled: !canEditContent,
    data: {
      type: 'folder',
      name: node.name,
      parentId: node.parentId,
      parentName,
    },
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: node.id,
    disabled: !canEditContent,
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
    sharedProps.onDeleteFolder(node.id, node.name);
  };

  const isCreating = sharedProps.creatingParentId === node.id;
  const isOpen = openFolderIds.has(node.id) || isCreating;

  const renameInputRef = React.useRef<HTMLInputElement>(null);
  const createInputRef = React.useRef<HTMLInputElement>(null);
  const mountTimeRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (sharedProps.editingId === node.id) {
      mountTimeRef.current = Date.now();
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [sharedProps.editingId, node.id]);

  const isEditing = node.id === sharedProps.editingId;

  React.useEffect(() => {
    if (isCreating && isOpen) {
      mountTimeRef.current = Date.now();
      // Wait for the collapsible animation to finish before focusing.
      // The folder may have just been opened, so we need to wait for the
      // CollapsibleContent to finish animating and mount the input.
      const timer = setTimeout(() => {
        createInputRef.current?.focus();
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isCreating, isOpen, node.id]);

  if (isEditing) {
    return (
      <SidebarMenuItem ref={setRef}>
        <div className="flex items-center gap-2 px-2 py-1.5 w-full">
          <FolderIcon className="h-4 w-4 text-primary shrink-0" />
          <Input
            ref={renameInputRef}
            defaultValue={node.name}
            className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
            onKeyDown={(e) => {
              if (e.key === 'Enter')
                sharedProps.onConfirmRename(e.currentTarget.value);
              if (e.key === 'Escape') sharedProps.onCancelEdit();
            }}
            onBlur={(e) => {
              if (e.target.value.trim() && e.target.value !== node.name) {
                sharedProps.onConfirmRename(e.target.value);
              } else {
                setTimeout(() => {
                  if (document.activeElement !== e.target) {
                    sharedProps.onCancelEdit();
                  }
                }, 100);
              }
            }}
          />
        </div>
      </SidebarMenuItem>
    );
  }

  const isFolderActive = node.id === selectedFolderId;

  return (
    <SidebarMenuItem
      ref={setRef}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      className={isOver ? 'ring-1 ring-primary rounded-md' : ''}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          if (sharedProps.onDropFiles)
            sharedProps.onDropFiles(Array.from(e.dataTransfer.files), node.id);
        }
      }}
      onDragOver={(e) => {
        if (hasFilesTransfer(e.dataTransfer)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
    >
      <Collapsible
        open={isOpen}
        onOpenChange={(open) => onSetFolderOpen(node.id, open)}
        className="group/collapsible w-full"
      >
        <div
          className={cn(
            'group/item relative flex w-full items-center overflow-hidden rounded-md transition-colors',
            isFolderActive
              ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
              : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
          )}
        >
          {isFolderActive && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0.5 top-1/2 z-10 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary"
            />
          )}
          {canEditContent && (
            <button
              type="button"
              aria-label={`Drag ${node.name}`}
              className="ml-0.5 flex h-6 w-3.5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/60 opacity-100 transition-opacity hover:text-foreground focus-visible:opacity-100 active:cursor-grabbing sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          <CollapsibleTrigger asChild>
            <SidebarMenuButton
              data-testid={`tree-folder-${node.name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')}`}
              className="flex-1 min-w-0 rounded-md bg-transparent pl-1 pr-1 hover:bg-transparent active:bg-transparent data-[active=true]:bg-transparent data-[active=true]:text-inherit"
              isActive={isFolderActive}
              onClick={() => {
                // If clicking the folder text/icon, select it.
                // CollapsibleTrigger will handle the expand/collapse.
                if (onSelectFolder) onSelectFolder(node.id);
              }}
            >
              <ChevronRight
                className="transition-transform h-4 w-4 shrink-0 group-data-[state=open]/collapsible:rotate-90"
                aria-hidden="true"
              />
              <FolderIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{node.name}</span>
            </SidebarMenuButton>
          </CollapsibleTrigger>

          {canEditContent && (
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Actions for ${node.name}`}
                      className="mr-0.5 h-6 w-6 shrink-0 rounded text-muted-foreground opacity-100 transition-opacity hover:bg-background/50 hover:text-foreground sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100"
                    >
                      <MoreVertical
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>
                  Actions
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent
                align="end"
                onCloseAutoFocus={(e) => e.preventDefault()}
              >
                <DropdownMenuItem
                  onClick={() =>
                    sharedProps.onRename(node.id, node.name, 'folder')
                  }
                >
                  <Pencil className="h-4 w-4 mr-2" aria-hidden="true" />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => sharedProps.onCreateDocument(node.id)}
                >
                  <FilePlus className="h-4 w-4 mr-2" aria-hidden="true" />
                  New Document
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => sharedProps.onCreateFolder(node.id)}
                >
                  <FolderPlus className="h-4 w-4 mr-2" aria-hidden="true" />
                  New Folder
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => sharedProps.onImportMarkdown?.(node.id)}
                >
                  <FileDown className="h-4 w-4 mr-2" aria-hidden="true" />
                  Import Markdown
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {canDelete ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={handleDelete}
                  >
                    <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        tabIndex={0}
                        className="block w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <DropdownMenuItem variant="destructive" disabled>
                          <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                          Delete
                        </DropdownMenuItem>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="left" sideOffset={6}>
                      Only the folder author or workspace admins can delete this
                      folder
                    </TooltipContent>
                  </Tooltip>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <CollapsibleContent>
          <div className="mt-1 ml-3 pl-2 border-l border-border">
            <SidebarMenu>
              {sharedProps.creatingParentId === node.id &&
                (sharedProps.creatingType === 'folder' ||
                  sharedProps.creatingType === 'document') && (
                  <SidebarMenuItem>
                    <div className="flex items-center gap-2 px-2 py-1.5 w-full">
                      {sharedProps.creatingType === 'folder' ? (
                        <FolderIcon className="h-4 w-4 text-primary shrink-0" />
                      ) : (
                        <File className="h-4 w-4 text-primary shrink-0" />
                      )}
                      <Input
                        ref={createInputRef}
                        autoFocus
                        placeholder={
                          sharedProps.creatingType === 'folder'
                            ? 'Folder name...'
                            : 'Document name...'
                        }
                        className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
                        onFocus={(e) => e.target.select()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter')
                            sharedProps.onConfirmCreate(e.currentTarget.value);
                          if (e.key === 'Escape') sharedProps.onCancelEdit();
                        }}
                        onBlur={(e) => {
                          const isPremature =
                            Date.now() - mountTimeRef.current < 500;
                          // Only cancel if there's no text. If there is text, we confirm.
                          // We also add a small check to ensure we don't blur immediately on mount
                          if (e.target.value.trim()) {
                            sharedProps.onConfirmCreate(e.target.value);
                          } else if (!isPremature) {
                            // Delay the cancellation slightly to avoid race conditions with focus-stealing
                            setTimeout(() => {
                              if (document.activeElement !== e.target) {
                                sharedProps.onCancelEdit();
                              }
                            }, 100);
                          }
                        }}
                      />
                    </div>
                  </SidebarMenuItem>
                )}
              {node.children.map((child) => (
                <TreeNode
                  key={child.id}
                  node={child}
                  parentName={node.name}
                  openFolderIds={openFolderIds}
                  onSetFolderOpen={onSetFolderOpen}
                  onSelectFolder={onSelectFolder}
                  selectedFolderId={selectedFolderId}
                  activeAttachmentId={activeAttachmentId}
                  splitDocumentId={splitDocumentId}
                  splitAttachmentId={splitAttachmentId}
                  {...sharedProps}
                />
              ))}
              {node.documents.map((doc) => (
                <TreeNode
                  key={doc.id}
                  node={doc}
                  parentName={node.name}
                  openFolderIds={openFolderIds}
                  onSetFolderOpen={onSetFolderOpen}
                  onSelectFolder={onSelectFolder}
                  selectedFolderId={selectedFolderId}
                  activeAttachmentId={activeAttachmentId}
                  splitDocumentId={splitDocumentId}
                  splitAttachmentId={splitAttachmentId}
                  {...sharedProps}
                />
              ))}
              {node.attachments.map((att) => (
                <TreeNode
                  key={att.id}
                  node={att}
                  parentName={node.name}
                  openFolderIds={openFolderIds}
                  onSetFolderOpen={onSetFolderOpen}
                  onSelectFolder={onSelectFolder}
                  selectedFolderId={selectedFolderId}
                  activeAttachmentId={activeAttachmentId}
                  splitDocumentId={splitDocumentId}
                  splitAttachmentId={splitAttachmentId}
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
