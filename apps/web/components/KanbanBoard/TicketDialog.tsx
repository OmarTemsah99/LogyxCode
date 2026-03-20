'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  useQuery,
  useMutation,
  useSubscription,
  useApolloClient,
} from '@apollo/client/react';
import { format } from 'date-fns';
import {
  MessageSquare,
  Eye,
  Calendar,
  User as UserIcon,
  Plus,
  ArrowRight,
  FileText,
  Zap,
  Paperclip,
  X,
  Search,
  Loader2,
  ExternalLink,
  Pencil,
  Check,
  Flag,
  CalendarDays,
  AlignLeft,
  Users,
  CheckSquare,
  Image as ImageIcon,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  GetKanbanTicketDocument,
  AddTicketCommentDocument,
  ToggleTicketWatcherDocument,
  TicketPriority,
  TicketStatus,
  OnTicketUpdatedDocument,
  GetMyDocumentsDocument,
  GetMyFokerasDocument,
  LinkDocumentToTicketDocument,
  UnlinkDocumentFromTicketDocument,
  LinkFokeraToTicketDocument,
  UnlinkFokeraFromTicketDocument,
  AddTicketAttachmentDocument,
  RemoveTicketAttachmentDocument,
  UploadContext,
  DeleteTicketCommentDocument,
  GetWorkspaceMembersDocument,
  GetProjectDocument,
} from '@/src/gql/graphql';
import { toast } from 'sonner';
import { useSession } from '@/lib/auth-client';
import { uploadFile } from '@/lib/upload';
import Link from 'next/link';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import LogyxLoader from '@/components/Loaders/LogyxLoader';

// ── Constants ─────────────────────────────────────────────────────────────

const PRIORITY_BADGE: Record<TicketPriority, string> = {
  [TicketPriority.Low]: 'bg-green-500/10 text-green-500 border-green-500/20',
  [TicketPriority.Medium]: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  [TicketPriority.High]: 'bg-red-500/10 text-red-500 border-red-500/20',
  [TicketPriority.Urgent]: 'bg-red-600 text-white border-red-600',
};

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
    assigneeId?: string;
    dueDate?: Date;
  }) => Promise<void>;
  onUpdate: (data: {
    id: string;
    title: string;
    description?: string;
    priority?: TicketPriority;
    assigneeId?: string;
    dueDate?: Date;
    status?: TicketStatus;
  }) => Promise<void>;
}

// ── Helpers ───────────────────────────────────────────────────────────────

