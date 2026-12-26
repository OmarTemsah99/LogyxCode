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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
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
    projectId?: string,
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
  onImportMarkdown: (parentId?: string, projectId?: string) => void;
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
    projectId?: string,
  ) => void;
  onOpenDeleteModal: (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => void;
  onRename: (newName: string) => void;
  onCancelEdit: () => void;
  onImportMarkdown: (parentId?: string, projectId?: string) => void;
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

  const isActive = currentProjectId === project.id;
  const isEditing = editingState?.id === project.id;
  const canShowMenu = !isEditing && (canManageProjects || canEditContent);

  return (
    <SidebarMenuItem ref={setNodeRef} style={style}>
      <div
        className={cn(
          'group/item relative flex w-full items-center overflow-hidden rounded-md transition-colors',
          !isEditing &&
            (isActive
              ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
              : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'),
        )}
      >
        {!isEditing && isActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0.5 top-1/2 z-10 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary"
          />
        )}

        {isEditing ? (
          <div className="flex items-center flex-1 gap-2 px-2 py-1.5 ml-6">
            <LayoutGrid className="h-4 w-4 text-primary" aria-hidden="true" />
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
            isActive={isActive}
            className="flex-1 min-w-0 rounded-md bg-transparent pl-3 pr-1 hover:bg-transparent active:bg-transparent data-[active=true]:bg-transparent data-[active=true]:text-inherit cursor-grab active:cursor-grabbing"
            onClick={() => onSelectProject(project.id)}
            {...attributes}
            {...listeners}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate flex-1">{project.name}</span>
            {project.documentCount > 0 && (
              <Badge
                variant="secondary"
                className="h-5 min-w-5 justify-center border-0 bg-muted/70 px-1.5 text-[10px] font-medium text-muted-foreground tabular-nums"
              >
                {project.documentCount}
              </Badge>
            )}
          </SidebarMenuButton>
        )}

        {canShowMenu ? (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Actions for ${project.name}`}
                    className="mr-1 h-6 w-6 shrink-0 rounded text-muted-foreground opacity-100 transition-opacity hover:bg-background/50 hover:text-foreground sm:opacity-0 sm:group-hover/item:opacity-100 group-focus-within/item:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100"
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
              {canManageProjects && (
                <DropdownMenuItem
                  onClick={() =>
                    onOpenRenameModal(project.id, project.name, 'project')
                  }
                >
                  <Pencil className="h-4 w-4 mr-2" aria-hidden="true" />
                  Rename
                </DropdownMenuItem>
              )}
              {canEditContent && (
                <>
                  <DropdownMenuItem
                    onClick={() =>
                      onOpenCreateModal('document', undefined, project.id)
                    }
                  >
                    <FilePlus className="h-4 w-4 mr-2" aria-hidden="true" />
                    Add New Doc
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      onOpenCreateModal('folder', undefined, project.id)
                    }
                  >
                    <FolderPlus className="h-4 w-4 mr-2" aria-hidden="true" />
                    Add New Folder
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => onImportMarkdown(undefined, project.id)}
                  >
                    <FileDown className="h-4 w-4 mr-2" aria-hidden="true" />
                    Import Markdown
                  </DropdownMenuItem>
                </>
              )}
              {canManageProjects && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() =>
                      onOpenDeleteModal(project.id, project.name, 'project')
                    }
                  >
                    <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                </>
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
            <TooltipContent side="bottom" sideOffset={6}>
              New Project
            </TooltipContent>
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
