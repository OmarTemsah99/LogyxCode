'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Calendar } from '@/components/ui/calendar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useSession } from '@/lib/auth-client';
import { uploadFile } from '@/lib/upload';
import { cn } from '@/lib/utils';
import {
  AddTicketAttachmentDocument,
  AddTicketCommentDocument,
  DeleteTicketCommentDocument,
  GetKanbanTicketDocument,
  GetMyDocumentsDocument,
  GetMyFokerasDocument,
  GetProjectDocument,
  GetWorkspaceMembersDocument,
  LinkDocumentToTicketDocument,
  LinkFokeraToTicketDocument,
  OnTicketUpdatedDocument,
  RemoveTicketAttachmentDocument,
  TicketPriority,
  TicketStatus,
  ToggleTicketWatcherDocument,
  UnlinkDocumentFromTicketDocument,
  UnlinkFokeraFromTicketDocument,
  UploadContext,
} from '@/src/gql/graphql';
import {
  useApolloClient,
  useMutation,
  useQuery,
  useSubscription,
} from '@apollo/client/react';
import { format } from 'date-fns';
import {
  AlignLeft,
  Calendar as CalendarIcon,
  CalendarDays,
  Check,
  CheckSquare,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Flag,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  User as UserIcon,
  Users,
  X,
  Zap,
  ArrowRight,
} from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

// ── Constants ─────────────────────────────────────────────────────────────

const PRIORITY_OPTIONS = [
  { value: TicketPriority.Low, label: 'Low', color: '#22c55e' },
  { value: TicketPriority.Medium, label: 'Medium', color: '#f59e0b' },
  { value: TicketPriority.High, label: 'High', color: '#ef4444' },
  { value: TicketPriority.Urgent, label: 'Urgent', color: '#b91c1c' },
];

const STATUS_OPTIONS = [
  { value: TicketStatus.Todo, label: 'Todo', color: '#94a3b8' },
  { value: TicketStatus.InProgress, label: 'In Progress', color: '#3b82f6' },
  { value: TicketStatus.InReview, label: 'In Review', color: '#f59e0b' },
  { value: TicketStatus.Completed, label: 'Completed', color: '#22c55e' },
];

// ── Types ─────────────────────────────────────────────────────────────────

interface TicketDialogProps {
  open: boolean;
  /** undefined → create mode */
  ticketId?: string;
  projectId: string;
  defaultStatus?: TicketStatus;
  onClose: () => void;
  onSaved?: () => void;
  onCreate: (data: {
    title: string;
    description?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: Date;
  }) => Promise<void>;
  onUpdate: (data: {
    id: string;
    title: string;
    description?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: Date;
    status?: TicketStatus;
  }) => Promise<void>;
}

// ── Helpers ───────────────────────────────────────────────────────────────

function isImageMime(mime: string) {
  return mime?.startsWith('image/');
}

function isVideoMime(mime: string) {
  return mime?.startsWith('video/');
}

function SectionLabel({
  icon: Icon,
  label,
}: {
  icon: React.ElementType;
  label: string;
}) {
  return (
    <Label className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-2">
      <Icon className="size-3" />
      {label}
    </Label>
  );
}

// ── Component ─────────────────────────────────────────────────────────────

