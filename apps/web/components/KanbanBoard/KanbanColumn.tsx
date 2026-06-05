'use client';

import React, { useState, memo, useMemo } from 'react';
import { useDroppable, useDndMonitor } from '@dnd-kit/core';
import { Plus, Trash2 } from 'lucide-react';
import { TicketStatus } from '@/src/gql/graphql';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,

  TooltipTrigger,
} from '@/components/ui/tooltip';

interface KanbanColumnProps {
  status: TicketStatus;
  label: string;
  statusClass: string;
  color?: string;
  count: number;
  ticketIds: string[];
  onAddTicket: (status: TicketStatus) => void;
  onClearAll?: (status: TicketStatus) => void;
  children: React.ReactNode;
}

export const KanbanColumn = memo(
  ({
    status,
    label,
    statusClass,
    color,
    count,
    ticketIds,
    onAddTicket,
    onClearAll,
    children,
  }: KanbanColumnProps) => {
    const { setNodeRef, isOver } = useDroppable({ id: status });

    /**
     * isOver from useDroppable is only true when the pointer is directly over
     * the droppable node — NOT when it's over a sortable child card, because the
     * card's own droppable consumes the event first.
     *
     * Fix: useDndMonitor watches every onDragMove event globally and checks
     * whether the current "over" id is either this column or any of its child
     * ticket ids, giving us accurate hover detection regardless of what the
     * pointer is physically over inside the column.
     */
    const [isDragOver, setIsDragOver] = useState(false);
    // PERF: Replaced O(N) array includes with O(1) Set has for faster filtering during drag and drop
    const ticketIdsSet = useMemo(() => new Set(ticketIds), [ticketIds]);

    useDndMonitor({
      onDragMove({ over }) {
        if (!over) {
          setIsDragOver(false);
          return;
        }
        const overId = over.id as string;
        setIsDragOver(
          overId === (status as string) || ticketIdsSet.has(overId),
        );
      },
      onDragEnd() {
        setIsDragOver(false);
      },
      onDragCancel() {
        setIsDragOver(false);
      },
    });

    const active = isOver || isDragOver;

    return (
      <div
        className={cn(
          'kanban-column flex flex-col',
          active && 'column-has-drag-over shadow-xl',
        )}
      >
        <div className="kanban-column-blob" />

        <div className="kanban-column-header flex items-center justify-between p-4 border-b border-border/10">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <span
              className={cn(
                'kanban-status-dot size-2 rounded-full',
                statusClass,
              )}
              style={{ backgroundColor: color }}
            />
            {label}
            <Badge
              variant="secondary"
              className="px-1.5 py-0 h-5 min-w-5 justify-center rounded-full text-[10px] font-bold"
            >
              {count}
            </Badge>
          </h3>
          <div className="flex items-center gap-1">
            {status === TicketStatus.Completed && count > 0 && onClearAll && (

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
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-[10px]">Clear all completed</p>
                  </TooltipContent>
                </Tooltip>

            )}
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7 p-0 rounded-md text-muted-foreground hover:text-primary transition-colors"
              onClick={() => onAddTicket(status)}
              aria-label="Add ticket"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div
          ref={setNodeRef}
          className={cn(
            'kanban-column-body kanban-droppable flex-1 overflow-y-auto p-3 flex flex-col gap-2 transition-all duration-200',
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
