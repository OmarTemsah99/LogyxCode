'use client';

import * as React from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import {
  CalendarDays,
  Check,
  Download,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AddWebLinkPopover } from '@/components/AddWebLinkPopover';
import {
  AttachmentPreviewContent,
  AttachmentTypeIcon,
} from '@/components/AttachmentPreviewContent';
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatAttachmentDisplayName,
  formatFileSize,
  getAttachmentKind,
} from '@/lib/attachment-types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { cn } from '@/lib/utils';
import { TicketPriority } from '@/src/gql/graphql';
import {
  PRIORITY_OPTIONS,
  getPriorityMeta,
  getStatusColor,
  isImageMime,
  parseLocalDate,
} from './ticket-dialog.types';

export interface TicketAttachmentItem {
  id: string;
  upload: {
    id: string;
    url: string;
    filename: string;
    mimeType: string;
    size: number;
  };
}

export interface TicketWatcherItem {
  id: string;
  user: {
    id: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

export interface TicketMemberItem {
  userId: string;
  email?: string | null;
  user?: { name?: string | null; image?: string | null } | null;
}

export interface TicketColumnItem {
  id: string;
  name: string;
  color?: string | null;
}

// ---------------------------------------------------------------------------
// Attachments Section (exported for reuse in compact Side Peek & right rail)
// ---------------------------------------------------------------------------

export interface TicketAttachmentsSectionProps {
  attachments: TicketAttachmentItem[];
  readOnly?: boolean;
  canDelete?: boolean;
  isUploading: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAddWebLink?: (url: string, title?: string) => Promise<void> | void;
  onRemoveAttachment: (uploadId: string) => void | Promise<unknown>;
  compact?: boolean;
}

export function TicketAttachmentsSection({
  attachments,
  readOnly = false,
  canDelete = true,
  isUploading,
  fileInputRef,
  onFileChange,
  onAddWebLink,
  onRemoveAttachment,
  compact = false,
}: TicketAttachmentsSectionProps): React.ReactElement {
  const [viewingAttachment, setViewingAttachment] = React.useState<
    TicketAttachmentItem['upload'] | null
  >(null);
  const [pendingRemoval, setPendingRemoval] = React.useState<{
    uploadId: string;
    filename: string;
  } | null>(null);
  const [isRemoving, setIsRemoving] = React.useState(false);

  const imageAtts = attachments.filter((att) =>
    isImageMime(att.upload?.mimeType || ''),
  );
  const fileAtts = attachments.filter(
    (att) => !isImageMime(att.upload?.mimeType || ''),
  );

  const handleConfirmRemoval = async () => {
    if (!pendingRemoval) return;
    setIsRemoving(true);
    try {
      await onRemoveAttachment(pendingRemoval.uploadId);
      setPendingRemoval(null);
    } catch {
      // Leave dialog open so user can retry or cancel
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <section aria-label="Attachments" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          <span>Attachments</span>
          <Badge
            variant="secondary"
            className="h-4 min-w-4 px-1.5 text-[10px] font-semibold tabular-nums"
          >
            {attachments.length}
          </Badge>
        </h4>

        {!readOnly && (
          <div className="flex items-center gap-1">
            {onAddWebLink && (
              <AddWebLinkPopover
                variant="icon"
                disabled={isUploading}
                onAddLink={onAddWebLink}
              />
            )}
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept={ATTACHMENT_ACCEPT_ATTR}
              multiple
              onChange={onFileChange}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-6 text-muted-foreground hover:text-primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  aria-label="Upload attachment"
                >
                  {isUploading ? (
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <Paperclip className="size-3" aria-hidden="true" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Upload, drop, or paste images, videos, PDFs, HTML, or text
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>

      {imageAtts.length > 0 && (
        <div
          className={cn(
            'grid gap-2',
            compact ? 'grid-cols-4 sm:grid-cols-5' : 'grid-cols-3',
          )}
        >
          {imageAtts.map((att) => (
            <div
              key={att.id}
              className="group relative aspect-square cursor-pointer overflow-hidden rounded-lg border border-border bg-muted/30 transition-all hover:ring-2 hover:ring-primary/40"
              onClick={() => setViewingAttachment(att.upload)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={att.upload?.url || ''}
                alt={att.upload?.filename || 'Attachment'}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <div
                className="absolute inset-0 flex items-center justify-center gap-1 bg-transparent opacity-0 transition-all group-hover:bg-scrim group-hover:opacity-100 group-focus-within:opacity-100"
                onClick={(e) => e.stopPropagation()}
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <a
                      href={att.upload?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open attachment"
                      className="rounded bg-background/85 p-1 text-foreground hover:text-primary"
                    >
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Open attachment
                  </TooltipContent>
                </Tooltip>
                {!readOnly && canDelete && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingRemoval({
                            uploadId: att.upload.id,
                            filename: att.upload?.filename || 'this attachment',
                          })
                        }
                        aria-label="Remove attachment"
                        className="rounded bg-background/85 p-1 text-foreground hover:text-destructive"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      Remove attachment
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {fileAtts.length > 0 && (
        <div className="space-y-1.5">
          {fileAtts.map((att) => {
            const kind = getAttachmentKind(
              att.upload?.mimeType || '',
              att.upload?.filename || '',
            );
            const displayName = formatAttachmentDisplayName(
              att.upload?.filename || 'Attachment',
              kind,
            );
            return (
              <div
                key={att.id}
                className="group flex items-center gap-2 rounded-md border border-border bg-card/60 p-2 text-xs transition-colors hover:border-primary/40"
              >
                <button
                  type="button"
                  onClick={() => setViewingAttachment(att.upload)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <AttachmentTypeIcon
                    kind={kind}
                    className="size-4 shrink-0 text-primary"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {displayName}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                    {kind === 'link' ? 'Link' : formatFileSize(att.upload.size)}
                  </span>
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <a
                      href={att.upload?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${displayName} in new tab`}
                      className="rounded p-0.5 text-muted-foreground opacity-70 hover:text-primary hover:opacity-100"
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Open in new tab
                  </TooltipContent>
                </Tooltip>
                {!readOnly && canDelete && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Remove attachment"
                        onClick={() =>
                          setPendingRemoval({
                            uploadId: att.upload.id,
                            filename: displayName,
                          })
                        }
                        className="rounded p-0.5 text-muted-foreground opacity-70 hover:text-destructive hover:opacity-100"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      Remove attachment
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            );
          })}
        </div>
      )}

      {attachments.length === 0 &&
        (readOnly ? (
          <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border py-4 text-muted-foreground">
            <ImageIcon className="size-5" aria-hidden="true" />
            <p className="text-[11px] italic">No attachments</p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-5 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
          >
            <ImageIcon className="size-5" aria-hidden="true" />
            <p className="px-3 text-center text-[11px]">
              Click, drop, or paste images, videos, PDFs, HTML, or text
            </p>
          </button>
        ))}

      <Dialog
        open={Boolean(viewingAttachment)}
        onOpenChange={(open) => !open && setViewingAttachment(null)}
      >
        <DialogContent className="flex max-h-[90dvh] flex-col border-border bg-background p-4 sm:max-w-4xl">
          <DialogHeader className="flex flex-row items-center justify-between gap-2 border-b border-border/40 pb-2 pr-8">
            <DialogTitle className="min-w-0 truncate text-sm font-semibold">
              {viewingAttachment
                ? formatAttachmentDisplayName(
                    viewingAttachment.filename,
                    getAttachmentKind(
                      viewingAttachment.mimeType,
                      viewingAttachment.filename,
                    ),
                  )
                : 'Attachment Preview'}
            </DialogTitle>
            {viewingAttachment && (
              <div className="flex shrink-0 items-center gap-1.5">
                <Button asChild type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
                  <a
                    href={viewingAttachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    Open
                  </a>
                </Button>
                <Button asChild type="button" variant="ghost" size="sm" className="h-7 gap-1.5 text-xs">
                  <a
                    href={viewingAttachment.url}
                    download={viewingAttachment.filename}
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    Download
                  </a>
                </Button>
              </div>
            )}
          </DialogHeader>
          <div className="my-2 flex min-h-0 flex-1 items-center justify-center overflow-auto p-1">
            {viewingAttachment && (
              <AttachmentPreviewContent
                url={viewingAttachment.url}
                filename={viewingAttachment.filename}
                mimeType={viewingAttachment.mimeType}
                size={viewingAttachment.size}
                variant="dialog"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(pendingRemoval)}
        onOpenChange={(open) => {
          if (!open && !isRemoving) setPendingRemoval(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove attachment?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemoval
                ? `Are you sure you want to remove "${pendingRemoval.filename}" from this ticket?`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isRemoving}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRemoval();
              }}
            >
              {isRemoving ? 'Removing…' : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Metadata Footer (Watchers, Author, Relative Timestamps, Shortcuts)
// ---------------------------------------------------------------------------

export function TicketMetadataFooter({
  watchers,
  author,
  createdAt,
  updatedAt,
  readOnly = false,
}: {
  readonly watchers: TicketWatcherItem[];
  readonly author?: {
    id: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  } | null;
  readonly createdAt?: string | Date | null;
  readonly updatedAt?: string | Date | null;
  readonly readOnly?: boolean;
}): React.ReactElement {
  return (
    <div className="space-y-3 border-t border-border/60 pt-3.5 text-[11px] text-muted-foreground">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Eye className="size-3" aria-hidden="true" />
            Watchers
          </span>
          <Badge
            variant="secondary"
            className="h-4 min-w-4 px-1.5 text-[10px] font-semibold tabular-nums"
          >
            {watchers.length}
          </Badge>
        </div>
        {watchers.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {watchers.map((w) => (
              <Tooltip key={w.id}>
                <TooltipTrigger asChild>
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card py-0.5 pl-1 pr-2 text-[10px] text-foreground">
                    <Avatar className="size-4 shrink-0">
                      <AvatarImage
                        src={resolveUserAvatar(
                          w.user.image,
                          w.user.id || w.user.email || w.user.name,
                        )}
                        alt={w.user.name || ''}
                        className="object-cover"
                      />
                      <AvatarFallback className="text-[8px]">
                        {(w.user.name || 'U')[0]}
                      </AvatarFallback>
                    </Avatar>
                    <span className="max-w-24 truncate">
                      {w.user.name ||
                        w.user.email?.split('@')[0] ||
                        'Unknown'}
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {w.user.name || w.user.email || 'Watcher'}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        )}
      </div>

      {(author || createdAt || updatedAt) && (
        <div className="space-y-1.5 border-t border-border/40 pt-3 tabular-nums">
          {author && (
            <div className="flex items-center justify-between gap-2">
              <span>Author</span>
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                <Avatar className="size-4 shrink-0">
                  <AvatarImage
                    src={resolveUserAvatar(
                      author.image,
                      author.id || author.email || author.name,
                    )}
                    alt={author.name || ''}
                    className="object-cover"
                  />
                  <AvatarFallback className="text-[8px]">
                    {(author.name || 'U')[0]}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">
                  {author.name || author.email?.split('@')[0] || 'Unknown'}
                </span>
              </span>
            </div>
          )}
          {createdAt && (
            <div className="flex items-center justify-between gap-2">
              <span>Created</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="cursor-default">
                    {formatDistanceToNow(new Date(createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  {format(new Date(createdAt), 'PPpp')}
                </TooltipContent>
              </Tooltip>
            </div>
          )}
          {updatedAt && (
            <div className="flex items-center justify-between gap-2">
              <span>Updated</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="cursor-default">
                    {formatDistanceToNow(new Date(updatedAt), {
                      addSuffix: true,
                    })}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  {format(new Date(updatedAt), 'PPpp')}
                </TooltipContent>
              </Tooltip>
            </div>
          )}
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-border/40 pt-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Kbd className="h-4 min-w-4 px-1 text-[10px]">S</Kbd> Status
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd className="h-4 min-w-4 px-1 text-[10px]">P</Kbd> Priority
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd className="h-4 min-w-4 px-1 text-[10px]">A</Kbd> Assignee
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd className="h-4 min-w-4 px-1 text-[10px]">D</Kbd> Due
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd className="h-4 min-w-4 px-1 text-[10px]">W</Kbd> Watch
          </span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Properties Panel ('rail' for 70/30 Center Modal, 'compact' for Side Peek)
// ---------------------------------------------------------------------------

export interface TicketPropertiesPanelProps {
  layout: 'rail' | 'compact';
  status: string;
  priority: TicketPriority;
  assigneeIds: string[];
  dueDate: string;
  columns: TicketColumnItem[];
  members: TicketMemberItem[];
  membersLoading: boolean;
  readOnly?: boolean;
  statusOpen: boolean;
  onStatusOpenChange: (open: boolean) => void;
  priorityOpen: boolean;
  onPriorityOpenChange: (open: boolean) => void;
  assigneeOpen: boolean;
  onAssigneeOpenChange: (open: boolean) => void;
  dueDateOpen: boolean;
  onDueDateOpenChange: (open: boolean) => void;
  onPatchProperty: (patch: {
    status?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: string;
  }) => void;
  attachments?: TicketAttachmentItem[];
  canDeleteAttachments?: boolean;
  isUploading?: boolean;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
  onFileChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAddWebLink?: (url: string, title?: string) => Promise<void> | void;
  onRemoveAttachment?: (uploadId: string) => void | Promise<unknown>;
  watchers?: TicketWatcherItem[];
  author?: {
    id: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  } | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export function TicketPropertiesPanel({
  layout,
  status,
  priority,
  assigneeIds,
  dueDate,
  columns,
  members,
  membersLoading,
  readOnly = false,
  statusOpen,
  onStatusOpenChange,
  priorityOpen,
  onPriorityOpenChange,
  assigneeOpen,
  onAssigneeOpenChange,
  dueDateOpen,
  onDueDateOpenChange,
  onPatchProperty,
  attachments = [],
  canDeleteAttachments = true,
  isUploading = false,
  fileInputRef,
  onFileChange,
  onAddWebLink,
  onRemoveAttachment,
  watchers = [],
  author,
  createdAt,
  updatedAt,
}: TicketPropertiesPanelProps): React.ReactElement {
  const isRail = layout === 'rail';
  const activeCol = columns.find((col) => col.id === status) ?? columns[0];
  const statusLabel = activeCol?.name ?? 'Todo';
  const statusColor = activeCol?.color || getStatusColor(statusLabel);
  const priorityMeta = getPriorityMeta(priority);
  const parsedDue = parseLocalDate(dueDate);
  const assigneeSet = React.useMemo(() => new Set(assigneeIds), [assigneeIds]);
  const selectedMembers = React.useMemo(
    () => members.filter((m) => assigneeSet.has(m.userId)),
    [members, assigneeSet],
  );

  const rowClass = isRail
    ? 'grid grid-cols-[84px_1fr] items-center gap-2'
    : 'inline-flex items-center';

  const propertiesGrid = (
    <div
      className={cn(
        isRail ? 'space-y-3' : 'flex flex-wrap items-center gap-2',
      )}
    >
      {/* Status */}
      <div className={rowClass}>
        {isRail && <span className="text-xs text-muted-foreground">Status</span>}
        {readOnly ? (
          <Badge
            variant="outline"
            className="h-7 gap-1.5 px-2.5 text-xs font-medium"
            style={{
              backgroundColor: `color-mix(in srgb, ${statusColor} 14%, transparent)`,
              borderColor: `color-mix(in srgb, ${statusColor} 38%, transparent)`,
              color: `color-mix(in srgb, ${statusColor} 68%, var(--foreground))`,
            }}
          >
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: statusColor }}
              aria-hidden="true"
            />
            {statusLabel}
          </Badge>
        ) : (
          <Select
            value={status}
            onValueChange={(value) => onPatchProperty({ status: value })}
            open={statusOpen}
            onOpenChange={onStatusOpenChange}
          >
            <SelectTrigger
              size="sm"
              data-testid="ticket-status-select"
              aria-label="Ticket status"
              className={cn('h-8 text-xs', isRail && 'w-full')}
            >
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {columns.map((col) => (
                <SelectItem key={col.id} value={col.id}>
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: col.color || getStatusColor(col.name),
                      }}
                    />
                    {col.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Priority */}
      <div className={rowClass}>
        {isRail && (
          <span className="text-xs text-muted-foreground">Priority</span>
        )}
        {readOnly ? (
          <Badge
            variant="outline"
            className={cn(
              'h-7 gap-1.5 px-2.5 text-xs font-medium',
              priorityMeta.badgeClass,
            )}
          >
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                priorityMeta.dotClass.replace('animate-pulse', ''),
              )}
              aria-hidden="true"
            />
            {priorityMeta.label}
          </Badge>
        ) : (
          <Select
            value={priority}
            onValueChange={(value) =>
              onPatchProperty({ priority: value as TicketPriority })
            }
            open={priorityOpen}
            onOpenChange={onPriorityOpenChange}
          >
            <SelectTrigger
              size="sm"
              data-testid="ticket-priority-select"
              aria-label="Ticket priority"
              className={cn('h-8 text-xs', isRail && 'w-full')}
            >
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: opt.color }}
                    />
                    {opt.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Assignee */}
      <div className={rowClass}>
        {isRail && (
          <span className="text-xs text-muted-foreground">Assignee</span>
        )}
        {readOnly ? (
          selectedMembers.length === 0 ? (
            <Badge
              variant="outline"
              className="h-7 px-2.5 text-xs font-normal italic text-muted-foreground"
            >
              Unassigned
            </Badge>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              {selectedMembers.map((m) => (
                <Badge
                  key={m.userId}
                  variant="secondary"
                  className="h-7 gap-1.5 px-2 text-xs font-normal"
                >
                  <Avatar className="size-4 shrink-0">
                    <AvatarImage
                      src={resolveUserAvatar(
                        m.user?.image,
                        m.userId || m.email || m.user?.name,
                      )}
                      alt={m.user?.name || ''}
                      className="object-cover"
                    />
                    <AvatarFallback className="text-[8px]">
                      {(m.user?.name || 'U')[0]}
                    </AvatarFallback>
                  </Avatar>
                  <span className="max-w-28 truncate">
                    {m.user?.name || m.email?.split('@')[0] || 'Member'}
                  </span>
                </Badge>
              ))}
            </div>
          )
        ) : (
          <Popover open={assigneeOpen} onOpenChange={onAssigneeOpenChange}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                size="sm"
                data-testid="ticket-assignee-picker"
                disabled={membersLoading}
                className={cn(
                  'h-8 justify-start gap-1.5 text-xs font-normal',
                  isRail && 'w-full',
                  selectedMembers.length === 0 && 'text-muted-foreground',
                )}
              >
                {membersLoading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <UserIcon className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">
                  {selectedMembers.length === 0
                    ? 'Unassigned'
                    : selectedMembers
                        .map(
                          (m) =>
                            m.user?.name?.split(' ')[0] ||
                            m.email?.split('@')[0] ||
                            'Member',
                        )
                        .join(', ')}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-0" align="start">
              <Command>
                <CommandInput placeholder="Search members…" />
                <CommandList>
                  <CommandEmpty>No member found.</CommandEmpty>
                  <CommandGroup>
                    {members.map((m) => {
                      const isSelected = assigneeSet.has(m.userId);
                      return (
                        <CommandItem
                          key={m.userId}
                          value={m.user?.name || m.email || m.userId}
                          onSelect={() => {
                            const next = isSelected
                              ? assigneeIds.filter((id) => id !== m.userId)
                              : [...assigneeIds, m.userId];
                            onPatchProperty({ assigneeIds: next });
                          }}
                        >
                          <Check
                            className={cn(
                              'size-3.5',
                              isSelected ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                          <Avatar className="size-5 shrink-0">
                            <AvatarImage
                              src={resolveUserAvatar(
                                m.user?.image,
                                m.userId || m.email || m.user?.name,
                              )}
                              className="object-cover"
                            />
                            <AvatarFallback className="text-[9px]">
                              {(m.user?.name || 'U')[0]}
                            </AvatarFallback>
                          </Avatar>
                          <span className="flex-1 truncate text-xs">
                            {m.user?.name || m.email}
                          </span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {/* Due Date */}
      <div className={rowClass}>
        {isRail && (
          <span className="text-xs text-muted-foreground">Due Date</span>
        )}
        {readOnly ? (
          <Badge
            variant="outline"
            className={cn(
              'h-7 gap-1.5 px-2.5 text-xs font-normal',
              !parsedDue && 'italic text-muted-foreground',
            )}
          >
            <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
            {parsedDue ? format(parsedDue, 'MMM d, yyyy') : 'No due date'}
          </Badge>
        ) : (
          <div className={cn('flex items-center gap-1', isRail && 'w-full')}>
            <Popover open={dueDateOpen} onOpenChange={onDueDateOpenChange}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="ticket-due-date-picker"
                  className={cn(
                    'h-8 justify-start gap-1.5 text-xs font-normal',
                    isRail && 'flex-1 min-w-0',
                    !parsedDue && 'text-muted-foreground',
                  )}
                >
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {parsedDue ? format(parsedDue, 'MMM d, yyyy') : 'Due date'}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={parsedDue ?? undefined}
                  onSelect={(date) => {
                    onPatchProperty({
                      dueDate: date ? format(date, 'yyyy-MM-dd') : '',
                    });
                    onDueDateOpenChange(false);
                  }}
                />
              </PopoverContent>
            </Popover>
            {parsedDue && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Clear due date"
                    className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
                    onClick={() => onPatchProperty({ dueDate: '' })}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Clear due date
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (!isRail) {
    return propertiesGrid;
  }

  return (
    <div className="space-y-6">
      <section aria-label="Ticket properties" className="space-y-3">
        <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Properties
        </h4>
        {propertiesGrid}
      </section>

      {fileInputRef && onFileChange && onRemoveAttachment && (
        <>
          <Separator />
          <TicketAttachmentsSection
            attachments={attachments}
            readOnly={readOnly}
            canDelete={canDeleteAttachments}
            isUploading={isUploading}
            fileInputRef={fileInputRef}
            onFileChange={onFileChange}
            onAddWebLink={onAddWebLink}
            onRemoveAttachment={onRemoveAttachment}
          />
        </>
      )}

      <TicketMetadataFooter
        watchers={watchers}
        author={author}
        createdAt={createdAt}
        updatedAt={updatedAt}
        readOnly={readOnly}
      />
    </div>
  );
}