export const TicketDialog = ({
  open,
  ticketId,
  projectId,
  defaultStatus = TicketStatus.Todo,
  onClose,
  onSaved,
  onCreate,
  onUpdate,
}: TicketDialogProps) => {
  const isCreateMode = !ticketId;

  const { data: session } = useSession();
  const client = useApolloClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── UI state ───────────────────────────────────────────────────────────
  const [commentText, setCommentText] = useState('');
  const [isLinkingOpen, setIsLinkingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'docs' | 'fokeras'>('docs');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>(
    TicketPriority.Medium,
  );
  const [status, setStatus] = useState<TicketStatus>(defaultStatus);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('');

  // ── Queries ────────────────────────────────────────────────────────────

  const { data, loading, refetch } = useQuery(GetKanbanTicketDocument, {
    variables: { id: ticketId ?? '' },
    skip: !ticketId || !open,
  });

  const { data: projectData } = useQuery(GetProjectDocument, {
    variables: { id: projectId },
    skip: !projectId,
  });
  const workspaceId = projectData?.project?.organizationId;

  const { data: membersData, loading: membersLoading } = useQuery(
    GetWorkspaceMembersDocument,
    { variables: { workspaceId: workspaceId ?? '' }, skip: !workspaceId },
  );

  const { data: docsData, loading: docsLoading } = useQuery(
    GetMyDocumentsDocument,
    {
      variables: { workspaceId: workspaceId ?? '', projectId },
      skip: !isLinkingOpen || activeTab !== 'docs' || !workspaceId,
    },
  );

  const { data: fokerasData, loading: fokerasLoading } = useQuery(
    GetMyFokerasDocument,
    {
      variables: { workspaceId: workspaceId ?? '', projectId },
      skip: !isLinkingOpen || activeTab !== 'fokeras' || !workspaceId,
    },
  );

  // ── Subscription ───────────────────────────────────────────────────────

  useSubscription(OnTicketUpdatedDocument, {
    variables: { ticketId: ticketId ?? '' },
    skip: !ticketId || !open,
    onData: ({ data: subData }) => {
      const event = subData.data?.ticketUpdated;
      if (event && event.updatedBy !== session?.user?.id) {
        toast.info(
          `Ticket updated: ${event.changeType.replace('_', ' ').toLowerCase()}`,
        );
        refetch();
      } else if (event) {
        // Still refetch for the author to get the latest state (e.g. after background processes)
        refetch();
      }
    },
  });

  // ── Mutations ──────────────────────────────────────────────────────────

  const [addComment] = useMutation(AddTicketCommentDocument, {
    onCompleted: () => {
      setCommentText('');
      refetch();
      toast.success('Comment added');
    },
  });
  const [deleteComment] = useMutation(DeleteTicketCommentDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Comment deleted');
    },
  });
  const [toggleWatcher] = useMutation(ToggleTicketWatcherDocument, {
    onCompleted: (d) => {
      refetch();
      toast.success(d.toggleTicketWatcher ? 'Now watching' : 'Unwatched');
    },
  });
  const [linkDoc] = useMutation(LinkDocumentToTicketDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Document linked');
    },
  });
  const [unlinkDoc] = useMutation(UnlinkDocumentFromTicketDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Document unlinked');
    },
  });
  const [linkFokera] = useMutation(LinkFokeraToTicketDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Fokera linked');
    },
  });
  const [unlinkFokera] = useMutation(UnlinkFokeraFromTicketDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Fokera unlinked');
    },
  });
  const [addAttachment] = useMutation(AddTicketAttachmentDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Attachment added');
    },
  });
  const [removeAttachment] = useMutation(RemoveTicketAttachmentDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Attachment removed');
    },
  });

  // ── Derived ────────────────────────────────────────────────────────────

  const ticket = data?.kanbanTicket;
  const members = membersData?.workspaceMembers ?? [];
  const selectedMembers = members.filter((m) => assigneeIds.includes(m.userId));
  const isWatching = ticket?.watchers?.some(
    (w) => w.user.id === session?.user?.id,
  );

  const activePriorityColor =
    PRIORITY_OPTIONS.find((p) => p.value === priority)?.color ?? '#f59e0b';

  // Dirty tracking — only relevant in edit mode
  const isDirty =
    !isCreateMode &&
    !!ticket &&
    (title.trim() !== (ticket.title || '') ||
      description.trim() !==
        (typeof ticket.description === 'string' ? ticket.description : '') ||
      priority !== (ticket.priority || TicketPriority.Medium) ||
      status !== (ticket.status || TicketStatus.Todo) ||
      JSON.stringify(assigneeIds.sort()) !==
        JSON.stringify((ticket.assignees?.map((a) => a.id) || []).sort()) ||
      dueDate !==
        (ticket.dueDate
          ? new Date(String(ticket.dueDate)).toISOString().split('T')[0] || ''
          : ''));

  // ── Effects ────────────────────────────────────────────────────────────

  const populateFromTicket = useCallback((t: NonNullable<typeof ticket>) => {
    setTitle(t.title || '');
    setDescription(typeof t.description === 'string' ? t.description : '');
    setPriority(t.priority || TicketPriority.Medium);
    setStatus(t.status || TicketStatus.Todo);
    setAssigneeIds(t.assignees?.map((a) => a.id) || []);
    setDueDate(
      t.dueDate
        ? new Date(String(t.dueDate)).toISOString().split('T')[0] || ''
        : '',
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    if (isCreateMode) {
      setTitle('');
      setDescription('');
      setPriority(TicketPriority.Medium);
      setStatus(defaultStatus);
      setAssigneeIds([]);
      setDueDate('');
    } else if (ticket) {
      populateFromTicket(ticket);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ticket, isCreateMode, defaultStatus]);

  // ── Handlers ───────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!title.trim()) return;
    setIsSaving(true);
    try {
      if (isCreateMode) {
        await onCreate({
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          assigneeIds,
          dueDate: dueDate ? new Date(dueDate) : undefined,
        });
        onSaved?.();
        onClose();
      } else if (ticket) {
        await onUpdate({
          id: ticket.id,
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          assigneeIds,
          dueDate: dueDate ? new Date(dueDate) : undefined,
          status,
        });
        onSaved?.();
        refetch();
      }
    } catch (err) {
      console.error('Failed to save ticket:', err);
      toast.error('Failed to save ticket');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (isCreateMode) {
      onClose();
      return;
    }
    if (ticket) populateFromTicket(ticket);
  };

  const handleAddComment = async () => {
    if (!commentText.trim()) return;
    try {
      await addComment({
        variables: {
          input: { ticketId: ticketId!, content: commentText.trim() },
        },
      });
    } catch {
      toast.error('Failed to add comment');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = isImageMime(file.type);
    const isVideo = isVideoMime(file.type);

    if (!isImage && !isVideo) {
      toast.error('Only images and videos are allowed as ticket attachments');
      return;
    }

    setIsUploading(true);
    try {
      const { id: uploadId } = await uploadFile(
        client,
        file,
        UploadContext.TicketAttachment,
        { projectId: ticket?.projectId },
      );
      await addAttachment({ variables: { ticketId: ticketId!, uploadId } });
    } catch (err) {
      toast.error(
        `Upload failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleToggleWatcher = async () => {
    if (!session?.user?.id) {
      toast.error('You must be logged in to watch tickets');
      return;
    }
    try {
      await toggleWatcher({
        variables: { ticketId: ticketId!, userId: session.user.id },
      });
    } catch {
      toast.error('Failed to update watcher');
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────

  const accentColor = activePriorityColor;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-[1400px] w-[95vw] h-[90vh] p-0 flex flex-col bg-background/95 backdrop-blur-2xl border-primary/20 overflow-hidden gap-0">
        {/* Priority accent stripe */}
        <div
          className="h-[3px] w-full shrink-0 transition-colors duration-300"
          style={{ background: accentColor }}
        />

        <DialogHeader className="sr-only">
          <DialogTitle>
            {isCreateMode ? 'Create Ticket' : ticket?.title || 'Ticket Details'}
          </DialogTitle>
        </DialogHeader>

        {/* Loading */}
        {!isCreateMode && loading && (
          <div className="flex-1 flex flex-col p-8 space-y-8">
            <div className="space-y-3">
              <Skeleton className="h-8 w-1/3" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-24" />
              </div>
            </div>
            <div className="space-y-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-40 w-full" />
            </div>
            <div className="grid grid-cols-2 gap-8">
              <div className="space-y-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="space-y-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
          </div>
        )}

        {/* Not found */}
        {!isCreateMode && !loading && !ticket && (
          <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
            Ticket not found
          </div>
        )}

        {/* Main layout — render when in create mode OR when ticket has loaded */}
        {(isCreateMode || (!loading && ticket)) && (
          <div className="flex-1 flex overflow-hidden min-h-0">
            {/* ════════════════════════════════════════════════════════════
                LEFT — main content area
            ════════════════════════════════════════════════════════════ */}
            <div className="flex-1 flex flex-col border-r border-border/30 min-w-0">
              {/* Title bar */}
              <div className="px-8 py-5 border-b border-border/20 flex items-start gap-4 shrink-0">
                <div className="flex-1 min-w-0">
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ticket title…"
                    className="text-xl font-bold bg-transparent border-none shadow-none px-2 h-auto focus-visible:ring-0 placeholder:text-muted-foreground/40"
                    autoFocus
                  />
                </div>

                {/* Save / Cancel */}
                {!isCreateMode && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCancelEdit}
                      disabled={isSaving}
                      className="h-8 text-xs"
                    >
                      Reset
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSave}
                      disabled={!title.trim() || isSaving || !isDirty}
                      className="h-8 text-xs bg-[#6155f5] hover:bg-[#5048d9] text-white gap-1.5"
                    >
                      {isSaving ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Check className="size-3" />
                      )}
                      Update
                    </Button>
                  </div>
                )}
              </div>

              {/* Scrollable body */}
              <ScrollArea className="flex-1">
                <div className="px-8 py-6 space-y-7">
                  {/* Description */}
                  <div>
                    <SectionLabel icon={AlignLeft} label="Description" />
                    <Textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Add details, acceptance criteria, steps to reproduce…"
                      rows={5}
                      className="bg-background/50 border-primary/10 focus:border-primary/30 resize-none text-sm leading-relaxed"
                    />
                  </div>

                  {/* Priority + Status */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <SectionLabel icon={Flag} label="Priority" />
                      <Select
                        value={priority}
                        onValueChange={(v) => setPriority(v as TicketPriority)}
                      >
                        <SelectTrigger className="bg-background/50 border-primary/10 h-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PRIORITY_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              <span className="flex items-center gap-2">
                                <span
                                  className="size-2 rounded-full shrink-0"
                                  style={{ background: opt.color }}
                                />
                                {opt.label}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <SectionLabel icon={CheckSquare} label="Status" />
                      {!isCreateMode ? (
                        <Select
                          value={status}
                          onValueChange={(v) => setStatus(v as TicketStatus)}
                        >
                          <SelectTrigger className="bg-background/50 border-primary/10 h-10">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                <span className="flex items-center gap-2">
                                  <span
                                    className="size-2 rounded-full shrink-0"
                                    style={{ background: opt.color }}
                                  />
                                  {opt.label}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        /* Create mode: read-only status chip */
                        <div className="flex items-center gap-2 h-10 px-3 rounded-md border border-primary/10 bg-background/30 text-sm text-muted-foreground">
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{
                              background:
                                STATUS_OPTIONS.find(
                                  (s) => s.value === defaultStatus,
                                )?.color ?? '#94a3b8',
                            }}
                          />
                          {STATUS_OPTIONS.find((s) => s.value === defaultStatus)
                            ?.label ?? defaultStatus}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Assignee */}
                  <div>
                    <SectionLabel icon={Users} label="Assignee" />
                    {selectedMembers.length > 0 && (
                      <div className="mb-3 flex flex-col gap-2 p-2.5 rounded-lg bg-background/50 border border-primary/10">
                        {selectedMembers.map((m) => (
                          <div
                            key={m.userId}
                            className="flex items-center gap-3"
                          >
                            <div className="relative size-8 rounded-full overflow-hidden shrink-0 ring-2 ring-primary/20">
                              <Image
                                src={m.user?.image || ''}
                                alt={m.user?.name || 'Assignee'}
                                fill
                                className="object-cover"
                                sizes="32px"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">
                                {m.user?.name}
                              </p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {m.email}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                              onClick={() => {
                                setAssigneeIds((prev) =>
                                  prev.filter((id) => id !== m.userId),
                                );
                              }}
                            >
                              <X className="size-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          className="w-full justify-between bg-background/50 border-primary/10 h-10 font-normal"
                          disabled={membersLoading}
                        >
                          {membersLoading ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : assigneeIds.length > 0 ? (
                            <span className="truncate">
                              {assigneeIds.length} Assignee(s)
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              Select assignees...
                            </span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Search members..." />
                          <CommandList>
                            <CommandEmpty>No member found.</CommandEmpty>
                            <CommandGroup>
                              {members.map((m) => {
                                const isSelected = assigneeIds.includes(
                                  m.userId,
                                );
                                return (
                                  <CommandItem
                                    key={m.userId}
                                    value={m.user?.name || m.email || m.userId}
                                    onSelect={() => {
                                      if (isSelected) {
                                        setAssigneeIds((prev) =>
                                          prev.filter((id) => id !== m.userId),
                                        );
                                      } else {
                                        setAssigneeIds((prev) => [
                                          ...prev,
                                          m.userId,
                                        ]);
                                      }
                                    }}
                                  >
                                    <div className="flex items-center gap-2 w-full">
                                      <div
                                        className={cn(
                                          'mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                                          isSelected
                                            ? 'bg-primary text-primary-foreground'
                                            : 'opacity-50 [&_svg]:invisible',
                                        )}
                                      >
                                        <Check className={cn('h-4 w-4')} />
                                      </div>
                                      <Avatar className="size-6 shrink-0">
                                        {m.user?.image ? (
                                          <AvatarImage
                                            asChild
                                            src={m.user.image}
                                          >
                                            <Image
                                              src={m.user.image}
                                              alt={m.user?.name || ''}
                                              width={24}
                                              height={24}
                                              className="rounded-full object-cover"
                                            />
                                          </AvatarImage>
                                        ) : null}
                                        <AvatarFallback className="text-[10px]">
                                          {m.user?.name
                                            ?.substring(0, 2)
                                            .toUpperCase() || '?'}
                                        </AvatarFallback>
                                      </Avatar>
                                      <span className="truncate flex-1">
                                        {m.user?.name || m.email}
                                      </span>
                                    </div>
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Due Date */}
                  <div>
                    <SectionLabel icon={CalendarDays} label="Due Date" />
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            'w-full justify-start text-left font-normal bg-background/50 border-primary/10 h-10 text-sm',
                            !dueDate && 'text-muted-foreground',
                          )}
                        >
                          <CalendarDays className="mr-2 h-4 w-4" />
                          {dueDate ? (
                            format(new Date(dueDate), 'PPP')
                          ) : (
                            <span>Pick a date</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={dueDate ? new Date(dueDate) : undefined}
                          onSelect={(date) => {
                            setDueDate(date ? format(date, 'yyyy-MM-dd') : '');
                          }}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Create mode save button */}
                  {isCreateMode && (
                    <div className="flex justify-end gap-3 pt-2 border-t border-border/20">
                      <Button
                        variant="bordered"
                        onClick={onClose}
                        disabled={isSaving}
                        className="h-9 px-5"
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={handleSave}
                        disabled={!title.trim() || isSaving}
                        className="h-9 px-6 bg-[#6155f5] hover:bg-[#5048d9] text-white gap-2"
                      >
                        {isSaving && (
                          <Loader2 className="size-3.5 animate-spin" />
                        )}
                        {isSaving ? 'Creating…' : 'Create Ticket'}
                      </Button>
                    </div>
                  )}

                  {/* ── Comments (view / edit mode) ── */}
                  {!isCreateMode && ticket && (
                    <div className="space-y-5">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="size-4 text-primary" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Comments
                          {(ticket.comments?.length ?? 0) > 0 && (
                            <span className="ml-1.5 text-primary/60">
                              ({ticket.comments?.length})
                            </span>
                          )}
                        </h4>
                      </div>

                      <ScrollArea className="h-[250px] pr-4">
                        <div className="space-y-4">
                          {(ticket.comments || []).map((comment) => (
                            <div key={comment.id} className="flex gap-3 group">
                              <Avatar className="size-7 shrink-0 mt-0.5">
                                <AvatarImage
                                  src={comment.author.image || undefined}
                                />
                                <AvatarFallback>
                                  {comment.author?.name?.[0]}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 space-y-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold">
                                    {comment.author?.name}
                                  </span>
                                  <div className="flex items-center gap-3">
                                    <span className="text-[10px] text-muted-foreground">
                                      {format(
                                        new Date(comment.createdAt),
                                        'MMM d, h:mm a',
                                      )}
                                    </span>
                                    {session?.user?.id ===
                                      comment.author.id && (
                                      <button
                                        onClick={() =>
                                          deleteComment({
                                            variables: { id: comment.id },
                                          })
                                        }
                                        className="text-[10px] text-red-500 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="text-sm text-foreground/70 p-3 rounded-lg bg-muted/50 border border-border/20 group-hover:border-primary/20 transition-colors">
                                  {comment.content}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>

                      <div className="space-y-2">
                        <Textarea
                          placeholder="Add a comment… (⌘↵ to post)"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey))
                              handleAddComment();
                          }}
                          className="bg-background/50 border-primary/10 min-h-[80px] focus:border-primary/30 resize-none text-sm"
                        />
                        <div className="flex justify-end">
                          <Button
                            onClick={handleAddComment}
                            disabled={!commentText.trim()}
                            size="sm"
                            className="bg-primary hover:bg-primary/90 text-white text-xs h-8"
                          >
                            Post Comment
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>

            {/* ════════════════════════════════════════════════════════════
                RIGHT SIDEBAR — shown in both create and edit mode
            ════════════════════════════════════════════════════════════ */}
            {(isCreateMode || ticket) && (
              <div className="w-[600px] shrink-0 flex flex-col bg-muted/10 border-l border-border/10">
                <ScrollArea className="flex-1">
                  <div className="p-6 space-y-7">
                    {/* People */}
                    <div className="space-y-3">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        People
                      </h4>
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground flex items-center gap-2">
                            <UserIcon className="size-3" /> Assignee
                          </span>
                          {ticket?.assignees && ticket.assignees.length > 0 ? (
                            <div className="flex -space-x-2">
                              {ticket.assignees.map(
                                (user: {
                                  id: string;
                                  name?: string | null;
                                  image?: string | null;
                                }) => (
                                  <Avatar
                                    key={user.id}
                                    className="size-6 border-2 border-background"
                                  >
                                    {user.image ? (
                                      <AvatarImage asChild src={user.image}>
                                        <Image
                                          src={user.image}
                                          alt={user.name || ''}
                                          width={24}
                                          height={24}
                                          className="rounded-full object-cover"
                                        />
                                      </AvatarImage>
                                    ) : null}
                                    <AvatarFallback>
                                      {(user.name || 'U')[0]}
                                    </AvatarFallback>
                                  </Avatar>
                                ),
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">
                              Unassigned
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground flex items-center gap-2">
                            <Eye className="size-3" /> Watchers
                          </span>
                          <span className="text-xs font-medium">
                            {(ticket?.watchers || []).length}
                          </span>
                        </div>
                      </div>
                    </div>

                    <Separator className="bg-border/30" />

                    {/* Dates */}
                    <div className="space-y-3">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        Dates
                      </h4>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground flex items-center gap-2">
                          <CalendarIcon className="size-3" /> Due Date
                        </span>
                        <span
                          className={
                            ticket?.dueDate
                              ? 'font-medium'
                              : 'italic text-muted-foreground'
                          }
                        >
                          {ticket?.dueDate
                            ? format(new Date(ticket.dueDate), 'MMM d, yyyy')
                            : 'No due date'}
                        </span>
                      </div>
                    </div>

                    <Separator className="bg-border/30" />

                    {/* Attachments */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                          Attachments
                        </h4>
                        <input
                          type="file"
                          ref={fileInputRef}
                          className="hidden"
                          accept="image/*,video/*"
                          onChange={handleFileUpload}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6 text-muted-foreground hover:text-primary"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploading || isCreateMode}
                          title={
                            isCreateMode ? 'Save the ticket first' : undefined
                          }
                        >
                          {isUploading ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Paperclip className="size-3" />
                          )}
                        </Button>
                      </div>

                      {/* Image grid */}
                      {(() => {
                        const imageAtts = (ticket?.attachments || []).filter(
                          (a) => isImageMime(a.upload?.mimeType || ''),
                        );
                        const fileAtts = (ticket?.attachments || []).filter(
                          (a) => !isImageMime(a.upload?.mimeType || ''),
                        );
                        return (
                          <>
                            {imageAtts.length > 0 && (
                              <div
                                className={cn(
                                  'grid gap-2',
                                  imageAtts.length === 1
                                    ? 'grid-cols-1'
                                    : 'grid-cols-2',
                                )}
                              >
                                {imageAtts.map((att) => (
                                  <div
                                    key={att.id}
                                    className="group relative rounded-lg overflow-hidden border border-border/30 bg-muted/20 aspect-square"
                                  >
                                    <Image
                                      src={att.upload?.url}
                                      alt={att.upload?.filename || 'Attachment'}
                                      fill
                                      className="object-cover transition-transform duration-200 group-hover:scale-105"
                                      sizes="130px"
                                    />
                                    {/* Hover overlay */}
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                      <div className="flex gap-1.5">
                                        <a
                                          href={att.upload?.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-1.5 rounded-full bg-white/20 hover:bg-white/40 text-white transition-colors"
                                        >
                                          <ExternalLink className="size-3" />
                                        </a>
                                        <button
                                          onClick={() =>
                                            removeAttachment({
                                              variables: {
                                                ticketId: ticketId!,
                                                uploadId: att.upload.id,
                                              },
                                              optimisticResponse: {
                                                __typename: 'Mutation',
                                                removeTicketAttachment: true,
                                              },
                                              update: (cache) => {
                                                cache.modify({
                                                  id: cache.identify(ticket!),
                                                  fields: {
                                                    attachments(
                                                      existingRefs,
                                                      { readField },
                                                    ) {
                                                      return existingRefs.filter(
                                                        (ref: {
                                                          __ref: string;
                                                        }) =>
                                                          readField(
                                                            'id',
                                                            readField(
                                                              'upload',
                                                              ref,
                                                            ),
                                                          ) !== att.upload.id,
                                                      );
                                                    },
                                                  },
                                                });
                                              },
                                            })
                                          }
                                          className="p-1.5 rounded-full bg-white/20 hover:bg-red-500/80 text-white transition-colors"
                                        >
                                          <X className="size-3" />
                                        </button>
                                      </div>
                                    </div>
                                    {/* Filename strip */}
                                    <div className="absolute bottom-0 left-0 right-0 px-2 py-1 bg-black/60 text-[9px] text-white/80 truncate opacity-0 group-hover:opacity-100 transition-opacity">
                                      {att.upload?.filename}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {fileAtts.map((att) => (
                              <div
                                key={att.id}
                                className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                              >
                                <div className="size-6 rounded bg-primary/5 flex items-center justify-center shrink-0">
                                  {isVideoMime(att.upload?.mimeType) ? (
                                    <Film className="size-3 text-primary/60" />
                                  ) : (
                                    <Paperclip className="size-3 text-primary/60" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0 overflow-hidden">
                                  <p className="text-[11px] font-medium truncate">
                                    {att.upload?.filename}
                                  </p>
                                  <p className="text-[9px] text-muted-foreground uppercase">
                                    {(att.upload?.size / 1024 / 1024).toFixed(
                                      2,
                                    )}{' '}
                                    MB · {att.upload?.mimeType.split('/')[1]}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <a
                                    href={att.upload?.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 hover:text-primary"
                                  >
                                    <ExternalLink className="size-3" />
                                  </a>
                                  <button
                                    onClick={() =>
                                      removeAttachment({
                                        variables: {
                                          ticketId: ticketId!,
                                          uploadId: att.upload.id,
                                        },
                                        optimisticResponse: {
                                          removeTicketAttachment: true,
                                        },
                                        update: (cache) => {
                                          cache.modify({
                                            id: cache.identify(ticket!),
                                            fields: {
                                              attachments(
                                                existingRefs,
                                                { readField },
                                              ) {
                                                return existingRefs.filter(
                                                  (ref: { __ref: string }) =>
                                                    readField(
                                                      'id',
                                                      readField('upload', ref),
                                                    ) !== att.upload.id,
                                                );
                                              },
                                            },
                                          });
                                        },
                                      })
                                    }
                                    className="p-1 hover:text-red-500"
                                  >
                                    <X className="size-3" />
                                  </button>
                                </div>
                              </div>
                            ))}

                            {(!ticket?.attachments ||
                              ticket?.attachments.length === 0) && (
                              <button
                                onClick={() =>
                                  !isCreateMode && fileInputRef.current?.click()
                                }
                                className={cn(
                                  'w-full flex flex-col items-center justify-center py-6 gap-2 text-muted-foreground/40 border border-dashed border-border/40 rounded-lg transition-colors',
                                  isCreateMode
                                    ? 'cursor-not-allowed opacity-50'
                                    : 'hover:border-primary/30 hover:text-muted-foreground/60',
                                )}
                              >
                                <ImageIcon className="size-7" />
                                <p className="text-[11px]">
                                  {isCreateMode
                                    ? 'Save the ticket first to upload'
                                    : 'Click to upload an attachment'}
                                </p>
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <Separator className="bg-border/30" />

                    {/* Linked Assets */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                          Linked Assets
                        </h4>
                        <Popover
                          open={isLinkingOpen}
                          onOpenChange={setIsLinkingOpen}
                        >
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-6 text-muted-foreground hover:text-primary"
                              disabled={isCreateMode}
                              title={
                                isCreateMode
                                  ? 'Save the ticket first'
                                  : undefined
                              }
                            >
                              <Plus className="size-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-80 p-0" align="end">
                            <Tabs
                              defaultValue="docs"
                              value={activeTab}
                              onValueChange={(v) =>
                                setActiveTab(v as 'docs' | 'fokeras')
                              }
                              className="w-full"
                            >
                              <div className="p-2 border-b">
                                <TabsList className="grid grid-cols-2 w-full">
                                  <TabsTrigger value="docs" className="text-xs">
                                    Docs
                                  </TabsTrigger>
                                  <TabsTrigger
                                    value="fokeras"
                                    className="text-xs"
                                  >
                                    Fokeras
                                  </TabsTrigger>
                                </TabsList>
                              </div>

                              <Command className="border-none">
                                <CommandInput
                                  placeholder={`Search ${activeTab === 'docs' ? 'Documents' : 'Fokeras'}...`}
                                  autoFocus
                                />
                                <CommandList
                                  onWheel={(e) => e.stopPropagation()}
                                  className="max-h-[320px] no-scrollbar"
                                >
                                  <CommandEmpty>
                                    {docsLoading || fokerasLoading ? (
                                      <div className="p-4 flex justify-center">
                                        <Loader2 className="size-4 animate-spin text-muted-foreground" />
                                      </div>
                                    ) : (
                                      'No results found.'
                                    )}
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {activeTab === 'docs' &&
                                      docsData?.myDocuments
                                        .filter(
                                          (doc) =>
                                            !ticket?.documentLinks?.some(
                                              (l) => l.document.id === doc.id,
                                            ),
                                        )
                                        .map((doc) => (
                                          <CommandItem
                                            key={doc.id}
                                            value={
                                              doc.name
                                                ? `${doc.name} ${doc.id}`
                                                : `untitled ${doc.id}`
                                            }
                                            onSelect={() => {
                                              linkDoc({
                                                variables: {
                                                  ticketId: ticketId!,
                                                  documentId: doc.id,
                                                },
                                              });
                                              setIsLinkingOpen(false);
                                            }}
                                            className="flex items-center gap-3 px-3 py-2 cursor-pointer"
                                          >
                                            <FileText className="size-4 shrink-0 text-primary" />
                                            <div className="flex-1 min-w-0">
                                              <p className="text-sm font-medium truncate">
                                                {doc.name ||
                                                  'Untitled Document'}
                                              </p>
                                            </div>
                                            <Plus className="size-3 shrink-0 text-muted-foreground" />
                                          </CommandItem>
                                        ))}
                                    {activeTab === 'fokeras' &&
                                      fokerasData?.myFokeras
                                        .filter(
                                          (f) =>
                                            !ticket?.fokeraLinks?.some(
                                              (l) => l.fokera.id === f.id,
                                            ),
                                        )
                                        .map((f) => (
                                          <CommandItem
                                            key={f.id}
                                            value={
                                              f.name
                                                ? `${f.name} ${f.id}`
                                                : `untitled ${f.id}`
                                            }
                                            onSelect={() => {
                                              linkFokera({
                                                variables: {
                                                  ticketId: ticketId!,
                                                  fokeraId: f.id,
                                                },
                                              });
                                              setIsLinkingOpen(false);
                                            }}
                                            className="flex items-center gap-3 px-3 py-2 cursor-pointer"
                                          >
                                            <Zap className="size-4 shrink-0 text-purple-500" />
                                            <div className="flex-1 min-w-0">
                                              <p className="text-sm font-medium truncate">
                                                {f.name || 'Untitled Fokera'}
                                              </p>
                                            </div>
                                            <Plus className="size-3 shrink-0 text-muted-foreground" />
                                          </CommandItem>
                                        ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </Tabs>
                          </PopoverContent>
                        </Popover>
                      </div>

                      <div className="space-y-3">
                        {(ticket?.documentLinks || []).map((link) => (
                          <div
                            key={link.id}
                            className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                          >
                            <button
                              onClick={() => {
                                const params = new URLSearchParams(
                                  searchParams.toString(),
                                );
                                params.delete('view');
                                params.set('documentId', link.document.id);
                                router.push(`?${params.toString()}`);
                                onClose();
                              }}
                              className="flex items-center gap-2 flex-1 min-w-0 hover:underline cursor-pointer text-left"
                            >
                              <div className="size-6 rounded bg-primary/10 flex items-center justify-center shrink-0">
                                <FileText className="size-3 text-primary" />
                              </div>
                              <span className="text-[11px] font-medium truncate">
                                {link.document?.name}
                              </span>
                            </button>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() =>
                                  unlinkDoc({
                                    variables: {
                                      ticketId: ticketId!,
                                      documentId: link.document.id,
                                    },
                                  })
                                }
                                className="p-1 hover:text-red-500"
                              >
                                <X className="size-3" />
                              </button>
                              <button
                                onClick={() => {
                                  const params = new URLSearchParams(
                                    searchParams.toString(),
                                  );
                                  params.delete('view');
                                  params.set('documentId', link.document.id);
                                  router.push(`?${params.toString()}`);
                                  onClose();
                                }}
                                className="p-1 hover:text-primary transition-colors"
                              >
                                <ArrowRight className="size-3 text-muted-foreground hover:text-primary" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {(ticket?.fokeraLinks || []).map((link) => (
                          <div
                            key={link.id}
                            className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                          >
                            <button
                              onClick={() => {
                                const params = new URLSearchParams(
                                  searchParams.toString(),
                                );
                                params.set('view', 'thoughts');
                                router.push(`?${params.toString()}`);
                                onClose();
                              }}
                              className="flex items-center gap-2 flex-1 min-w-0 hover:underline cursor-pointer text-left"
                            >
                              <div className="size-6 rounded bg-purple-500/10 flex items-center justify-center shrink-0">
                                <Zap className="size-3 text-purple-500" />
                              </div>
                              <span className="text-[11px] font-medium truncate">
                                {link.fokera.name}
                              </span>
                            </button>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() =>
                                  unlinkFokera({
                                    variables: {
                                      ticketId: ticketId!,
                                      fokeraId: link.fokera.id,
                                    },
                                  })
                                }
                                className="p-1 hover:text-red-500"
                              >
                                <X className="size-3" />
                              </button>
                              <button
                                onClick={() => {
                                  const params = new URLSearchParams(
                                    searchParams.toString(),
                                  );
                                  params.set('view', 'thoughts');
                                  router.push(`?${params.toString()}`);
                                  onClose();
                                }}
                                className="p-1 hover:text-primary transition-colors"
                              >
                                <ArrowRight className="size-3 text-muted-foreground hover:text-primary" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {!ticket?.documentLinks?.length &&
                          !ticket?.fokeraLinks?.length && (
                            <p className="text-[11px] text-muted-foreground italic text-center py-2">
                              No linked assets
                            </p>
                          )}
                      </div>
                    </div>
                  </div>
                </ScrollArea>

                {/* Watch footer */}
                <div className="p-4 border-t border-border/30 bg-background/20 shrink-0">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground flex items-center gap-2">
                        <Eye className="size-3" /> Watchers (
                        {ticket?.watchers?.length || 0})
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                          'h-7 px-2 text-[10px] gap-1.5 transition-colors',
                          isWatching
                            ? 'text-primary bg-primary/10 hover:bg-primary/20 hover:text-primary'
                            : 'text-muted-foreground hover:bg-muted',
                        )}
                        onClick={handleToggleWatcher}
                      >
                        {isWatching ? (
                          <>
                            <EyeOff className="size-3" /> Stop watching
                          </>
                        ) : (
                          <>
                            <Eye className="size-3" /> Watch ticket
                          </>
                        )}
                      </Button>
                    </div>

                    {ticket?.watchers && ticket.watchers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {ticket.watchers.map(
                          (w: {
                            id: string;
                            user: {
                              name?: string | null;
                              email?: string | null;
                              image?: string | null;
                            };
                          }) => (
                            <div
                              key={w.id}
                              className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-background border border-border/50 text-[10px]"
                              title={w.user.name || w.user.email || undefined}
                            >
                              <Avatar className="size-4 shrink-0">
                                {w.user.image ? (
                                  <AvatarImage
                                    asChild
                                    src={w.user.image || undefined}
                                  >
                                    <Image
                                      src={w.user.image || ''}
                                      alt={w.user.name || ''}
                                      width={16}
                                      height={16}
                                      className="rounded-full object-cover"
                                    />
                                  </AvatarImage>
                                ) : null}
                                <AvatarFallback className="text-[8px]">
                                  {(w.user.name || 'U')[0]}
                                </AvatarFallback>
                              </Avatar>
                              <span className="max-w-[100px] truncate">
                                {w.user.name ||
                                  w.user.email?.split('@')[0] ||
                                  'Unknown'}
                              </span>
                            </div>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
