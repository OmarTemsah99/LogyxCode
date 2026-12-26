'use client';

import * as React from 'react';
import { format } from 'date-fns';
import {
  CalendarDays,
  Check,
  Download,
  ExternalLink,
  Loader2,
  Paperclip,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { AddWebLinkPopover } from '@/components/AddWebLinkPopover';
import {
  AttachmentPreviewContent,
  AttachmentTypeIcon,
} from '@/components/AttachmentPreviewContent';
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatAttachmentDisplayName,
  getAttachmentKind,
  isSupportedAttachmentFile,
} from '@/lib/attachment-types';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/components/ui/avatar';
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
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Label } from '@/components/ui/label';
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
import { Switch } from '@/components/ui/switch';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { cn } from '@/lib/utils';
import { TicketPriority } from '@/src/gql/graphql';
import { DynamicTicketRichEditor } from './DynamicTicketRichEditor';
import { TicketHeaderBar } from './TicketHeaderBar';
import {
  type TicketAttachmentItem,
  type TicketColumnItem,
  type TicketMemberItem,
} from './TicketPropertiesPanel';
import {
  PRIORITY_OPTIONS,
  getPriorityColor,
  getStatusColor,
  isImageMime,
  parseLocalDate,
} from './ticket-dialog.types';
import {
  TICKET_DESCRIPTION_MAX_CHARS,
  isBlockNoteFloatingTarget,
} from './ticket-rich-editor.utils';

export interface TicketQuickCreateModalProps {
  open: boolean;
  projectName: string;
  defaultStatus: string;
  columns: TicketColumnItem[];
  members: TicketMemberItem[];
  membersLoading: boolean;
  draftAttachments: TicketAttachmentItem[];
  isUploading: boolean;
  isSaving: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUploadFiles: (files: File[]) => void;
  onAddWebLink?: (url: string, title?: string) => Promise<void> | void;
  onRemoveDraftAttachment: (uploadId: string) => void;
  onUploadInlineImage?: (file: File) => Promise<string>;
  onCreate: (payload: {
    title: string;
    description: string;
    status: string;
    priority: TicketPriority;
    assigneeIds: string[];
    dueDate: Date | null;
    keepOpen: boolean;
  }) => Promise<boolean>;
  onClose: () => void;
}

