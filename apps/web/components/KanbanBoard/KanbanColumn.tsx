'use client';

import React, { useState, useEffect, memo, useMemo } from 'react';
import { useDroppable, useDndMonitor } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  GripVertical,
  Eraser,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface KanbanColumnProps {
  status: string;
  label: string;
  statusClass: string;
  color?: string;
  count: number;
  ticketIds: string[];
  readOnly?: boolean;
  onAddTicket: (status: string) => void;
  onClearAll?: (status: string) => void;
  onRenameColumn?: (columnId: string, newName: string, color?: string) => void;
  onDeleteColumn?: (columnId: string) => void;
  children: React.ReactNode;
}

const COLUMN_COLORS = [
  '#94a3b8', // Slate
  '#3b82f6', // Blue
  '#a855f7', // Purple
  '#ec4899', // Pink
  '#22c55e', // Green
  '#f59e0b', // Orange
  '#ef4444', // Red
];

export const KanbanColumn = memo(
  ({
    status,
    label,
    statusClass,
    color,
    count,
    ticketIds,
    readOnly = false,
    onAddTicket,
    onClearAll,
    onRenameColumn,
    onDeleteColumn,
    children,
  }: KanbanColumnProps) => {
    const { setNodeRef, isOver } = useDroppable({
      id: status,
      disabled: readOnly,
    });
    const [isEditingName, setIsEditingName] = useState(false);
    const [editedName, setEditedName] = useState(label);
    const [selectedColor, setSelectedColor] = useState(color || '#94a3b8');

    useEffect(() => {
      if (color) {
        setSelectedColor(color);
      }
    }, [color]);

    const {
      attributes,
      listeners,
      setNodeRef: setSortableRef,
      transform,
      transition,
      isDragging,
    } = useSortable({
      id: status,
      disabled: readOnly,
      data: {
        type: 'column',
        columnId: status,
      },
    });

    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
    };

    const [isDragOver, setIsDragOver] = useState(false);
    const ticketIdsSet = useMemo(() => new Set(ticketIds), [ticketIds]);

    useDndMonitor({
      onDragMove({ over }) {
        if (!over) {
          setIsDragOver(false);
          return;
        }
        const overId = over.id as string;
        setIsDragOver(overId === status || ticketIdsSet.has(overId));
      },
      onDragEnd() {
        setIsDragOver(false);
      },
      onDragCancel() {
        setIsDragOver(false);
      },
    });

    const active = isOver || isDragOver;

    const handleSaveRename = () => {
      const trimmed = editedName.trim();
      if (trimmed && onRenameColumn) {
        onRenameColumn(status, trimmed, selectedColor);
      }
      setIsEditingName(false);
    };

    const handleCancelRename = () => {
      setEditedName(label);
      setSelectedColor(color || '#94a3b8');
      setIsEditingName(false);
    };

    const startRename = () => {
      if (readOnly || !onRenameColumn) return;
      setEditedName(label);
      setSelectedColor(color || '#94a3b8');
      setIsEditingName(true);
    };

    // Render title/rename input
    const renderHeaderTitle = () => {
      if (isEditingName) {
        return (
          <div className="flex flex-col gap-2 min-w-0 flex-1 mr-2">
            <div className="flex items-center gap-1">
              <Input
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveRename();
                  if (e.key === 'Escape') handleCancelRename();
                }}
                className="h-7 text-xs px-1.5 py-0 flex-1 font-semibold"
                autoFocus
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Save column name"
                className="h-7 w-7 text-green-500 hover:text-green-600 shrink-0"
                onClick={handleSaveRename}
              >
                <Check className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Cancel rename"
                className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                onClick={handleCancelRename}
              >
                <X className="size-3.5" />
              </Button>
            </div>
            <div className="flex items-center gap-1.5 px-0.5">
              {COLUMN_COLORS.map((colHex) => (
                <Tooltip key={colHex}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Select color ${colHex}`}
                      className={cn(
                        'size-4 rounded-full border border-border/80 transition-all hover:scale-110 cursor-pointer',
                        selectedColor === colHex &&
                          'ring-2 ring-primary ring-offset-2 ring-offset-background',
                      )}
                      style={{ backgroundColor: colHex }}
                      onClick={() => setSelectedColor(colHex)}
                    />
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    <p>Select color</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        );
      }

      return (
        <div
          className="flex items-center gap-2 min-w-0 flex-1 group/title cursor-pointer"
          onDoubleClick={startRename}
        >
          <span
            className={cn(
              'kanban-status-dot size-2 rounded-full shrink-0',
              statusClass,
            )}
            style={{ backgroundColor: color }}
          />
          <span className="truncate text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
          <Badge
            variant="outline"
            className="px-1.5 py-0 h-5 min-w-5 justify-center rounded-md text-[10px] font-bold bg-muted text-foreground border border-border tabular-nums shrink-0"
          >
            {count}
          </Badge>
          {onRenameColumn && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Rename column"
                  className="size-5 p-0 rounded opacity-100 sm:opacity-0 sm:group-hover/title:opacity-100 sm:group-focus-within/title:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 transition-opacity text-muted-foreground shrink-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    startRename();
                  }}
                >
                  <Edit2 className="size-2.5" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                <p>Rename column</p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      );
    };

    const isDefaultColumn =
      status.startsWith('col_todo_') ||
      status.startsWith('col_inp_') ||
      status.startsWith('col_rev_') ||
      status.startsWith('col_cmp_') ||
      ['todo', 'in progress', 'in review', 'completed'].includes(
        label.toLowerCase(),
      );

    const colSlug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    return (
      <div
        ref={setSortableRef}
        style={style}
        data-testid={`kanban-column-${colSlug}`}
        className={cn(
          'kanban-column flex flex-col shrink-0 min-w-70 sm:min-w-75 max-w-100 flex-[1_0_290px]',
          active && 'column-has-drag-over shadow-xl',
          isDragging && 'opacity-40 border-dashed border-primary/40',
        )}
      >
        <div className="kanban-column-blob" />

        <div className="kanban-column-header flex items-center justify-between px-3.5 py-3 border-b border-border/15 bg-background/25">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Drag column"
                  className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted/50 rounded shrink-0 transition-colors"
                  {...attributes}
                  {...listeners}
                >
                  <GripVertical className="size-3.5" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                <p>Drag column</p>
              </TooltipContent>
            </Tooltip>
            {renderHeaderTitle()}
          </div>

          <div className="flex items-center gap-0.5">
            {/* Clear completed tickets (Only if name is "Completed" case-insensitive) */}
            {label.toLowerCase() === 'completed' && count > 0 && onClearAll && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 p-0 rounded-md text-muted-foreground hover:text-destructive transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearAll(status);
                    }}
                    aria-label="Clear all completed"
                  >
                    <Eraser className="size-3.5" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  <p className="text-[10px]">Clear all completed</p>
                </TooltipContent>
              </Tooltip>
            )}

            {/* Delete Column (Not allowed for default columns) */}
            {onDeleteColumn && !isDefaultColumn && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 p-0 rounded-md text-muted-foreground hover:text-destructive transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteColumn(status);
                    }}
                    aria-label="Delete column"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  <p className="text-[10px]">Delete column</p>
                </TooltipContent>
              </Tooltip>
            )}

            {/* Add Ticket */}
            {!readOnly && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    data-testid={`add-ticket-${colSlug}`}
                    className="size-7 p-0 rounded-md text-muted-foreground hover:text-primary transition-colors"
                    onClick={() => onAddTicket(status)}
                    aria-label="Add ticket"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  <p className="text-[10px]">Add ticket</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        <div
          ref={setNodeRef}
          data-testid={`kanban-droppable-${colSlug}`}
          className={cn(
            'kanban-column-body kanban-droppable flex-1 overflow-y-auto p-2.5 flex flex-col gap-2.5',
            active && 'is-over',
          )}
        >
          {children}
        </div>
      </div>
    );
  },
);

KanbanColumn.displayName = 'KanbanColumn';
