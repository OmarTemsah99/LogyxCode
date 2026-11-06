'use client';

import { useState, useEffect, RefObject, ComponentType } from 'react';
import {
  LayoutGrid,
  MoreVertical,
  Pencil,
  FilePlus,
  FolderPlus,
  FileDown,
  Trash2,
  Grid2X2Plus,
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useSettingsStore } from '@/store/useSettingsStore';

import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Input } from '../ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  name: string;
  documentCount: number;
  /** Additional fields from GraphQL that are not explicitly used by this component */
  [key: string]: unknown;
}

interface ProjectsSectionProps {
  projects: Project[];
  currentProjectId: string | null;
  projectsLoading: boolean;
  workspaceLoading: boolean;
  creatingState: {
    type: 'project' | 'folder' | 'document';
    parentId?: string;
  } | null;
  editingState: { id: string; type: string } | null;
  mountTime: number;
  workspaceId: string | null;
  userId: string | null;
  projectCreateInputRef: RefObject<HTMLInputElement | null>;
  projectRenameInputRef: RefObject<HTMLInputElement | null>;
  onSelectProject: (id: string) => void;
  onOpenCreateModal: (
    type: 'project' | 'folder' | 'document',
    parentId?: string,
  ) => void;
  onOpenRenameModal: (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => void;
  onOpenDeleteModal: (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => void;
  onRename: (newName: string) => void;
  onCreate: (name: string) => void;
  onCancelEdit: () => void;
  onImportMarkdown: (parentId?: string) => void;
  onReorder: (projectIds: string[]) => void;
  SidebarSkeleton: ComponentType;
  canManageProjects?: boolean;
  canEditContent?: boolean;
}

// ---------------------------------------------------------------------------
// SortableItem
// ---------------------------------------------------------------------------

function SortableProjectItem({
  project,
  currentProjectId,
  editingState,
  projectRenameInputRef,
  onSelectProject,
  onOpenRenameModal,
  onOpenCreateModal,
  onOpenDeleteModal,
  onRename,
  onCancelEdit,
  onImportMarkdown,
  mountTime,
  canManageProjects = true,
  canEditContent = true,
}: {
  project: Project;
  currentProjectId: string | null;
  editingState: { id: string; type: string } | null;
  projectRenameInputRef: RefObject<HTMLInputElement | null>;
  onSelectProject: (id: string) => void;
  onOpenRenameModal: (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => void;
  onOpenCreateModal: (
    type: 'project' | 'folder' | 'document',
    parentId?: string,
  ) => void;
  onOpenDeleteModal: (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => void;
  onRename: (newName: string) => void;
  onCancelEdit: () => void;
  onImportMarkdown: (parentId?: string) => void;
  mountTime: number;
  canManageProjects?: boolean;
  canEditContent?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: project.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 1,
  };

  return (
    <SidebarMenuItem ref={setNodeRef} style={style}>
      <div className="flex items-center group/item w-full gap-2">
        {editingState?.id === project.id ? (
          <div className="flex items-center flex-1 gap-2 px-2 py-1.5 ml-6">
            <LayoutGrid className="h-4 w-4 text-primary" />
            <Input
              ref={projectRenameInputRef}
              defaultValue={project.name}
              className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRename(e.currentTarget.value);
                if (e.key === 'Escape') onCancelEdit();
              }}
              onBlur={(e) => {
                const isPremature = Date.now() - mountTime < 500;
                if (e.target.value.trim() && e.target.value !== project.name) {
                  onRename(e.target.value);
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
        ) : (
          <SidebarMenuButton
            isActive={currentProjectId === project.id}
            className="flex-1 rounded relative group/btn cursor-grab active:cursor-grabbing"
            onClick={() => onSelectProject(project.id)}
            {...attributes}
            {...listeners}
          >
            <LayoutGrid className="h-4 w-4" />
            <span className="truncate flex-1">{project.name}</span>
            {project.documentCount > 0 && (
              <Badge
                variant="secondary"
                className="h-5 px-1.5 text-[10px] font-bold bg-muted/60 text-muted-foreground group-hover/btn:bg-primary group-hover/btn:text-primary-foreground transition-colors"
              >
                {project.documentCount}
              </Badge>
            )}
            {currentProjectId === project.id && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
            )}
          </SidebarMenuButton>
        )}

        {(!editingState || editingState.id !== project.id) &&
        (canManageProjects || canEditContent) ? (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="More project actions"
                    className="opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 rounded"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>Actions</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end">
              {canManageProjects && (
                <DropdownMenuItem
                  onClick={() =>
                    onOpenRenameModal(project.id, project.name, 'project')
                  }
                >
                  <Pencil className="h-4 w-4 mr-2" />
                  Rename
                </DropdownMenuItem>
              )}
              {canEditContent && (
                <>
                  <DropdownMenuItem onClick={() => onOpenCreateModal('document')}>
                    <FilePlus className="h-4 w-4 mr-2" />
                    Add New Doc
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onOpenCreateModal('folder')}>
                    <FolderPlus className="h-4 w-4 mr-2" />
                    Add New Folder
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onImportMarkdown()}>
                    <FileDown className="h-4 w-4 mr-2" />
                    Import Markdown
                  </DropdownMenuItem>
                </>
              )}
              {canManageProjects && (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() =>
                    onOpenDeleteModal(project.id, project.name, 'project')
                  }
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </SidebarMenuItem>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------
export function ProjectsSection({
  projects,
  currentProjectId,
  projectsLoading,
  workspaceLoading,
  creatingState,
  editingState,
  mountTime,
  projectCreateInputRef,
  projectRenameInputRef,
  onSelectProject,
  onOpenCreateModal,
  onOpenRenameModal,
  onOpenDeleteModal,
  onRename,
  onCreate,
  onCancelEdit,
  onImportMarkdown,
  onReorder,
  SidebarSkeleton,
  canManageProjects = true,
  canEditContent = true,
}: ProjectsSectionProps) {
  const projectOrder = useSettingsStore((s) => s.settings.projectOrder);
  const [localProjects, setLocalProjects] = useState<Project[]>(projects);

  const workspaceId = projects[0]?.organizationId as string | undefined;

  useEffect(() => {
    if (workspaceId) {
      const orderIds = projectOrder?.[workspaceId];
      if (orderIds) {
        const sorted = [...projects].sort((a, b) => {
          const indexA = orderIds.indexOf(a.id);
          const indexB = orderIds.indexOf(b.id);
          if (indexA === -1 && indexB === -1) return 0;
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
        });
        setLocalProjects(sorted);
        return;
      }
    }
    setLocalProjects(projects);
  }, [projects, workspaceId, projectOrder]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = localProjects.findIndex((p) => p.id === active.id);
      const newIndex = localProjects.findIndex((p) => p.id === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        setLocalProjects((prev) => arrayMove(prev, oldIndex, newIndex));
      }
    }
  };

  const handleDragEnd = () => {
    const currentOrderIds = projects.map((p) => p.id);
    const localOrderIds = localProjects.map((p) => p.id);

    const hasOrderChanged =
      JSON.stringify(currentOrderIds) !== JSON.stringify(localOrderIds);

    if (hasOrderChanged) {
      onReorder(localOrderIds);
    }
  };

  return (
    <SidebarGroup className="gap-2">
      <div className="flex items-center justify-between">
        <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Projects
        </SidebarGroupLabel>
        {canManageProjects && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant="light"
                aria-label="New Project"
                className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCreateModal('project');
                }}
              >
                <Grid2X2Plus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>New Project</TooltipContent>
          </Tooltip>
        )}
      </div>

      <SidebarGroupContent>
        <SidebarMenu className="gap-2">
          {creatingState?.type === 'project' && !creatingState.parentId && (
            <SidebarMenuItem>
              <div className="flex items-center gap-2 px-2 py-1.5 ml-6">
                <LayoutGrid className="h-4 w-4 text-muted-foreground" />
                <Input
                  ref={projectCreateInputRef}
                  placeholder="Project name..."
                  className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onCreate(e.currentTarget.value);
                    if (e.key === 'Escape') onCancelEdit();
                  }}
                  onBlur={(e) => {
                    const isPremature = Date.now() - mountTime < 500;
                    if (e.target.value.trim()) {
                      onCreate(e.target.value);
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
          )}

          {projectsLoading || workspaceLoading ? (
            <SidebarSkeleton />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragOver={handleDragOver}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={localProjects.map((p) => p.id)}
                strategy={verticalListSortingStrategy}
              >
                {localProjects.map((project) => (
                  <SortableProjectItem
                    key={project.id}
                    project={project}
                    currentProjectId={currentProjectId}
                    editingState={editingState}
                    projectRenameInputRef={projectRenameInputRef}
                    onSelectProject={onSelectProject}
                    onOpenRenameModal={onOpenRenameModal}
                    onOpenCreateModal={onOpenCreateModal}
                    onOpenDeleteModal={onOpenDeleteModal}
                    onRename={onRename}
                    onCancelEdit={onCancelEdit}
                    onImportMarkdown={onImportMarkdown}
                    mountTime={mountTime}
                    canManageProjects={canManageProjects}
                    canEditContent={canEditContent}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
