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
  CheckCircle2,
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import {
  getPriorityMeta,
  parseLocalDate,
} from './TicketDialog/ticket-dialog.types';

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

interface KanbanTicketCardProps {
  ticket: Ticket;
  isCompleted?: boolean;
  onClick?: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  isOverlay?: boolean;
  dragDisabled?: boolean;
  isFocused?: boolean;
}

function getDueDateMeta(date: string | Date): {
  label: string;
  status: 'overdue' | 'today' | 'upcoming';
} {
  const target = parseLocalDate(date);
  if (!target) return { label: '', status: 'upcoming' };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  const days = Math.round((target.getTime() - today.getTime()) / msPerDay);

  if (days < 0) {
    return { label: `${Math.abs(days)}d overdue`, status: 'overdue' };
  }
  if (days === 0) {
    return { label: 'Today', status: 'today' };
  }
  if (days === 1) {
    return { label: 'Tomorrow', status: 'upcoming' };
  }
  if (days <= 7) {
    return { label: `${days}d`, status: 'upcoming' };
  }
  return {
    label: target.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    status: 'upcoming',
  };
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
    isCompleted = false,
    onClick,
    onEdit,
    onDelete,
    isOverlay = false,
    dragDisabled = false,
    isFocused = false,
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
    const priorityMeta = getPriorityMeta(priority);
    const dueMeta = ticket.dueDate ? getDueDateMeta(ticket.dueDate) : null;
    const completed =
      isCompleted ||
      ticket.status === 'COMPLETED' ||
      ticket.status.startsWith('col_cmp_');

    const ticketSlug = ticket.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const hasCounts = ticket.commentCount > 0 || ticket.attachmentCount > 0;
    const hasAssignees = Boolean(
      ticket.assignees && ticket.assignees.length > 0,
    );
    const showFooter = hasCounts || hasAssignees;

    return (
      <Card
        ref={setNodeRef}
        style={style}
        data-ticket-id={ticket.id}
        data-testid={`ticket-card-${ticketSlug}`}
        {...attributes}
        {...listeners}
        className={cn(
          'group relative overflow-hidden border-border/60 bg-card/90 p-3.5 gap-2.5 shrink-0 transition-[border-color,box-shadow,background-color] duration-150 ease-out hover:border-primary/45 hover:bg-card hover:shadow-[0_6px_16px_-4px_hsl(var(--primary)/0.12)]',
          dragDisabled
            ? 'cursor-pointer'
            : 'cursor-grab active:cursor-grabbing',
          isFocused &&
            'ring-2 ring-primary ring-offset-2 ring-offset-background border-primary/60 bg-card',
          isDragging && 'opacity-45 shadow-xl ring-1 ring-primary/30',
          isOverlay && 'w-[300px] shadow-2xl ring-1 ring-primary/40 rotate-1',
        )}
        onClick={(e) => {
          if (isDragging) return;
          if ((e.target as HTMLElement).closest('[data-action-btn]')) return;
          onClick?.(ticket.id);
        }}
      >
        {/* Top Priority Accent Bar */}
        <div
          className={cn(
            'absolute top-0 left-0 right-0 h-[2.5px]',
            priority === 'urgent' && !completed && 'animate-pulse',
          )}
          style={{ background: completed ? '#22c55e' : priorityMeta.hex }}
        />

        {/* Row 1: Priority + Due Date on Left, Hover Quick Actions on Right */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {completed ? (
              <Badge
                variant="outline"
                className="h-5 text-[10px] font-semibold px-1.5 py-0 gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
              >
                <CheckCircle2 className="size-2.5" aria-hidden="true" />
                Done
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className={cn(
                  'h-5 text-[10px] font-semibold px-1.5 py-0 gap-1.5',
                  priorityMeta.badgeClass,
                )}
              >
                <span
                  className={cn('size-1.5 rounded-full', priorityMeta.dotClass)}
                  aria-hidden="true"
                />
                {priorityMeta.label}
              </Badge>
            )}

            {!completed && dueMeta && dueMeta.label && (
              <Badge
                variant={
                  dueMeta.status === 'overdue' ? 'destructive' : 'outline'
                }
                className={cn(
                  'h-5 text-[10px] font-medium px-1.5 py-0 gap-1',
                  dueMeta.status === 'today' &&
                    'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
                  dueMeta.status === 'upcoming' &&
                    'bg-muted text-foreground border-border',
                )}
              >
                <Calendar className="size-2.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Due:</span>
                <span className="truncate">{dueMeta.label}</span>
              </Badge>
            )}
          </div>

          {!isOverlay && (onEdit || onDelete) && (
            <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity duration-150">
              {onEdit && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      data-action-btn
                      aria-label="Edit ticket"
                      className="text-muted-foreground hover:text-primary hover:bg-primary/10 active:scale-95 focus-visible:ring-2 focus-visible:outline-none transition-colors p-1 rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(ticket.id);
                      }}
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    <p>Edit ticket</p>
                  </TooltipContent>
                </Tooltip>
              )}
              {onDelete && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      data-action-btn
                      aria-label="Delete ticket"
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 active:scale-95 focus-visible:ring-2 focus-visible:outline-none transition-colors p-1 rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(ticket.id);
                      }}
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    <p>Delete ticket</p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          )}
        </div>

        {/* Row 2: Ticket Title */}
        <p
          className={cn(
            'text-[13.5px] font-semibold leading-snug tracking-tight text-foreground line-clamp-2 break-words',
            completed && 'line-through text-muted-foreground/80',
          )}
        >
          {ticket.title}
        </p>

        {/* Row 3: Footer (Comments/Attachments on Left, Assignees on Right) */}
        {showFooter && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/30">
            <div className="flex items-center gap-2 text-muted-foreground">
              {ticket.commentCount > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums">
                      <MessageSquare className="size-3" aria-hidden="true" />
                      <span className="sr-only">Comments:</span>
                      {ticket.commentCount}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    <p>
                      {ticket.commentCount} comment
                      {ticket.commentCount === 1 ? '' : 's'}
                    </p>
                  </TooltipContent>
                </Tooltip>
              )}
              {ticket.attachmentCount > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums">
                      <Paperclip className="size-3" aria-hidden="true" />
                      <span className="sr-only">Attachments:</span>
                      {ticket.attachmentCount}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    <p>
                      {ticket.attachmentCount} attachment
                      {ticket.attachmentCount === 1 ? '' : 's'}
                    </p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>

            {hasAssignees && ticket.assignees && (
              <AvatarGroup
                className="-space-x-1.5 items-center ml-auto"
                data-size="sm"
              >
                {ticket.assignees.slice(0, 3).map((assignee) => (
                  <Tooltip key={assignee.id}>
                    <TooltipTrigger asChild>
                      <Avatar
                        size="sm"
                        className="ring-2 ring-card z-10 hover:z-20 transition-transform hover:scale-105 shrink-0"
                      >
                        <AvatarImage
                          src={resolveUserAvatar(
                            assignee.image,
                            assignee.id || assignee.name,
                          )}
                        />
                        <AvatarFallback className="text-[9px] font-semibold bg-primary/10 text-primary border-border/50">
                          {getInitials(assignee.name)}
                        </AvatarFallback>
                      </Avatar>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      <p>{assignee.name || 'Assignee'}</p>
                    </TooltipContent>
                  </Tooltip>
                ))}
                {ticket.assignees.length > 3 && (
                  <AvatarGroupCount className="size-[22px] text-[9px] ring-2 ring-card z-10 shrink-0">
                    +{ticket.assignees.length - 3}
                  </AvatarGroupCount>
                )}
              </AvatarGroup>
            )}
          </div>
        )}
      </Card>
    );
  },
);

KanbanTicketCard.displayName = 'KanbanTicketCard';