export function TicketQuickCreateModal({
  open,
  projectName,
  defaultStatus,
  columns,
  members,
  membersLoading,
  draftAttachments,
  isUploading,
  isSaving,
  fileInputRef,
  onFileChange,
  onUploadFiles,
  onAddWebLink,
  onRemoveDraftAttachment,
  onUploadInlineImage,
  onCreate,
  onClose,
}: TicketQuickCreateModalProps): React.ReactElement {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState(
    defaultStatus || columns[0]?.id || '',
  );
  const [priority, setPriority] = React.useState<TicketPriority>(
    TicketPriority.Medium,
  );
  const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
  const [dueDate, setDueDate] = React.useState('');
  const [createMore, setCreateMore] = React.useState(false);
  const [instanceKey, setInstanceKey] = React.useState(0);
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  const [viewingDraft, setViewingDraft] = React.useState<
    TicketAttachmentItem['upload'] | null
  >(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const dragDepthRef = React.useRef(0);

  React.useEffect(() => {
    if (open) {
      setTitle('');
      setDescription('');
      setStatus(defaultStatus || columns[0]?.id || '');
      setPriority(TicketPriority.Medium);
      setAssigneeIds([]);
      setDueDate('');
      setInstanceKey((k) => k + 1);
      setIsDragging(false);
      dragDepthRef.current = 0;
    }
  }, [open, defaultStatus, columns]);

  const activeCol = columns.find((col) => col.id === status) ?? columns[0];
  const statusColor =
    activeCol?.color || getStatusColor(activeCol?.name ?? 'Todo');
  const priorityColor = getPriorityColor(priority);
  const parsedDue = parseLocalDate(dueDate);
  const assigneeSet = React.useMemo(() => new Set(assigneeIds), [assigneeIds]);

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      toast.error('Title must be at least 3 characters.');
      return;
    }
    if (description.length > TICKET_DESCRIPTION_MAX_CHARS) {
      toast.error(
        `Description must be at most ${TICKET_DESCRIPTION_MAX_CHARS} characters.`,
      );
      return;
    }

    const ok = await onCreate({
      title: trimmedTitle,
      description,
      status: status || columns[0]?.id || '',
      priority,
      assigneeIds,
      dueDate: parseLocalDate(dueDate),
      keepOpen: createMore,
    });

    if (ok && createMore) {
      setTitle('');
      setDescription('');
      setAssigneeIds([]);
      setDueDate('');
      setInstanceKey((k) => k + 1);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        onInteractOutside={(e) => {
          if (isBlockNoteFloatingTarget(e.target)) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (isBlockNoteFloatingTarget(e.target)) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (document.querySelector('.bn-suggestion-menu')) {
            e.preventDefault();
          }
        }}
        onDragEnter={(e) => {
          if (!Array.from(e.dataTransfer.types ?? []).includes('Files')) return;
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types ?? []).includes('Files')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={(e) => {
          if (!Array.from(e.dataTransfer.types ?? []).includes('Files')) return;
          e.preventDefault();
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) setIsDragging(false);
        }}
        onDrop={(e) => {
          const files = Array.from(e.dataTransfer.files);
          if (files.length === 0) return;
          e.preventDefault();
          dragDepthRef.current = 0;
          setIsDragging(false);
          onUploadFiles(files);
        }}
        onPaste={(e) => {
          const files = Array.from(e.clipboardData?.items ?? [])
            .filter((item) => item.kind === 'file')
            .map((item) => item.getAsFile())
            .filter(
              (file): file is File =>
                file !== null && isSupportedAttachmentFile(file),
            );
          if (files.length === 0) return;
          e.preventDefault();
          onUploadFiles(files);
        }}
        className="flex max-h-[min(85dvh,calc(100dvh-2rem))] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden border-border bg-background p-0 shadow-2xl sm:max-w-[640px]"
      >
        <div
          className="h-0.75 w-full shrink-0 transition-colors duration-300"
          style={{ backgroundColor: priorityColor }}
        />

        {isDragging && (
          <div className="pointer-events-none absolute inset-3 z-50 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-popover/90 backdrop-blur-sm">
            <Paperclip className="size-7 text-primary" aria-hidden="true" />
            <p className="text-sm font-semibold">
              Drop images, videos, PDFs, HTML, or text files to attach
            </p>
          </div>
        )}

        <TicketHeaderBar
          projectName={projectName}
          statusLabel={activeCol?.name ?? 'Todo'}
          statusColor={statusColor}
          isCreateMode
          watcherCount={0}
          isWatching={false}
          titleSlot={<DialogTitle className="sr-only">Create Ticket</DialogTitle>}
          onClose={onClose}
        />

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <Label htmlFor="quick-create-title" className="sr-only">
              Ticket title
            </Label>
            <Input
              id="quick-create-title"
              data-testid="ticket-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="Ticket title…"
              autoFocus
              className="h-11 border-transparent bg-transparent px-1 text-lg font-bold shadow-none hover:border-border/70 focus-visible:border-ring focus-visible:bg-input-bg"
            />
          </div>

          <DynamicTicketRichEditor
            editorKey={`create-${instanceKey}`}
            value={description}
            onChange={setDescription}
            uploadImage={onUploadInlineImage}
            placeholder="Add details, headers, checklists, or type / for commands…"
          />

          {/* Draft Attachments preview strip */}
          {draftAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {draftAttachments.map((att) => {
                const kind = getAttachmentKind(
                  att.upload.mimeType,
                  att.upload.filename,
                );
                const label = formatAttachmentDisplayName(
                  att.upload.filename,
                  kind,
                );
                return (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 py-1 pl-1.5 pr-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setViewingDraft(att.upload)}
                      className="inline-flex items-center gap-1.5 rounded-sm text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {isImageMime(att.upload.mimeType) ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={att.upload.url}
                          alt={label}
                          className="size-6 rounded object-cover"
                        />
                      ) : (
                        <AttachmentTypeIcon
                          kind={kind}
                          className="size-4 shrink-0 text-primary"
                        />
                      )}
                      <span className="max-w-36 truncate">{label}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${label}`}
                      onClick={() => onRemoveDraftAttachment(att.upload.id)}
                      className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Horizontal Interactive Properties Pill Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger
                size="sm"
                data-testid="ticket-status-select"
                aria-label="New ticket status"
                className="h-8 text-xs"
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

            <Select
              value={priority}
              onValueChange={(value) => setPriority(value as TicketPriority)}
            >
              <SelectTrigger
                size="sm"
                data-testid="ticket-priority-select"
                aria-label="New ticket priority"
                className="h-8 text-xs"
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

            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  role="combobox"
                  data-testid="ticket-assignee-picker"
                  disabled={membersLoading}
                  className={cn(
                    'h-8 gap-1.5 text-xs font-normal',
                    assigneeIds.length === 0 && 'text-muted-foreground',
                  )}
                >
                  <UserIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {assigneeIds.length > 0
                      ? `${assigneeIds.length} assigned`
                      : 'Assignee'}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-60 p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search members…" />
                  <CommandList>
                    <CommandEmpty>No member found.</CommandEmpty>
                    <CommandGroup>
                      {members.map((m) => {
                        const selected = assigneeSet.has(m.userId);
                        return (
                          <CommandItem
                            key={m.userId}
                            value={m.user?.name || m.email || m.userId}
                            onSelect={() =>
                              setAssigneeIds((prev) =>
                                selected
                                  ? prev.filter((id) => id !== m.userId)
                                  : [...prev, m.userId],
                              )
                            }
                          >
                            <Check
                              className={cn(
                                'size-3.5',
                                selected ? 'opacity-100' : 'opacity-0',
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
                            <span className="truncate text-xs">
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

            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="ticket-due-date-picker"
                  className={cn(
                    'h-8 gap-1.5 text-xs font-normal',
                    !parsedDue && 'text-muted-foreground',
                  )}
                >
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {parsedDue ? format(parsedDue, 'MMM d') : 'Due date'}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={parsedDue ?? undefined}
                  onSelect={(date) => {
                    setDueDate(date ? format(date, 'yyyy-MM-dd') : '');
                    setCalendarOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>

            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept={ATTACHMENT_ACCEPT_ATTR}
              multiple
              onChange={onFileChange}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 gap-1.5 text-xs font-normal text-muted-foreground hover:text-foreground"
            >
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Paperclip className="size-3.5" aria-hidden="true" />
              )}
              <span>Attach</span>
            </Button>
            {onAddWebLink && (
              <AddWebLinkPopover
                variant="pill"
                label="Link"
                disabled={isUploading}
                onAddLink={onAddWebLink}
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/35 px-5 py-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <Switch
              size="sm"
              checked={createMore}
              onCheckedChange={setCreateMore}
              aria-label="Create more toggle"
            />
            <span>Create more</span>
          </label>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSaving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="create-ticket-submit"
              disabled={title.trim().length < 3 || isSaving}
              onClick={() => void handleSubmit()}
              className="gap-1.5"
            >
              {isSaving && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{isSaving ? 'Creating…' : 'Create Ticket'}</span>
              <Kbd className="ml-0.5 bg-primary-foreground/20 text-primary-foreground">
                ⌘↵
              </Kbd>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog
      open={Boolean(viewingDraft)}
      onOpenChange={(next) => !next && setViewingDraft(null)}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col border-border bg-background p-4 sm:max-w-4xl">
        <DialogHeader className="flex flex-row items-center justify-between gap-2 border-b border-border/40 pb-2 pr-8">
          <DialogTitle className="min-w-0 truncate text-sm font-semibold">
            {viewingDraft
              ? formatAttachmentDisplayName(
                  viewingDraft.filename,
                  getAttachmentKind(viewingDraft.mimeType, viewingDraft.filename),
                )
              : 'Attachment Preview'}
          </DialogTitle>
          {viewingDraft && (
            <div className="flex shrink-0 items-center gap-1.5">
              <Button asChild type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
                <a
                  href={viewingDraft.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Open
                </a>
              </Button>
              <Button asChild type="button" variant="ghost" size="sm" className="h-7 gap-1.5 text-xs">
                <a href={viewingDraft.url} download={viewingDraft.filename}>
                  <Download className="size-3.5" aria-hidden="true" />
                  Download
                </a>
              </Button>
            </div>
          )}
        </DialogHeader>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto py-2">
          {viewingDraft && (
            <AttachmentPreviewContent
              url={viewingDraft.url}
              filename={viewingDraft.filename}
              mimeType={viewingDraft.mimeType}
              size={viewingDraft.size}
              variant="dialog"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  </>
  );
}
