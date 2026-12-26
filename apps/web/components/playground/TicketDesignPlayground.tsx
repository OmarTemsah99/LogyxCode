'use client';

import * as React from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import {
  CalendarDays,
  Check,
  Columns2,
  ExternalLink,
  FileText,
  Flag,
  LayoutPanelLeft,
  Maximize2,
  MessageSquare,
  Minimize2,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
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
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { DynamicTicketRichEditor } from '@/components/KanbanBoard/TicketDialog/DynamicTicketRichEditor';
import { TicketHeaderBar } from '@/components/KanbanBoard/TicketDialog/TicketHeaderBar';
import {
  PRIORITY_OPTIONS,
  getPriorityMeta,
  parseLocalDate,
} from '@/components/KanbanBoard/TicketDialog/ticket-dialog.types';
import {
  isShortcutBlockedTarget,
  useTicketShortcuts,
} from '@/components/KanbanBoard/TicketDialog/useTicketShortcuts';
import { cn } from '@/lib/utils';
import { TicketPriority } from '@/src/gql/graphql';
import {
  AVAILABLE_PLAYGROUND_LINKS,
  INITIAL_PLAYGROUND_TICKETS,
  PLAYGROUND_COLUMNS,
  PLAYGROUND_CURRENT_USER_ID,
  PLAYGROUND_MEMBERS,
  PLAYGROUND_PROJECT_NAME,
  type PlaygroundAttachment,
  type PlaygroundTicket,
} from './ticket-playground-mock';

type DesignDirection = 'A' | 'B' | 'C';
type PlaygroundMode = 'details' | 'create' | 'viewer';
type PeekLayout = 'side' | 'center' | 'full';

const DIRECTION_INFO: Record<
  DesignDirection,
  {
    name: string;
    subtitle: string;
    bestFor: string;
    createLabel: string;
    detailLabel: string;
    saveLabel: string;
  }
> = {
  A: {
    name: 'Direction A — Linear Split',
    subtitle: 'Compact Quick-Create + Clean 70/30 Detail Modal',
    bestFor: 'Focused reading, deep RFC context, zero duplicated fields',
    createLabel: 'Compact 620px modal + horizontal property bar',
    detailLabel: 'Centered 70/30 two-column modal',
    saveLabel: 'Optimistic property updates + blur auto-save',
  },
  B: {
    name: 'Direction B — Notion / Plane Peek',
    subtitle: 'Live Side Peek Drawer with Center / Full Expand',
    bestFor: 'High-speed Kanban grooming & jumping card-to-card (j/k)',
    createLabel: 'Opens straight in active Side Peek drawer',
    detailLabel: 'Right drawer keeping board visible & interactive',
    saveLabel: 'Live optimistic updates without closing board',
  },
  C: {
    name: 'Direction C — Hybrid Best-of-Both',
    subtitle: 'Linear Quick-Create + Switchable Side Peek ↔ 70/30 Modal',
    bestFor: 'Fast capture + fast Kanban triage + roomy deep-spec editing',
    createLabel: 'Compact Linear Quick-Create + "Create more"',
    detailLabel: 'Side Peek on Kanban, expandable to 70/30 Center Modal',
    saveLabel: 'Optimistic properties + Connected Knowledge strip',
  },
};

function getMember(id: string) {
  return (
    PLAYGROUND_MEMBERS.find((member) => member.id === id) ??
    PLAYGROUND_MEMBERS[0]!
  );
}

function getColumn(statusId: string) {
  return (
    PLAYGROUND_COLUMNS.find((col) => col.id === statusId) ??
    PLAYGROUND_COLUMNS[0]!
  );
}

function StatusPill({
  name,
  color,
}: {
  readonly name: string;
  readonly color: string;
}): React.ReactElement {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${color} 38%, transparent)`,
        color: `color-mix(in srgb, ${color} 68%, var(--foreground))`,
      }}
    >
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      {name}
    </span>
  );
}

function PriorityPill({
  priority,
}: {
  readonly priority: TicketPriority;
}): React.ReactElement {
  const meta = getPriorityMeta(priority);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium',
        meta.badgeClass,
      )}
    >
      <span
        className={cn(
          'size-2 shrink-0 rounded-full',
          meta.dotClass.replace('animate-pulse', ''),
        )}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}

interface PropertyPickersState {
  statusOpen: boolean;
  setStatusOpen: (open: boolean) => void;
  priorityOpen: boolean;
  setPriorityOpen: (open: boolean) => void;
  assigneeOpen: boolean;
  setAssigneeOpen: (open: boolean) => void;
  dueDateOpen: boolean;
  setDueDateOpen: (open: boolean) => void;
  openOnly: (target: 'status' | 'priority' | 'assignee' | 'dueDate') => void;
}

function usePropertyPickers(): PropertyPickersState {
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [priorityOpen, setPriorityOpen] = React.useState(false);
  const [assigneeOpen, setAssigneeOpen] = React.useState(false);
  const [dueDateOpen, setDueDateOpen] = React.useState(false);

  const openOnly = React.useCallback(
    (target: 'status' | 'priority' | 'assignee' | 'dueDate') => {
      setStatusOpen(target === 'status');
      setPriorityOpen(target === 'priority');
      setAssigneeOpen(target === 'assignee');
      setDueDateOpen(target === 'dueDate');
    },
    [],
  );

  return {
    statusOpen,
    setStatusOpen,
    priorityOpen,
    setPriorityOpen,
    assigneeOpen,
    setAssigneeOpen,
    dueDateOpen,
    setDueDateOpen,
    openOnly,
  };
}

// ---------------------------------------------------------------------------
// Reusable Quick-Create Surface (Directions A & C)
// ---------------------------------------------------------------------------

function QuickCreateSurface({
  pickers,
  titleSlot,
  onCancel,
  onCreate,
}: {
  readonly pickers: PropertyPickersState;
  readonly titleSlot?: React.ReactNode;
  readonly onCancel: () => void;
  readonly onCreate: (payload: {
    title: string;
    description: string;
    status: string;
    priority: TicketPriority;
    assigneeIds: string[];
    dueDate: string;
    keepOpen: boolean;
  }) => void;
}): React.ReactElement {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState(PLAYGROUND_COLUMNS[0]!.id);
  const [priority, setPriority] = React.useState<TicketPriority>(
    TicketPriority.Medium,
  );
  const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
  const [dueDate, setDueDate] = React.useState('');
  const [createMore, setCreateMore] = React.useState(false);

  const selectedCol = getColumn(status);
  const parsedDate = parseLocalDate(dueDate);

  const submit = () => {
    if (!title.trim()) {
      toast.error('Enter a ticket title first');
      return;
    }
    onCreate({
      title: title.trim(),
      description,
      status,
      priority,
      assigneeIds,
      dueDate,
      keepOpen: createMore,
    });
    if (createMore) {
      setTitle('');
      setDescription('');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[640px] overflow-hidden rounded-xl border border-border bg-card shadow-xl">
      <TicketHeaderBar
        projectName={PLAYGROUND_PROJECT_NAME}
        statusLabel="New Ticket"
        statusColor={selectedCol.color}
        isCreateMode
        watcherCount={0}
        isWatching={false}
        titleSlot={titleSlot}
        onClose={onCancel}
      />

      <div className="space-y-4 p-5">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Ticket title…"
          aria-label="New ticket title"
          className="h-11 border-transparent bg-transparent px-1 text-lg font-bold shadow-none hover:border-border/70 focus-visible:border-ring focus-visible:bg-input-bg"
        />

        <DynamicTicketRichEditor
          editorKey="playground-create"
          value={description}
          onChange={setDescription}
          placeholder="Add details, headers, checklists, or type / for commands…"
        />

        {/* Horizontal Interactive Properties Pill Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Select
            value={status}
            onValueChange={setStatus}
            open={pickers.statusOpen}
            onOpenChange={pickers.setStatusOpen}
          >
            <SelectTrigger
              size="sm"
              aria-label="New ticket status"
              className="h-8 gap-1.5 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PLAYGROUND_COLUMNS.map((col) => (
                <SelectItem key={col.id} value={col.id}>
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: col.color }}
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
            open={pickers.priorityOpen}
            onOpenChange={pickers.setPriorityOpen}
          >
            <SelectTrigger
              size="sm"
              aria-label="New ticket priority"
              className="h-8 gap-1.5 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: opt.color }}
                    />
                    {opt.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Popover
            open={pickers.assigneeOpen}
            onOpenChange={pickers.setAssigneeOpen}
          >
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs">
                <UserIcon className="size-3.5" aria-hidden="true" />
                {assigneeIds.length > 0
                  ? `${assigneeIds.length} assigned`
                  : 'Assignee'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-60 p-0" align="start">
              <Command>
                <CommandInput placeholder="Assign member…" />
                <CommandList>
                  <CommandEmpty>No member found.</CommandEmpty>
                  <CommandGroup>
                    {PLAYGROUND_MEMBERS.map((member) => {
                      const active = assigneeIds.includes(member.id);
                      return (
                        <CommandItem
                          key={member.id}
                          value={member.name}
                          onSelect={() => {
                            setAssigneeIds((prev) =>
                              active
                                ? prev.filter((id) => id !== member.id)
                                : [...prev, member.id],
                            );
                          }}
                        >
                          <Check
                            className={cn(
                              'size-3.5',
                              active ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                          <span>{member.name}</span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>

          <Popover
            open={pickers.dueDateOpen}
            onOpenChange={pickers.setDueDateOpen}
          >
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {parsedDate ? format(parsedDate, 'MMM d') : 'Due date'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={parsedDate ?? undefined}
                onSelect={(date) => {
                  setDueDate(date ? format(date, 'yyyy-MM-dd') : '');
                  pickers.setDueDateOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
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
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" onClick={submit} disabled={!title.trim()}>
            <span>Create Ticket</span>
            <Kbd className="ml-1 bg-primary-foreground/20 text-primary-foreground">
              ⌘↵
            </Kbd>
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reusable Detail / Edit Surface (Adapts cleanly to 70/30 Modal or Side Peek)
// ---------------------------------------------------------------------------

function TicketDetailSurface({
  ticket,
  layout,
  readOnly,
  pickers,
  leadingAction,
  titleSlot,
  onUpdateTicket,
  onToggleWatch,
  onDuplicate,
  onDelete,
  onAddComment,
  onAttachFiles,
  onRemoveAttachment,
  onToggleLink,
  onClose,
}: {
  readonly ticket: PlaygroundTicket;
  readonly layout: 'split' | 'compact';
  readonly readOnly: boolean;
  readonly pickers: PropertyPickersState;
  readonly leadingAction?: React.ReactNode;
  readonly titleSlot?: React.ReactNode;
  readonly onUpdateTicket: (patch: Partial<PlaygroundTicket>) => void;
  readonly onToggleWatch: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
  readonly onAddComment: (text: string) => void;
  readonly onAttachFiles: (files: File[]) => void;
  readonly onRemoveAttachment: (attId: string) => void;
  readonly onToggleLink: (linkId: string) => void;
  readonly onClose: () => void;
}): React.ReactElement {
  const [commentText, setCommentText] = React.useState('');
  const [isDragging, setIsDragging] = React.useState(false);
  const [saveState, setSaveState] = React.useState<'saved' | 'saving'>('saved');
  const dragDepth = React.useRef(0);
  const saveTimerRef = React.useRef<number | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const triggerOptimisticSave = (patch: Partial<PlaygroundTicket>) => {
    setSaveState('saving');
    onUpdateTicket({ ...patch, updatedAt: new Date() });
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setSaveState('saved');
    }, 450);
  };

  const column = getColumn(ticket.status);
  const author = getMember(ticket.authorId);
  const isWatching = ticket.watcherIds.includes(PLAYGROUND_CURRENT_USER_ID);
  const parsedDue = parseLocalDate(ticket.dueDate);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (readOnly || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (readOnly || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    onAttachFiles(files);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const files = Array.from(e.clipboardData?.items ?? [])
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (files.length === 0) return;
    e.preventDefault();
    onAttachFiles(files);
  };

  const propertiesContent = (
    <div className={cn('space-y-4', layout === 'compact' && 'space-y-3')}>
      <div
        className={cn(
          layout === 'compact'
            ? 'flex flex-wrap items-center gap-2'
            : 'space-y-3',
        )}
      >
        {/* Status */}
        <div
          className={cn(
            layout === 'split' && 'grid grid-cols-[84px_1fr] items-center gap-2',
          )}
        >
          {layout === 'split' && (
            <span className="text-xs text-muted-foreground">Status</span>
          )}
          {readOnly ? (
            <StatusPill name={column.name} color={column.color} />
          ) : (
            <Select
              value={ticket.status}
              onValueChange={(value) => triggerOptimisticSave({ status: value })}
              open={pickers.statusOpen}
              onOpenChange={pickers.setStatusOpen}
            >
              <SelectTrigger
                size="sm"
                aria-label="Ticket status"
                className={cn(
                  'h-8 text-xs',
                  layout === 'split' && 'w-full',
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PLAYGROUND_COLUMNS.map((col) => (
                  <SelectItem key={col.id} value={col.id}>
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: col.color }}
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
        <div
          className={cn(
            layout === 'split' && 'grid grid-cols-[84px_1fr] items-center gap-2',
          )}
        >
          {layout === 'split' && (
            <span className="text-xs text-muted-foreground">Priority</span>
          )}
          {readOnly ? (
            <PriorityPill priority={ticket.priority} />
          ) : (
            <Select
              value={ticket.priority}
              onValueChange={(value) =>
                triggerOptimisticSave({ priority: value as TicketPriority })
              }
              open={pickers.priorityOpen}
              onOpenChange={pickers.setPriorityOpen}
            >
              <SelectTrigger
                size="sm"
                aria-label="Ticket priority"
                className={cn(
                  'h-8 text-xs',
                  layout === 'split' && 'w-full',
                )}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Flag className="size-3 shrink-0" />
                  <SelectValue />
                </span>
              </SelectTrigger>
              <SelectContent>
                {PRIORITY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full"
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
        <div
          className={cn(
            layout === 'split' && 'grid grid-cols-[84px_1fr] items-center gap-2',
          )}
        >
          {layout === 'split' && (
            <span className="text-xs text-muted-foreground">Assignee</span>
          )}
          {readOnly ? (
            <div className="flex flex-wrap items-center gap-1">
              {ticket.assigneeIds.length === 0 ? (
                <span className="rounded-sm border border-border bg-muted/50 px-2 py-0.5 text-[11px] italic text-muted-foreground">
                  Unassigned
                </span>
              ) : (
                ticket.assigneeIds.map((id) => {
                  const member = getMember(id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 text-[11px]"
                    >
                      {member.name}
                    </span>
                  );
                })
              )}
            </div>
          ) : (
            <Popover
              open={pickers.assigneeOpen}
              onOpenChange={pickers.setAssigneeOpen}
            >
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-8 justify-start text-xs font-normal',
                    layout === 'split' && 'w-full',
                  )}
                >
                  <UserIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {ticket.assigneeIds.length === 0
                      ? 'Unassigned'
                      : ticket.assigneeIds
                          .map((id) => getMember(id).name.split(' ')[0])
                          .join(', ')}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-60 p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search members…" />
                  <CommandList>
                    <CommandEmpty>No member found.</CommandEmpty>
                    <CommandGroup>
                      {PLAYGROUND_MEMBERS.map((member) => {
                        const selected = ticket.assigneeIds.includes(member.id);
                        return (
                          <CommandItem
                            key={member.id}
                            value={member.name}
                            onSelect={() => {
                              triggerOptimisticSave({
                                assigneeIds: selected
                                  ? ticket.assigneeIds.filter(
                                      (id) => id !== member.id,
                                    )
                                  : [...ticket.assigneeIds, member.id],
                              });
                            }}
                          >
                            <Check
                              className={cn(
                                'size-3.5',
                                selected ? 'opacity-100' : 'opacity-0',
                              )}
                            />
                            <span>{member.name}</span>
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
        <div
          className={cn(
            layout === 'split' && 'grid grid-cols-[84px_1fr] items-center gap-2',
          )}
        >
          {layout === 'split' && (
            <span className="text-xs text-muted-foreground">Due Date</span>
          )}
          {readOnly ? (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium">
              <CalendarDays className="size-3" aria-hidden="true" />
              {parsedDue ? format(parsedDue, 'MMM d, yyyy') : 'No due date'}
            </span>
          ) : (
            <Popover
              open={pickers.dueDateOpen}
              onOpenChange={pickers.setDueDateOpen}
            >
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-8 justify-start text-xs font-normal',
                    layout === 'split' && 'w-full',
                    !parsedDue && 'text-muted-foreground',
                  )}
                >
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {parsedDue ? format(parsedDue, 'MMM d, yyyy') : 'No due date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={parsedDue ?? undefined}
                  onSelect={(date) => {
                    triggerOptimisticSave({
                      dueDate: date ? format(date, 'yyyy-MM-dd') : '',
                    });
                    pickers.setDueDateOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      {/* Author + Timestamps (Split Rail footer) */}
      {layout === 'split' && (
        <>
          <div className="space-y-2 border-t border-border/70 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Attachments ({ticket.attachments.length})
              </span>
              {!readOnly && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    className="hidden"
                    accept="image/*,video/*"
                    multiple
                    onChange={(e) => {
                      const files = e.target.files
                        ? Array.from(e.target.files)
                        : [];
                      if (files.length > 0) onAttachFiles(files);
                      e.target.value = '';
                    }}
                  />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="size-6"
                        aria-label="Add attachment"
                        onClick={() => fileRef.current?.click()}
                      >
                        <Paperclip className="size-3.5" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      Upload, drop, or paste image
                    </TooltipContent>
                  </Tooltip>
                </>
              )}
            </div>
            {ticket.attachments.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {ticket.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="group relative overflow-hidden rounded-md border border-border bg-muted/40"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.url}
                      alt={att.filename}
                      className="h-20 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-1 px-1.5 py-1 text-[10px] text-muted-foreground">
                      <span className="truncate">{att.filename}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          aria-label={`Remove ${att.filename}`}
                          onClick={() => onRemoveAttachment(att.id)}
                          className="rounded p-0.5 hover:bg-muted hover:text-destructive"
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] italic text-muted-foreground">
                Drop or paste screenshots anywhere here.
              </p>
            )}
          </div>

          <div className="space-y-1.5 border-t border-border/70 pt-3 text-[11px] text-muted-foreground tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span>Author</span>
              <span className="font-medium text-foreground truncate">
                {author.name}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Created</span>
              <span>
                {formatDistanceToNow(ticket.createdAt, { addSuffix: true })}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Updated</span>
              <span>
                {saveState === 'saving'
                  ? 'Saving…'
                  : formatDistanceToNow(ticket.updatedAt, { addSuffix: true })}
              </span>
            </div>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap gap-x-2.5 gap-y-1.5 border-t border-border/70 pt-3 text-[10px] text-muted-foreground">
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
        </>
      )}
    </div>
  );

  const mainColumn = (
    <div className="min-w-0 flex-1 space-y-6 p-5 sm:p-6">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
          <span>{ticket.key}</span>
          {!readOnly && (
            <span className="font-sans">
              {saveState === 'saving' ? 'Saving…' : 'Auto-saved'}
            </span>
          )}
        </div>
        {readOnly ? (
          <h3 className="text-xl font-bold tracking-tight text-foreground">
            {ticket.title}
          </h3>
        ) : (
          <Input
            value={ticket.title}
            onChange={(e) => triggerOptimisticSave({ title: e.target.value })}
            aria-label="Ticket title"
            className="h-auto border-transparent bg-transparent px-1 py-1 text-xl font-bold tracking-tight shadow-none hover:border-border/70 focus-visible:border-ring focus-visible:bg-input-bg"
          />
        )}
      </div>

      {layout === 'compact' && propertiesContent}

      <div className="space-y-2">
        <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Description
        </h4>
        <DynamicTicketRichEditor
          editorKey={`playground-${ticket.id}`}
          value={ticket.description}
          onChange={(next) => triggerOptimisticSave({ description: next })}
          readOnly={readOnly}
        />
      </div>

      {/* Connected Knowledge Strip (Docs + Fokeras promoted out of sidebar bottom) */}
      <div className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Connected Knowledge ({ticket.linkedItems.length})
          </h4>
          {!readOnly && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs">
                  <Plus className="size-3" aria-hidden="true" />
                  Link Doc / Fokera
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-1.5" align="end">
                <div className="space-y-1">
                  {AVAILABLE_PLAYGROUND_LINKS.map((item) => {
                    const linked = ticket.linkedItems.some(
                      (l) => l.id === item.id,
                    );
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onToggleLink(item.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {item.kind === 'doc' ? (
                            <FileText className="size-3.5 shrink-0 text-primary" />
                          ) : (
                            <Zap className="size-3.5 shrink-0 text-warning" />
                          )}
                          <span className="truncate">{item.title}</span>
                        </span>
                        {linked && (
                          <Check className="size-3.5 shrink-0 text-success" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {ticket.linkedItems.length === 0 ? (
            <span className="text-xs italic text-muted-foreground">
              No linked RFC documents or Thoughts Board Fokeras yet.
            </span>
          ) : (
            ticket.linkedItems.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium"
              >
                {item.kind === 'doc' ? (
                  <FileText className="size-3.5 shrink-0 text-primary" />
                ) : (
                  <Zap className="size-3.5 shrink-0 text-warning" />
                )}
                <span className="truncate max-w-[200px]">{item.title}</span>
                <ExternalLink
                  className="size-3 text-muted-foreground"
                  aria-hidden="true"
                />
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={`Unlink ${item.title}`}
                    onClick={() => onToggleLink(item.id)}
                    className="ml-0.5 text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>
      </div>

      {/* Compact-mode attachments + timestamps */}
      {layout === 'compact' && (
        <div className="space-y-2 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
          <div className="flex items-center justify-between gap-2">
            <span>
              Created by <strong className="text-foreground">{author.name}</strong>{' '}
              · {formatDistanceToNow(ticket.createdAt, { addSuffix: true })}
            </span>
            <span>
              {ticket.attachments.length}{' '}
              {ticket.attachments.length === 1 ? 'attachment' : 'attachments'}
            </span>
          </div>
          {ticket.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {ticket.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-1.5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={att.filename}
                    className="size-8 rounded object-cover"
                  />
                  <span className="max-w-[140px] truncate text-[11px] text-foreground">
                    {att.filename}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Comments */}
      <div className="space-y-3 border-t border-border/70 pt-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          <MessageSquare className="size-3" aria-hidden="true" />
          Comments ({ticket.comments.length})
        </div>

        <div className="space-y-2.5">
          {ticket.comments.map((comment) => {
            const commentAuthor = getMember(comment.authorId);
            return (
              <div
                key={comment.id}
                className="flex gap-2.5 rounded-lg border border-border/70 bg-muted/20 p-3"
              >
                <Avatar className="size-6 shrink-0">
                  <AvatarFallback className="text-[10px]">
                    {commentAuthor.initials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {commentAuthor.name}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatDistanceToNow(comment.createdAt, {
                        addSuffix: true,
                      })}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-foreground/90">
                    {comment.content}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {!readOnly && (
          <div className="space-y-2">
            <Textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment… (⌘↵ to post)"
              rows={2}
              onKeyDown={(e) => {
                if (
                  (e.metaKey || e.ctrlKey) &&
                  e.key === 'Enter' &&
                  commentText.trim()
                ) {
                  e.preventDefault();
                  onAddComment(commentText.trim());
                  setCommentText('');
                }
              }}
              className="min-h-[68px] text-xs"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={!commentText.trim()}
                onClick={() => {
                  onAddComment(commentText.trim());
                  setCommentText('');
                }}
              >
                <Send className="size-3.5" aria-hidden="true" />
                Post Comment
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={(e) => {
        if (!readOnly && e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
        }
      }}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPaste={handlePaste}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl"
    >
      {isDragging && !readOnly && (
        <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-popover/90 backdrop-blur-sm">
          <Paperclip className="size-7 text-primary" aria-hidden="true" />
          <p className="text-sm font-semibold">
            Drop images to preview attachment
          </p>
        </div>
      )}

      <TicketHeaderBar
        projectName={PLAYGROUND_PROJECT_NAME}
        statusLabel={column.name}
        statusColor={column.color}
        isCreateMode={false}
        readOnly={readOnly}
        ticketId={ticket.id}
        watcherCount={ticket.watcherIds.length}
        isWatching={isWatching}
        canDelete
        leadingAction={leadingAction}
        titleSlot={titleSlot}
        onStatusClick={() => pickers.openOnly('status')}
        onCopyLink={() => {
          void navigator.clipboard
            ?.writeText(
              `${window.location.origin}/workspace?view=kanban&ticketId=${ticket.id}`,
            )
            .catch(() => {});
          toast.success('Sample ticket link copied');
        }}
        onCopyId={() => {
          void navigator.clipboard?.writeText(ticket.id).catch(() => {});
          toast.success(`Copied ${ticket.id}`);
        }}
        onToggleWatch={onToggleWatch}
        onDuplicate={onDuplicate}
        onRequestDelete={onDelete}
        onClose={onClose}
      />

      <div
        className={cn(
          'flex min-h-0 flex-1 overflow-y-auto',
          layout === 'split' ? 'flex-col lg:flex-row' : 'flex-col',
        )}
      >
        {mainColumn}
        {layout === 'split' && (
          <aside className="w-full shrink-0 border-t border-border bg-muted/20 p-5 lg:w-72 lg:border-t-0 lg:border-l">
            <h4 className="mb-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Properties
            </h4>
            {propertiesContent}
          </aside>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Playground
// ---------------------------------------------------------------------------

export function TicketDesignPlayground(): React.ReactElement {
  const [direction, setDirection] = React.useState<DesignDirection>('C');
  const [mode, setMode] = React.useState<PlaygroundMode>('details');
  const [peekLayout, setPeekLayout] = React.useState<PeekLayout>('side');
  const [overlayOpen, setOverlayOpen] = React.useState(false);
  const [tickets, setTickets] = React.useState<PlaygroundTicket[]>(
    INITIAL_PLAYGROUND_TICKETS,
  );
  const [selectedId, setSelectedId] = React.useState<string>(
    INITIAL_PLAYGROUND_TICKETS[0]!.id,
  );

  const pickers = usePropertyPickers();

  const activeTicket =
    tickets.find((ticket) => ticket.id === selectedId) ?? tickets[0]!;
  const readOnly = mode === 'viewer';

  const handleUpdateTicket = (patch: Partial<PlaygroundTicket>) => {
    setTickets((prev) =>
      prev.map((item) =>
        item.id === activeTicket.id ? { ...item, ...patch } : item,
      ),
    );
  };

  const handleToggleWatch = () => {
    const watching = activeTicket.watcherIds.includes(
      PLAYGROUND_CURRENT_USER_ID,
    );
    handleUpdateTicket({
      watcherIds: watching
        ? activeTicket.watcherIds.filter(
            (id) => id !== PLAYGROUND_CURRENT_USER_ID,
          )
        : [...activeTicket.watcherIds, PLAYGROUND_CURRENT_USER_ID],
    });
    toast.success(watching ? 'Unwatched ticket' : 'Watching ticket');
  };

  const handleDuplicate = () => {
    const clone: PlaygroundTicket = {
      ...activeTicket,
      id: `tkt-copy-${Date.now()}`,
      key: `COR-${108 + tickets.length}`,
      title: `${activeTicket.title} (Copy)`,
      createdAt: new Date(),
      updatedAt: new Date(),
      comments: [],
    };
    setTickets((prev) => [clone, ...prev]);
    setSelectedId(clone.id);
    toast.success(`Duplicated as ${clone.key}`);
  };

  const handleDelete = () => {
    if (tickets.length <= 1) {
      toast.info('Keeping the last sample ticket in playground');
      return;
    }
    const next = tickets.filter((t) => t.id !== activeTicket.id);
    setTickets(next);
    setSelectedId(next[0]!.id);
    toast.success(`Removed ${activeTicket.key} from playground`);
  };

  const handleCreate = (payload: {
    title: string;
    description: string;
    status: string;
    priority: TicketPriority;
    assigneeIds: string[];
    dueDate: string;
    keepOpen: boolean;
  }) => {
    const created: PlaygroundTicket = {
      id: `tkt-${Date.now()}`,
      key: `COR-${108 + tickets.length}`,
      title: payload.title,
      description: payload.description,
      status: payload.status,
      priority: payload.priority,
      assigneeIds: payload.assigneeIds,
      dueDate: payload.dueDate,
      watcherIds: [PLAYGROUND_CURRENT_USER_ID],
      authorId: PLAYGROUND_CURRENT_USER_ID,
      createdAt: new Date(),
      updatedAt: new Date(),
      linkedItems: [],
      attachments: [],
      comments: [],
    };
    setTickets((prev) => [created, ...prev]);
    setSelectedId(created.id);
    toast.success(`Created ${created.key}`);
    if (!payload.keepOpen) {
      setMode('details');
      setOverlayOpen(false);
    }
  };

  const handleAttachFiles = (files: File[]) => {
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) {
      toast.error('Drop or paste an image file to preview in the playground');
      return;
    }
    const added: PlaygroundAttachment[] = images.map((file) => ({
      id: `att-${Date.now()}-${file.name}`,
      filename: file.name || `pasted-${Date.now()}.png`,
      mimeType: file.type,
      url: URL.createObjectURL(file),
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
    }));
    handleUpdateTicket({
      attachments: [...activeTicket.attachments, ...added],
    });
    toast.success(`Attached ${added.length} preview image(s)`);
  };

  const handleToggleLink = (linkId: string) => {
    const exists = activeTicket.linkedItems.some((item) => item.id === linkId);
    if (exists) {
      handleUpdateTicket({
        linkedItems: activeTicket.linkedItems.filter(
          (item) => item.id !== linkId,
        ),
      });
    } else {
      const target = AVAILABLE_PLAYGROUND_LINKS.find(
        (item) => item.id === linkId,
      );
      if (target) {
        handleUpdateTicket({
          linkedItems: [...activeTicket.linkedItems, target],
        });
      }
    }
  };

  const handleAddComment = (content: string) => {
    handleUpdateTicket({
      comments: [
        ...activeTicket.comments,
        {
          id: `cmt-${Date.now()}`,
          authorId: PLAYGROUND_CURRENT_USER_ID,
          content,
          createdAt: new Date(),
        },
      ],
    });
    toast.success('Comment posted');
  };

  useTicketShortcuts({
    enabled: mode !== 'create' || overlayOpen,
    readOnly,
    onOpenStatus: () => pickers.openOnly('status'),
    onOpenPriority: () => pickers.openOnly('priority'),
    onOpenAssignee: () => pickers.openOnly('assignee'),
    onOpenDueDate: () => pickers.openOnly('dueDate'),
    onToggleWatch: handleToggleWatch,
  });

  // j / k ticket stepping for Side Peek triage
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isShortcutBlockedTarget(e.target) ||
        mode === 'create'
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key !== 'j' && key !== 'k') return;
      const idx = tickets.findIndex((t) => t.id === activeTicket.id);
      if (idx < 0) return;
      const nextIdx =
        key === 'j'
          ? (idx + 1) % tickets.length
          : (idx - 1 + tickets.length) % tickets.length;
      const nextTicket = tickets[nextIdx];
      if (nextTicket) {
        e.preventDefault();
        setSelectedId(nextTicket.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tickets, activeTicket.id, mode]);

  const activeInfo = DIRECTION_INFO[direction];
  const effectiveSidePeek =
    mode !== 'create' &&
    (direction === 'B' || (direction === 'C' && peekLayout === 'side'));
  const showPeekToggle = mode !== 'create' && (direction === 'B' || direction === 'C');

  const peekToggleControl = showPeekToggle ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7 mr-1 text-muted-foreground hover:text-foreground"
          aria-label={
            peekLayout === 'side' ? 'Expand to center modal' : 'Switch to side peek'
          }
          onClick={() =>
            setPeekLayout((prev) => (prev === 'side' ? 'center' : 'side'))
          }
        >
          {peekLayout === 'side' ? (
            <Maximize2 className="size-3.5" aria-hidden="true" />
          ) : (
            <Minimize2 className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {peekLayout === 'side'
          ? 'Expand to 70/30 modal'
          : 'Switch to side peek'}
      </TooltipContent>
    </Tooltip>
  ) : undefined;

  const renderStageBody = (titleSlot?: React.ReactNode) => {
    if (mode === 'create' && (direction === 'A' || direction === 'C')) {
      return (
        <QuickCreateSurface
          pickers={pickers}
          titleSlot={titleSlot}
          onCancel={() => {
            setMode('details');
            setOverlayOpen(false);
          }}
          onCreate={handleCreate}
        />
      );
    }

    if (mode === 'create' && direction === 'B') {
      return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_520px]">
          <div className="hidden rounded-xl border border-dashed border-border bg-muted/20 p-5 lg:flex lg:flex-col lg:justify-center lg:items-center lg:text-center">
            <LayoutPanelLeft className="mb-2 size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Board stays visible underneath</p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              In Direction B, creating a ticket opens directly in the Side Peek
              drawer alongside the live Kanban columns.
            </p>
          </div>
          <QuickCreateSurface
            pickers={pickers}
            titleSlot={titleSlot}
            onCancel={() => {
              setMode('details');
              setOverlayOpen(false);
            }}
            onCreate={handleCreate}
          />
        </div>
      );
    }

    if (effectiveSidePeek) {
      return (
        <div className="grid min-h-[600px] grid-cols-1 gap-4 xl:grid-cols-[1fr_520px]">
          {/* Mini interactive Kanban Board */}
          <div className="rounded-xl border border-border bg-muted/20 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Columns2 className="size-4 text-primary" aria-hidden="true" />
                <span>Live Kanban Board (Click cards or press j/k)</span>
              </div>
              <Badge variant="outline" className="text-[10px] tabular-nums">
                {tickets.length} tickets
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PLAYGROUND_COLUMNS.map((col) => {
                const colTickets = tickets.filter((t) => t.status === col.id);
                return (
                  <div
                    key={col.id}
                    className="space-y-2 rounded-lg border border-border/70 bg-background/70 p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="flex items-center gap-1.5">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: col.color }}
                        />
                        {col.name}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {colTickets.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {colTickets.map((card) => {
                        const selected = card.id === activeTicket.id;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => setSelectedId(card.id)}
                            className={cn(
                              'w-full space-y-1.5 rounded-md border p-2.5 text-left transition-colors',
                              selected
                                ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                                : 'border-border bg-card hover:border-foreground/35',
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {card.key}
                              </span>
                              <PriorityPill priority={card.priority} />
                            </div>
                            <p className="line-clamp-2 text-xs font-medium text-foreground">
                              {card.title}
                            </p>
                          </button>
                        );
                      })}
                      {colTickets.length === 0 && (
                        <p className="py-3 text-center text-[11px] italic text-muted-foreground">
                          Empty
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <TicketDetailSurface
            ticket={activeTicket}
            layout="compact"
            readOnly={readOnly}
            pickers={pickers}
            leadingAction={peekToggleControl}
            titleSlot={titleSlot}
            onUpdateTicket={handleUpdateTicket}
            onToggleWatch={handleToggleWatch}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
            onAddComment={handleAddComment}
            onAttachFiles={handleAttachFiles}
            onRemoveAttachment={(attId) =>
              handleUpdateTicket({
                attachments: activeTicket.attachments.filter(
                  (a) => a.id !== attId,
                ),
              })
            }
            onToggleLink={handleToggleLink}
            onClose={() => setOverlayOpen(false)}
          />
        </div>
      );
    }

    return (
      <div className="mx-auto w-full max-w-[1060px]">
        <TicketDetailSurface
          ticket={activeTicket}
          layout="split"
          readOnly={readOnly}
          pickers={pickers}
          leadingAction={peekToggleControl}
          titleSlot={titleSlot}
          onUpdateTicket={handleUpdateTicket}
          onToggleWatch={handleToggleWatch}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onAddComment={handleAddComment}
          onAttachFiles={handleAttachFiles}
          onRemoveAttachment={(attId) =>
            handleUpdateTicket({
              attachments: activeTicket.attachments.filter(
                (a) => a.id !== attId,
              ),
            })
          }
          onToggleLink={handleToggleLink}
          onClose={() => setOverlayOpen(false)}
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Intro & Controls */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="gap-1.5 border-primary/30 bg-primary/10 text-primary font-mono text-[11px]"
              >
                <Sparkles className="size-3" aria-hidden="true" />
                /playground/tickets
              </Badge>
              <span className="text-xs text-muted-foreground">
                Interactive UX Comparison
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Ticket Create &amp; Detail View Design Lab
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Test Directions A, B, and C side by side using LogyxCode&apos;s real
              components, tokens, Markdown checklists, shortcuts, and drag/paste
              attachments.
            </p>
          </div>
          <Button
            variant="solid"
            size="sm"
            data-testid="playground-open-overlay"
            onClick={() => setOverlayOpen(true)}
          >
            <Maximize2 className="size-3.5" aria-hidden="true" />
            Open Live Overlay
          </Button>
        </div>

        {/* Control Bar */}
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Design direction"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(['A', 'B', 'C'] as const).map((key) => {
                const selected = direction === key;
                return (
                  <Button
                    key={key}
                    type="button"
                    data-testid={`playground-direction-${key}`}
                    variant={selected ? 'solid' : 'outline'}
                    size="sm"
                    onClick={() => {
                      setDirection(key);
                      setPeekLayout(key === 'A' ? 'center' : 'side');
                    }}
                  >
                    Direction {key}
                    <span className="hidden sm:inline font-normal opacity-80">
                      {key === 'A'
                        ? '· Linear'
                        : key === 'B'
                          ? '· Side Peek'
                          : '· Hybrid'}
                    </span>
                  </Button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Ticket mode"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  ['details', 'Details / Edit'],
                  ['create', 'Create'],
                  ['viewer', 'Read-Only Viewer'],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  data-testid={`playground-mode-${value}`}
                  variant={mode === value ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setMode(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Active direction caption & shortcut strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <div>
            <strong className="text-foreground">{activeInfo.name}:</strong>{' '}
            {activeInfo.subtitle}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Kbd>S</Kbd> Status
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>P</Kbd> Priority
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>A</Kbd> Assignee
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>D</Kbd> Due
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>W</Kbd> Watch
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>J</Kbd>/<Kbd>K</Kbd> Step
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Live Stage */}
      <div className="rounded-2xl border border-border bg-background/60 p-4 sm:p-6">
        {renderStageBody()}
      </div>

      {/* Comparison Matrix */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {(['A', 'B', 'C'] as const).map((key) => {
          const item = DIRECTION_INFO[key];
          const isCurrent = direction === key;
          return (
            <Card
              key={key}
              className={cn(
                'transition-colors',
                isCurrent && 'border-primary/60 ring-1 ring-primary/25',
              )}
            >
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between gap-2 text-sm">
                  <span>{item.name}</span>
                  {key === 'C' && (
                    <Badge
                      variant="outline"
                      className="border-primary/30 bg-primary/10 text-primary text-[10px]"
                    >
                      Recommended
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="text-xs">
                  {item.bestFor}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                <p>
                  <strong className="text-foreground">Create:</strong>{' '}
                  {item.createLabel}
                </p>
                <p>
                  <strong className="text-foreground">Details:</strong>{' '}
                  {item.detailLabel}
                </p>
                <p>
                  <strong className="text-foreground">Save:</strong>{' '}
                  {item.saveLabel}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Real Overlay Preview (Sheet for Side Peek, Dialog for Center/Quick-Create) */}
      {effectiveSidePeek ? (
        <Sheet open={overlayOpen} onOpenChange={setOverlayOpen}>
          <SheetContent
            side="right"
            showCloseButton={false}
            className="w-full sm:max-w-[580px] p-0 border-l border-border bg-transparent shadow-2xl"
          >
            <TicketDetailSurface
              ticket={activeTicket}
              layout="compact"
              readOnly={readOnly}
              pickers={pickers}
              leadingAction={peekToggleControl}
              titleSlot={
                <SheetTitle className="sr-only">{activeTicket.title}</SheetTitle>
              }
              onUpdateTicket={handleUpdateTicket}
              onToggleWatch={handleToggleWatch}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
              onAddComment={handleAddComment}
              onAttachFiles={handleAttachFiles}
              onRemoveAttachment={(attId) =>
                handleUpdateTicket({
                  attachments: activeTicket.attachments.filter(
                    (a) => a.id !== attId,
                  ),
                })
              }
              onToggleLink={handleToggleLink}
              onClose={() => setOverlayOpen(false)}
            />
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={overlayOpen} onOpenChange={setOverlayOpen}>
          <DialogContent
            showCloseButton={false}
            className={cn(
              'p-0 border-0 bg-transparent shadow-none overflow-hidden',
              mode === 'create'
                ? 'sm:max-w-[640px]'
                : 'sm:max-w-[1060px] w-[calc(100%-2rem)] h-[min(85dvh,calc(100dvh-2rem))]',
            )}
          >
            {mode === 'create' ? (
              <QuickCreateSurface
                pickers={pickers}
                titleSlot={
                  <DialogTitle className="sr-only">Create Ticket</DialogTitle>
                }
                onCancel={() => setOverlayOpen(false)}
                onCreate={handleCreate}
              />
            ) : (
              <TicketDetailSurface
                ticket={activeTicket}
                layout="split"
                readOnly={readOnly}
                pickers={pickers}
                leadingAction={peekToggleControl}
                titleSlot={
                  <DialogTitle className="sr-only">
                    {activeTicket.title}
                  </DialogTitle>
                }
                onUpdateTicket={handleUpdateTicket}
                onToggleWatch={handleToggleWatch}
                onDuplicate={handleDuplicate}
                onDelete={handleDelete}
                onAddComment={handleAddComment}
                onAttachFiles={handleAttachFiles}
                onRemoveAttachment={(attId) =>
                  handleUpdateTicket({
                    attachments: activeTicket.attachments.filter(
                      (a) => a.id !== attId,
                    ),
                  })
                }
                onToggleLink={handleToggleLink}
                onClose={() => setOverlayOpen(false)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