function isImageMime(mime: string) {
  return mime?.startsWith('image/');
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

  // ── UI state ───────────────────────────────────────────────────────────
  const [isEditing, setIsEditing] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isLinkingOpen, setIsLinkingOpen] = useState(false);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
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
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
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

  const { data: docsData } = useQuery(GetMyDocumentsDocument, {
    variables: { workspaceId: session?.user?.id || '' },
    skip: !isLinkingOpen || activeTab !== 'docs' || !session?.user?.id,
  });

  const { data: fokerasData } = useQuery(GetMyFokerasDocument, {
    variables: { workspaceId: session?.user?.id || '' },
    skip: !isLinkingOpen || activeTab !== 'fokeras' || !session?.user?.id,
  });

  // ── Subscription ───────────────────────────────────────────────────────

  useSubscription(OnTicketUpdatedDocument, {
    variables: { ticketId: ticketId ?? '' },
    skip: !ticketId || !open,
    onData: ({ data: subData }) => {
      if (subData.data?.ticketUpdated) {
        toast.info(
          `Ticket updated: ${subData.data.ticketUpdated.changeType.replace('_', ' ').toLowerCase()}`,
        );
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
  const selectedMember = members.find((m) => m.userId === assigneeId);
  const isWatching = ticket?.watchers?.some(
    (w) => w.user.id === session?.user?.id,
  );

  const filteredDocs = (docsData?.myDocuments || []).filter(
    (d) =>
      d.name.toLowerCase().includes(linkSearchQuery.toLowerCase()) &&
      !ticket?.documentLinks?.some((l) => l.document.id === d.id),
  );
  const filteredFokeras = (fokerasData?.myFokeras || []).filter(
    (f) =>
      (f.name || '').toLowerCase().includes(linkSearchQuery.toLowerCase()) &&
      !ticket?.fokeraLinks?.some((l) => l.fokera.id === f.id),
  );

  const activePriorityColor =
    PRIORITY_OPTIONS.find((p) => p.value === priority)?.color ?? '#f59e0b';
  const viewPriorityColor =
    PRIORITY_OPTIONS.find((p) => p.value === ticket?.priority)?.color ??
    '#f59e0b';

  // ── Effects ────────────────────────────────────────────────────────────

  const populateFromTicket = useCallback((t: NonNullable<typeof ticket>) => {
    setTitle(t.title || '');
    setDescription(typeof t.description === 'string' ? t.description : '');
    setPriority(t.priority || TicketPriority.Medium);
    setStatus(t.status || TicketStatus.Todo);
    setAssigneeId(t.assigneeId || null);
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
      setAssigneeId(null);
      setDueDate('');
      setIsEditing(true);
    } else if (ticket) {
      populateFromTicket(ticket);
      setIsEditing(false);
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
          assigneeId: assigneeId || undefined,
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
          assigneeId: assigneeId || undefined,
          dueDate: dueDate ? new Date(dueDate) : undefined,
          status,
        });
        onSaved?.();
        setIsEditing(false);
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
    setIsEditing(false);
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
    setIsUploading(true);
    try {
      const { id: uploadId } = await uploadFile(
        client,
        file,
        UploadContext.DocumentAttachment,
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

  const showEditForm = isEditing || isCreateMode;
  const accentColor = showEditForm ? activePriorityColor : viewPriorityColor;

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
          <div className="flex-1 flex items-center justify-center">
            <LogyxLoader isLoading={loading} fullScreen={false} />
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
                  {showEditForm ? (
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ticket title…"
                      className="text-xl font-bold bg-transparent border-none shadow-none px-0 h-auto focus-visible:ring-0 placeholder:text-muted-foreground/40"
                      autoFocus
                    />
                  ) : (
                    <h2 className="text-xl font-bold tracking-tight text-foreground/90 leading-tight">
                      {ticket?.title}
                    </h2>
                  )}

                  {/* Badges in view mode */}
                  {!showEditForm && ticket && (
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <Badge
                        variant="outline"
                        className={
                          PRIORITY_BADGE[ticket.priority as TicketPriority]
                        }
                      >
                        {ticket.priority}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="bg-primary/5 text-primary border-primary/10"
                      >
                        {ticket.status.replace('_', ' ')}
                      </Badge>
                    </div>
                  )}
                </div>

                {/* Edit / Save / Cancel */}
                {!isCreateMode && (
                  <div className="flex items-center gap-2 shrink-0">
                    {isEditing ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleCancelEdit}
                          disabled={isSaving}
                          className="h-8 text-xs"
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          onClick={handleSave}
                          disabled={!title.trim() || isSaving}
                          className="h-8 text-xs bg-[#6155f5] hover:bg-[#5048d9] text-white gap-1.5"
                        >
                          {isSaving ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Check className="size-3" />
                          )}
                          Save
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsEditing(true)}
                        className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                      >
                        <Pencil className="size-3" />
                        Edit
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Scrollable body */}
              <ScrollArea className="flex-1">
                <div className="px-8 py-6 space-y-7">
                  {/* Description */}
                  <div>
                    <SectionLabel icon={AlignLeft} label="Description" />
                    {showEditForm ? (
                      <Textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Add details, acceptance criteria, steps to reproduce…"
                        rows={5}
                        className="bg-background/50 border-primary/10 focus:border-primary/30 resize-none text-sm leading-relaxed"
                      />
                    ) : (
                      <div className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap min-h-[60px] p-4 rounded-xl bg-muted/30 border border-border/40">
                        {ticket?.description || (
                          <span className="italic text-muted-foreground/50">
                            No description provided.
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Priority + Status (edit / create only) */}
                  {showEditForm && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <SectionLabel icon={Flag} label="Priority" />
                        <Select
                          value={priority}
                          onValueChange={(v) =>
                            setPriority(v as TicketPriority)
                          }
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
                            {STATUS_OPTIONS.find(
                              (s) => s.value === defaultStatus,
                            )?.label ?? defaultStatus}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Assignee (edit / create only) */}
                  {showEditForm && (
                    <div>
                      <SectionLabel icon={Users} label="Assignee" />
                      {selectedMember?.user?.image && (
                        <div className="mb-3 flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-primary/10">
                          <div className="relative size-10 rounded-full overflow-hidden shrink-0 ring-2 ring-primary/20">
                            <Image
                              src={selectedMember.user.image}
                              alt={selectedMember.user?.name || 'Assignee'}
                              fill
                              className="object-cover"
                              sizes="40px"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">
                              {selectedMember.user?.name}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {selectedMember.email}
                            </p>
                          </div>
                        </div>
                      )}
                      <Select
                        value={assigneeId || 'unassigned'}
                        onValueChange={(v) =>
                          setAssigneeId(v === 'unassigned' ? null : v)
                        }
                        disabled={membersLoading}
                      >
                        <SelectTrigger className="bg-background/50 border-primary/10 h-10">
                          {membersLoading ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <SelectValue placeholder="Unassigned" />
                          )}
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">
                            <span className="flex items-center gap-2 italic text-muted-foreground">
                              <div className="size-6 rounded-full bg-muted flex items-center justify-center">
                                <UserIcon className="size-3" />
                              </div>
                              Unassigned
                            </span>
                          </SelectItem>
                          {members.map((m) => (
                            <SelectItem key={m.userId} value={m.userId}>
                              <span className="flex items-center gap-2">
                                <Avatar className="size-6 shrink-0">
                                  {m.user?.image ? (
                                    <AvatarImage asChild src={m.user.image}>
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
                                <span className="truncate max-w-[220px]">
                                  {m.user?.name || m.email}
                                </span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Due Date (edit / create only) */}
                  {showEditForm && (
                    <div>
                      <SectionLabel icon={CalendarDays} label="Due Date" />
                      <Input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="bg-background/50 border-primary/10 focus:border-primary/30 h-10 text-sm"
                      />
                    </div>
                  )}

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
                                  {session?.user?.id === comment.author.id && (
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
                RIGHT SIDEBAR — only shown in view / edit mode
            ════════════════════════════════════════════════════════════ */}
            {!isCreateMode && ticket && (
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
                          {ticket.assignee ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium">
                                {ticket.assignee.name || 'Unknown'}
                              </span>
                              <Avatar className="size-6">
                                {ticket.assignee.image ? (
                                  <AvatarImage
                                    asChild
                                    src={ticket.assignee.image}
                                  >
                                    <Image
                                      src={ticket.assignee.image}
                                      alt={ticket.assignee.name || ''}
                                      width={24}
                                      height={24}
                                      className="rounded-full object-cover"
                                    />
                                  </AvatarImage>
                                ) : null}
                                <AvatarFallback>
                                  {(ticket.assignee.name || 'U')[0]}
                                </AvatarFallback>
                              </Avatar>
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
                            {(ticket.watchers || []).length}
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
                          <Calendar className="size-3" /> Due Date
                        </span>
                        <span
                          className={
                            ticket.dueDate
                              ? 'font-medium'
                              : 'italic text-muted-foreground'
                          }
                        >
                          {ticket.dueDate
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
                          onChange={handleFileUpload}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6 text-muted-foreground hover:text-primary"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploading}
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
                        const imageAtts = (ticket.attachments || []).filter(
                          (a) => isImageMime(a.upload?.mimeType || ''),
                        );
                        const fileAtts = (ticket.attachments || []).filter(
                          (a) => !isImageMime(a.upload?.mimeType || ''),
                        );
                        return (
                          <>
                            {imageAtts.length > 0 && (
                              <div className="grid grid-cols-2 gap-2">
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
                                  <Paperclip className="size-3 text-primary/60" />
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
                                      })
                                    }
                                    className="p-1 hover:text-red-500"
                                  >
                                    <X className="size-3" />
                                  </button>
                                </div>
                              </div>
                            ))}

                            {(!ticket.attachments ||
                              ticket.attachments.length === 0) && (
                              <button
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full flex flex-col items-center justify-center py-6 gap-2 text-muted-foreground/40 border border-dashed border-border/40 rounded-lg hover:border-primary/30 hover:text-muted-foreground/60 transition-colors"
                              >
                                <ImageIcon className="size-7" />
                                <p className="text-[11px]">
                                  Click to upload an attachment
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
                              <div className="p-3 border-b border-border/50">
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
                                <div className="relative mt-3">
                                  <Search className="absolute left-2 top-2.5 size-3.5 text-muted-foreground" />
                                  <Input
                                    placeholder="Search…"
                                    value={linkSearchQuery}
                                    onChange={(e) =>
                                      setLinkSearchQuery(e.target.value)
                                    }
                                    className="pl-8 text-xs h-9"
                                  />
                                </div>
                              </div>
                              <ScrollArea className="h-64">
                                <TabsContent
                                  value="docs"
                                  className="m-0 p-2 space-y-1"
                                >
                                  {filteredDocs.map((doc) => (
                                    <button
                                      key={doc.id}
                                      onClick={() => {
                                        linkDoc({
                                          variables: {
                                            ticketId: ticketId!,
                                            documentId: doc.id,
                                          },
                                        });
                                        setIsLinkingOpen(false);
                                      }}
                                      className="w-full flex items-center gap-2 p-2 rounded hover:bg-muted text-left"
                                    >
                                      <FileText className="size-3.5 text-primary" />
                                      <span className="text-xs truncate flex-1">
                                        {doc.name}
                                      </span>
                                      <Plus className="size-3 text-muted-foreground" />
                                    </button>
                                  ))}
                                  {filteredDocs.length === 0 && (
                                    <p className="text-[10px] text-muted-foreground text-center py-4">
                                      No documents found
                                    </p>
                                  )}
                                </TabsContent>
                                <TabsContent
                                  value="fokeras"
                                  className="m-0 p-2 space-y-1"
                                >
                                  {filteredFokeras.map((f) => (
                                    <button
                                      key={f.id}
                                      onClick={() => {
                                        linkFokera({
                                          variables: {
                                            ticketId: ticketId!,
                                            fokeraId: f.id,
                                          },
                                        });
                                        setIsLinkingOpen(false);
                                      }}
                                      className="w-full flex items-center gap-2 p-2 rounded hover:bg-muted text-left"
                                    >
                                      <Zap className="size-3.5 text-purple-500" />
                                      <span className="text-xs truncate flex-1">
                                        {f.name}
                                      </span>
                                      <Plus className="size-3 text-muted-foreground" />
                                    </button>
                                  ))}
                                  {filteredFokeras.length === 0 && (
                                    <p className="text-[10px] text-muted-foreground text-center py-4">
                                      No fokeras found
                                    </p>
                                  )}
                                </TabsContent>
                              </ScrollArea>
                            </Tabs>
                          </PopoverContent>
                        </Popover>
                      </div>

                      <div className="space-y-2">
                        {(ticket.documentLinks || []).map((link) => (
                          <div
                            key={link.id}
                            className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                          >
                            <Link
                              href={`/editor/${link.document?.sid}`}
                              className="flex items-center gap-2 flex-1 min-w-0"
                            >
                              <div className="size-6 rounded bg-primary/10 flex items-center justify-center shrink-0">
                                <FileText className="size-3 text-primary" />
                              </div>
                              <span className="text-[11px] font-medium truncate">
                                {link.document?.name}
                              </span>
                            </Link>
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
                              <ArrowRight className="size-3 text-muted-foreground" />
                            </div>
                          </div>
                        ))}

                        {(ticket.fokeraLinks || []).map((link) => (
                          <div
                            key={link.id}
                            className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <div className="size-6 rounded bg-purple-500/10 flex items-center justify-center shrink-0">
                                <Zap className="size-3 text-purple-500" />
                              </div>
                              <span className="text-[11px] font-medium truncate">
                                {link.fokera.name}
                              </span>
                            </div>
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
                              <ArrowRight className="size-3 text-muted-foreground" />
                            </div>
                          </div>
                        ))}

                        {!ticket.documentLinks?.length &&
                          !ticket.fokeraLinks?.length && (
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
                  <Button
                    variant="outline"
                    className={cn(
                      'w-full text-xs gap-2 border-primary/10 bg-background/50 transition-colors',
                      isWatching &&
                        'text-primary border-primary/30 bg-primary/5',
                    )}
                    onClick={handleToggleWatcher}
                  >
                    <Eye className="size-3" />
                    {isWatching ? 'Watching' : 'Watch Ticket'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
