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
import { GetKanbanTicketsQuery } from '@/src/gql/graphql';
import {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from '@/components/ui/avatar';
import { getPriorityColor } from './TicketDialog/ticket-dialog.types';

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

interface KanbanTicketCardProps {
  ticket: Ticket;
  onClick?: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  isOverlay?: boolean;
  dragDisabled?: boolean;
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

export const KanbanTicketCard = React.memo(
  ({
    ticket,
    onClick,
    onEdit,
    onDelete,
    isOverlay = false,
    dragDisabled = false,
  }: KanbanTicketCardProps) => {
    const {
      attributes,
      listeners,
      setNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({ id: ticket.id, disabled: isOverlay || dragDisabled });

    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
    };

    const priority = ticket.priority?.toLowerCase() ?? 'medium';
    const priorityColor = getPriorityColor(priority);
    const ticketSlug = ticket.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    return (
      <Card
        ref={setNodeRef}
        style={style}
        data-testid={`ticket-card-${ticketSlug}`}
        {...attributes}
        {...listeners}
        className={`group relative overflow-hidden border-border/50 py-3 px-3.5 gap-2 shrink-0 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-primary/40 hover:shadow-[0_4px_12px_hsl(var(--primary)/0.08),0_0_0_1px_hsl(var(--primary)/0.1)] hover:-translate-y-0.5 ${dragDisabled ? 'cursor-pointer' : 'cursor-grab'} ${isDragging ? 'opacity-50 shadow-[0_8px_24px_rgba(0,0,0,0.2)]' : ''}`}
        onClick={(e) => {
          if (isDragging) return;
          if ((e.target as HTMLElement).closest('[data-action-btn]')) return;
          onClick?.(ticket.id);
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
        <div className="flex flex-col gap-2.5 mt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {ticket.status === 'COMPLETED' ? (
                <Badge
                  variant="secondary"
                  className="text-[11px] px-1.5 py-0 gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                >
                  DONE
                </Badge>
              ) : (
                ticket.dueDate && (
                  <Badge
                    variant={
                      isOverdue(ticket.dueDate) ? 'destructive' : 'secondary'
                    }
                    className="text-[11px] px-1.5 py-0 gap-1"
                  >
                    <Calendar className="size-2.5" aria-hidden="true" />
                    <span className="sr-only">Due:</span>
                    {formatDueDate(ticket.dueDate)}
                  </Badge>
                )
              )}

              {/* Grouped meta badges */}
              {(ticket.commentCount > 0 || ticket.attachmentCount > 0) && (
                <div className="flex items-center gap-1.5">
                  {ticket.commentCount > 0 && (
                    <Badge
                      variant="ghost"
                      className="text-muted-foreground px-1.5 py-0 text-[11px] gap-1"
                    >
                      <MessageSquare className="size-3" aria-hidden="true" />
                      <span className="sr-only">Comments:</span>
                      {ticket.commentCount}
                    </Badge>
                  )}
                  {ticket.attachmentCount > 0 && (
                    <Badge
                      variant="ghost"
                      className="text-muted-foreground px-1.5 py-0 text-[11px] gap-1"
                    >
                      <Paperclip className="size-3" aria-hidden="true" />
                      <span className="sr-only">Attachments:</span>
                      {ticket.attachmentCount}
                    </Badge>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isOverlay && (
                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-1 transition-opacity">
                  {onEdit && (
                    <button type="button"
                      data-action-btn
                      aria-label="Edit ticket"
                      className="hover:text-primary focus-visible:ring-2 focus-visible:outline-none transition-colors p-1 rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(ticket.id);
                      }}
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                    </button>
                  )}
                  {onDelete && (
                    <button type="button"
                      data-action-btn
                      aria-label="Delete ticket"
                      className="hover:text-destructive focus-visible:ring-2 focus-visible:outline-none transition-colors p-1 rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(ticket.id);
                      }}
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
              {ticket.assignees && ticket.assignees.length > 0 && (
                <AvatarGroup
                  className="-space-x-1.5 items-center"
                  data-size="sm"
                >
                  {ticket.assignees.slice(0, 3).map((assignee) => (
                    <Avatar
                      key={assignee.id}
                      size="sm"
                      className="ring-1 ring-black/5 dark:ring-white/10 z-10 hover:z-20 transition-all shrink-0"
                    >
                      <AvatarImage src={assignee.image || undefined} />
                      <AvatarFallback className="text-[9px] font-medium bg-muted text-muted-foreground border-border/50">
                        {getInitials(assignee.name)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                  {ticket.assignees.length > 3 && (
                    <AvatarGroupCount className="size-[22px] text-[9px] ring-1 ring-black/5 dark:ring-white/10 z-10 shrink-0">
                      +{ticket.assignees.length - 3}
                    </AvatarGroupCount>
                  )}
                </AvatarGroup>
              )}
            </div>
          </div>
        </div>
      </Card>
    );
  },
);

KanbanTicketCard.displayName = 'KanbanTicketCard';
