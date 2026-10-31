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
import { cn } from '@/lib/utils';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { getPriorityColor } from './TicketDialog/ticket-dialog.types';

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

interface KanbanTicketCardProps {
  ticket: Ticket;
  isCompleted?: boolean;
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

const PRIORITY_STYLES: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  urgent: {
    label: 'Urgent',
    badgeClass:
      'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
    dotClass: 'bg-red-500 animate-pulse',
  },
  high: {
    label: 'High',
    badgeClass:
      'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    dotClass: 'bg-amber-500',
  },
  medium: {
    label: 'Medium',
    badgeClass:
      'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
    dotClass: 'bg-indigo-500',
  },
  low: {
    label: 'Low',
    badgeClass:
      'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
    dotClass: 'bg-slate-400',
  },
};

export const KanbanTicketCard = React.memo(
  ({
    ticket,
    isCompleted = false,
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
    const priorityMeta = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.medium!;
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
        data-testid={`ticket-card-${ticketSlug}`}
        {...attributes}
        {...listeners}
        className={cn(
          'group relative overflow-hidden border-border/60 bg-card/90 p-3.5 gap-2.5 shrink-0 transition-[border-color,box-shadow,background-color] duration-150 ease-out hover:border-primary/45 hover:bg-card hover:shadow-[0_6px_16px_-4px_hsl(var(--primary)/0.12)]',
          dragDisabled
            ? 'cursor-pointer'
            : 'cursor-grab active:cursor-grabbing',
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
          style={{ background: completed ? '#22c55e' : priorityColor }}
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

            {!completed && ticket.dueDate && (
              <Badge
                variant={
                  isOverdue(ticket.dueDate) ? 'destructive' : 'secondary'
                }
                className="h-5 text-[10px] font-medium px-1.5 py-0 gap-1"
              >
                <Calendar className="size-2.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Due:</span>
                <span className="truncate">
                  {formatDueDate(ticket.dueDate)}
                </span>
              </Badge>
            )}
          </div>

          {!isOverlay && (onEdit || onDelete) && (
            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity duration-150">
              {onEdit && (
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
              )}
              {onDelete && (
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
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                  title={`${ticket.commentCount} comment${ticket.commentCount === 1 ? '' : 's'}`}
                >
                  <MessageSquare className="size-3" aria-hidden="true" />
                  <span className="sr-only">Comments:</span>
                  {ticket.commentCount}
                </span>
              )}
              {ticket.attachmentCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                  title={`${ticket.attachmentCount} attachment${ticket.attachmentCount === 1 ? '' : 's'}`}
                >
                  <Paperclip className="size-3" aria-hidden="true" />
                  <span className="sr-only">Attachments:</span>
                  {ticket.attachmentCount}
                </span>
              )}
            </div>

            {hasAssignees && ticket.assignees && (
              <AvatarGroup
                className="-space-x-1.5 items-center ml-auto"
                data-size="sm"
              >
                {ticket.assignees.slice(0, 3).map((assignee) => (
                  <Avatar
                    key={assignee.id}
                    size="sm"
                    title={assignee.name || 'Assignee'}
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
