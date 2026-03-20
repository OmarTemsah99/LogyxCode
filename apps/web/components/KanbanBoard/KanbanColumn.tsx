'use client';

import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import { TicketStatus } from '@/src/gql/graphql';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface KanbanColumnProps {
  status: TicketStatus;
  label: string;
  statusClass: string;
  count: number;
  onAddTicket: () => void;
  children: React.ReactNode;
}

export const KanbanColumn = ({
  status,
  label,
  statusClass,
  count,
  onAddTicket,
  children,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      className={cn(
        'kanban-column flex flex-col',
        isOver && 'column-has-drag-over shadow-xl',
      )}
    >
      {/* Decorative background blob */}
      <div className="kanban-column-blob" />

      <div className="kanban-column-header flex items-center justify-between p-4 border-b border-border/10">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span
            className={cn('kanban-status-dot size-2 rounded-full', statusClass)}
          />
          {label}
          <Badge
            variant="secondary"
            className="px-1.5 py-0 h-5 min-w-5 justify-center rounded-full text-[10px] font-bold"
          >
            {count}
          </Badge>
        </h3>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7 p-0 rounded-md text-muted-foreground hover:text-primary transition-colors"
          onClick={onAddTicket}
        >
          <Plus className="size-3.5" />
        </Button>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'kanban-column-body kanban-droppable flex-1 overflow-y-auto p-3 flex flex-col gap-2 transition-all duration-300',
          isOver && 'is-over bg-primary/5',
        )}
      >
        {children}
      </div>
    </div>
  );
};
