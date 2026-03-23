'use client';

import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  MessageSquare,
  Paperclip,
  Calendar,
  Trash2,
  Pencil,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ticket = any;

interface KanbanTicketCardProps {
  ticket: Ticket;
  onClick?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  isOverlay?: boolean;
}

function formatDueDate(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days <= 7) return `${days}d`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function isOverdue(date: string | Date): boolean {
  return new Date(date) < new Date();
}

function getInitials(name?: string | null): string {
  if (!name) return '?';
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

const PRIORITY_COLORS: Record<string, string> = {
  low: '#22c55e',
  medium: '#f59e0b',
  high: '#ef4444',
  urgent: '#b91c1c',
};

export const KanbanTicketCard = ({
  ticket,
  onClick,
  onEdit,
  onDelete,
  isOverlay = false,
}: KanbanTicketCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: ticket.id, disabled: isOverlay });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const priority = ticket.priority?.toLowerCase() ?? 'medium';
  const priorityColor = PRIORITY_COLORS[priority] ?? PRIORITY_COLORS.medium;

  return (
    <Card
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`group relative cursor-grab overflow-hidden border-border/50 py-3 px-3.5 gap-2 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-primary/40 hover:shadow-[0_4px_12px_hsl(var(--primary)/0.08),0_0_0_1px_hsl(var(--primary)/0.1)] hover:-translate-y-0.5 ${isDragging ? 'opacity-50 rotate-3 shadow-[0_8px_24px_rgba(0,0,0,0.2)]' : ''}`}
      onClick={(e) => {
        if (isDragging) return;
        if ((e.target as HTMLElement).closest('[data-action-btn]')) return;
        onClick?.();
      }}
    >
      {/* Priority bar */}
      <div
        className={`absolute top-0 left-0 right-0 h-[3px] rounded-t-xl ${priority === 'urgent' ? 'animate-pulse' : ''}`}
        style={{ background: priorityColor }}
      />

      {/* Title */}
      <p className="text-[13px] font-semibold leading-snug text-foreground line-clamp-2">
        {ticket.title}
      </p>

      {/* Meta row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {ticket.commentCount > 0 && (
            <Badge
              variant="ghost"
              className="text-muted-foreground px-1.5 py-0 text-[11px] gap-1"
            >
              <MessageSquare className="size-3" />
              {ticket.commentCount}
            </Badge>
          )}
          {ticket.attachmentCount > 0 && (
            <Badge
              variant="ghost"
              className="text-muted-foreground px-1.5 py-0 text-[11px] gap-1"
            >
              <Paperclip className="size-3" />
              {ticket.attachmentCount}
            </Badge>
          )}
          {ticket.dueDate && (
            <Badge
              variant={isOverdue(ticket.dueDate) ? 'destructive' : 'secondary'}
              className="text-[11px] px-1.5 py-0 gap-1"
            >
              <Calendar className="size-2.5" />
              {formatDueDate(ticket.dueDate)}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!isOverlay && (
            <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
              {onEdit && (
                <button
                  data-action-btn
                  className="hover:text-primary transition-colors p-1 rounded"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                >
                  <Pencil className="size-3" />
                </button>
              )}
              {onDelete && (
                <button
                  data-action-btn
                  className="hover:text-destructive transition-colors p-1 rounded"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                >
                  <Trash2 className="size-3" />
                </button>
              )}
            </div>
          )}
          {ticket.assignees && ticket.assignees.length > 0 && (
            <div className="flex -space-x-1.5 items-center">
              {ticket.assignees
                .slice(0, 3)
                .map(
                  (assignee: {
                    id: string;
                    name?: string | null;
                    image?: string | null;
                  }) => (
                    <div
                      key={assignee.id}
                      className="relative z-10 hover:z-20 transition-all shrink-0"
                    >
                      <Avatar className="size-[22px] border-2 border-background shadow-xs ring-1 ring-black/5 dark:ring-white/10">
                        <AvatarImage src={assignee.image || undefined} />
                        <AvatarFallback className="text-[9px] font-medium bg-muted text-muted-foreground border-border/50">
                          {getInitials(assignee.name)}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                  ),
                )}
              {ticket.assignees.length > 3 && (
                <div className="relative z-10 shrink-0">
                  <div className="size-[22px] rounded-full border-2 border-background shadow-xs ring-1 ring-black/5 dark:ring-white/10 bg-muted flex items-center justify-center text-[9px] font-medium text-muted-foreground">
                    +{ticket.assignees.length - 3}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
