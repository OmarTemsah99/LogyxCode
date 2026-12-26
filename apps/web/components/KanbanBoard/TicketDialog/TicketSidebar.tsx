import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
} from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { format } from 'date-fns';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import Image from 'next/image';
import React, { useMemo, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import {
  isImageMime,
  isVideoMime,
  parseLocalDate,
} from './ticket-dialog.types';
import type { TicketDialogValues } from './ticket-dialog.schema';

// ── Internal types ────────────────────────────────────────────────────────

interface AttachmentItem {
  id: string;
  upload: {
    id: string;
    url: string;
    filename: string;
    mimeType: string;
    size: number;
  };
}

interface DocumentLink {
  id: string;
  document: { id: string; name?: string | null };
}

interface FokeraLink {
  id: string;
  fokera: { id: string; name?: string | null };
}

interface Watcher {
  id: string;
  user: {
    id: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

interface AssigneeUser {
  id: string;
  name?: string | null;
  image?: string | null;
}

interface LinkableDoc {
  id: string;
  name?: string | null;
}
interface LinkableFokera {
  id: string;
  name?: string | null;
}

interface Member {
  userId: string;
  email?: string | null;
  user?: { name?: string | null; image?: string | null } | null;
}

/**
 * Props for TicketSidebar component.
 */
export interface TicketSidebarProps {
  /** The current ticket data from the server */
  ticket:
    | {
        assignees?: AssigneeUser[] | null;
        dueDate?: string | Date | null;
        attachments?: AttachmentItem[] | null;
        documentLinks?: DocumentLink[] | null;
        fokeraLinks?: FokeraLink[] | null;
        watchers?: Watcher[] | null;
        projectId?: string;
      }
    | null
    | undefined;
  /** Unique identifier for the ticket */
  ticketId?: string;
  /** Whether the dialog is in creation mode */
  isCreateMode: boolean;
  /** Whether the user is in read-only mode (viewer) */
  readOnly?: boolean;
  /** Whether the user can delete attachments and linked assets */
  canDelete?: boolean;
  /** Whether an attachment is currently being uploaded */
  isUploading: boolean;
  /** ID of the currently logged-in user */
  currentUserId?: string;
  /** Whether the linking popover is open */
  isLinkingOpen: boolean;
  /** Function to toggle linking popover */
  setIsLinkingOpen: (v: boolean) => void;
  /** Currently active tab in the linking popover */
  activeTab: 'docs' | 'fokeras';
  /** Function to switch active tab in linking popover */
  setActiveTab: (v: 'docs' | 'fokeras') => void;
  /** List of available documents for linking */
  docsData?: { myDocuments: LinkableDoc[] } | null;
  /** List of available fokeras for linking */
  fokerasData?: { myFokeras: LinkableFokera[] } | null;
  /** Loading state for documents query */
  docsLoading: boolean;
  /** Loading state for fokeras query */
  fokerasLoading: boolean;
  /** Ref for the hidden file upload input */
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  /** List of workspace members for resolution of live assignee IDs */
  members: Member[];
  /** Handler for file input change */
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Handler for removing an attachment */
  onRemoveAttachment: (params: {
    ticketId: string;
    uploadId: string;
    ticket: NonNullable<TicketSidebarProps['ticket']>;
  }) => void | Promise<unknown>;
  /** Handler for linking a document */
  onLinkDoc: (documentId: string) => void;
  /** Handler for unlinking a document */
  onUnlinkDoc: (documentId: string) => void | Promise<unknown>;
  /** Handler for linking a fokera */
  onLinkFokera: (fokeraId: string) => void;
  /** Handler for unlinking a fokera */
  onUnlinkFokera: (fokeraId: string) => void | Promise<unknown>;
  /** Handler for toggling watcher status */
  onToggleWatcher: () => void;
  /** Handler for navigating to a linked document */
  onNavigateToDoc: (documentId: string) => void;
  /** Handler for navigating to fokera view */
  onNavigateToFokera: () => void;
}

/**
 * SidebarSection provides a consistent wrapper for sidebar modules.
 */
function SidebarSection({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          {label}
        </h4>
        {action}
      </div>
      {children}
    </div>
  );
}

/**
 * TicketSidebar renders utility sections like assignees, attachments, and linked assets.
 * It uses form context to ensure it stays in sync with unsaved changes in the main form.
 *
 * @param props - See {@link TicketSidebarProps}
 */
export function TicketSidebar({
  ticket,
  ticketId,
  isCreateMode,
  readOnly = false,
  canDelete = true,
  isUploading,
  currentUserId,
  isLinkingOpen,
  setIsLinkingOpen,
  activeTab,
  setActiveTab,
  docsData,
  fokerasData,
  docsLoading,
  fokerasLoading,
  fileInputRef,
  members,
  onFileChange,
  onRemoveAttachment,
  onLinkDoc,
  onUnlinkDoc,
  onLinkFokera,
  onUnlinkFokera,
  onToggleWatcher,
  onNavigateToDoc,
  onNavigateToFokera,
}: TicketSidebarProps) {
  const [viewingImage, setViewingImage] = useState<{
    url: string;
    filename: string;
  } | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<
    | { kind: 'attachment'; uploadId: string; filename: string }
    | { kind: 'document'; id: string; name: string }
    | { kind: 'fokera'; id: string; name: string }
    | null
  >(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const canLinkAsset = !readOnly && !isCreateMode && Boolean(ticketId);
  const canRemoveItems = !readOnly && canDelete;

  const handleConfirmRemoval = async () => {
    if (!pendingRemoval) return;
    setIsRemoving(true);
    try {
      if (pendingRemoval.kind === 'attachment') {
        await onRemoveAttachment({
          ticketId: ticketId || '',
          uploadId: pendingRemoval.uploadId,
          ticket: ticket || { attachments: [] },
        });
      } else if (pendingRemoval.kind === 'document') {
        await onUnlinkDoc(pendingRemoval.id);
      } else {
        await onUnlinkFokera(pendingRemoval.id);
      }
      setPendingRemoval(null);
    } catch {
      // Leave dialog open on error so user can retry or cancel
    } finally {
      setIsRemoving(false);
    }
  };
  const { watch } = useFormContext<TicketDialogValues>();

  const watchedAssigneeIds = watch('assigneeIds');
  const formAssigneeIds = useMemo(
    () => watchedAssigneeIds || [],
    [watchedAssigneeIds],
  );
  const formDueDate = watch('dueDate');
  const parsedDueDate = parseLocalDate(formDueDate);

  const isWatching = ticket?.watchers?.some((w) => w.user.id === currentUserId);
  const imageAtts = (ticket?.attachments || []).filter((att) =>
    isImageMime(att.upload?.mimeType || ''),
  );
  const fileAtts = (ticket?.attachments || []).filter(
    (att) => !isImageMime(att.upload?.mimeType || ''),
  );

  const linkedDocumentIds = useMemo(() => {
    return new Set((ticket?.documentLinks || []).map((l) => l.document.id));
  }, [ticket?.documentLinks]);

  const linkedFokeraIds = useMemo(() => {
    return new Set((ticket?.fokeraLinks || []).map((l) => l.fokera.id));
  }, [ticket?.fokeraLinks]);

  // Resolve current assignees from form state and member list
  const currentAssignees = useMemo(() => {
    const assigneeSet = new Set(formAssigneeIds);
    return members
      .filter((m) => assigneeSet.has(m.userId))
      .map((m) => ({
        id: m.userId,
        name: m.user?.name,
        image: m.user?.image,
      }));
  }, [members, formAssigneeIds]);

  return (
    <div className="w-full lg:w-80 xl:w-96 shrink-0 flex flex-col bg-muted/10 border-t lg:border-t-0 lg:border-l border-border/30">
      <ScrollArea className="flex-1">
        <div className="p-6 space-y-7">
          {/* ── People ─────────────────────────────────────────────── */}
          <SidebarSection label="People">
            <div className="space-y-2.5">
              {/* Assignees */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground flex items-center gap-2">
                  <UserIcon className="size-3" /> Assignee
                </span>
                {currentAssignees.length > 0 ? (
                  <AvatarGroup>
                    {currentAssignees.map((user) => (
                      <Tooltip key={user.id}>
                        <TooltipTrigger asChild>
                          <Avatar size="sm" className="cursor-default">
                            <AvatarImage
                              src={resolveUserAvatar(
                                user.image,
                                user.id || user.name,
                              )}
                              alt={user.name || ''}
                              className="rounded-full object-cover"
                            />
                            <AvatarFallback>
                              {(user.name || 'U')[0]}
                            </AvatarFallback>
                          </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>{user.name}</TooltipContent>
                      </Tooltip>
                    ))}
                  </AvatarGroup>
                ) : (
                  <span className="text-xs text-muted-foreground italic">
                    Unassigned
                  </span>
                )}
              </div>
              {/* Watcher count */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground flex items-center gap-2">
                  <Eye className="size-3" /> Watchers
                </span>
                <Badge
                  variant="outline"
                  className="h-4 px-1.5 text-[10px] font-semibold rounded-md bg-muted text-foreground border-border tabular-nums"
                >
                  {(ticket?.watchers || []).length}
                </Badge>
              </div>
            </div>
          </SidebarSection>

          <Separator className="bg-border/30" />

          {/* ── Dates ──────────────────────────────────────────────── */}
          <SidebarSection label="Dates">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground flex items-center gap-2">
                <CalendarIcon className="size-3" /> Due Date
              </span>
              <span
                className={
                  parsedDueDate ? 'font-medium' : 'italic text-muted-foreground'
                }
              >
                {parsedDueDate
                  ? format(parsedDueDate, 'MMM d, yyyy')
                  : 'No due date'}
              </span>
            </div>
          </SidebarSection>

          <Separator className="bg-border/30" />

          {/* ── Attachments ────────────────────────────────────────── */}
          <SidebarSection
            label="Attachments"
            action={
              !readOnly ? (
                <>
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/*,video/*"
                    onChange={onFileChange}
                  />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground hover:text-primary"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                        aria-label="Upload attachment"
                      >
                        {isUploading ? (
                          <Loader2
                            className="size-3 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Paperclip className="size-3" aria-hidden="true" />
                        )}
                        <span className="sr-only">Upload attachment</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      <p>Upload attachment</p>
                    </TooltipContent>
                  </Tooltip>
                </>
              ) : undefined
            }
          >
            {/* Image grid — Compact 3-column grid with Image Viewer Modal */}
            {imageAtts.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {imageAtts.map((att) => (
                  <div
                    key={att.id}
                    className="group relative rounded-lg overflow-hidden border border-border/30 bg-muted/20 aspect-square cursor-pointer hover:ring-2 hover:ring-primary/40 transition-all"
                    onClick={() =>
                      setViewingImage({
                        url: att.upload?.url || '',
                        filename: att.upload?.filename || 'Attachment',
                      })
                    }
                  >
                    <Image
                      src={att.upload?.url || ''}
                      alt={att.upload?.filename || 'Attachment'}
                      fill
                      className="object-cover transition-transform duration-200 group-hover:scale-105"
                      sizes="100px"
                    />
                    {/* Hover overlay */}
                    <div className="absolute inset-0 bg-transparent group-hover:bg-scrim transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                      <div
                        className="flex gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() =>
                                setViewingImage({
                                  url: att.upload?.url || '',
                                  filename:
                                    att.upload?.filename || 'Attachment',
                                })
                              }
                              aria-label="View image"
                              className="p-1 rounded-full bg-porcelain/20 hover:bg-porcelain/35 text-porcelain transition-colors focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <Eye className="size-3" aria-hidden="true" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>View image</p>
                          </TooltipContent>
                        </Tooltip>

                        {canRemoveItems && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingRemoval({
                                    kind: 'attachment',
                                    uploadId: att.upload.id,
                                    filename:
                                      att.upload?.filename || 'this attachment',
                                  })
                                }
                                aria-label="Remove attachment"
                                className="p-1 rounded-full bg-porcelain/20 hover:bg-red-500/80 text-porcelain transition-colors focus-visible:ring-2 focus-visible:outline-none"
                              >
                                <X className="size-3" aria-hidden="true" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" sideOffset={6}>
                              <p>Remove attachment</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </div>
                    {/* Filename strip */}
                    <div className="absolute bottom-0 left-0 right-0 px-1 py-0.5 bg-obsidian/80 text-[8px] text-porcelain/90 truncate opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                      {att.upload?.filename}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Non-image / video file attachments */}
            {fileAtts.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
              >
                <div className="size-6 rounded bg-primary/5 flex items-center justify-center shrink-0">
                  {isVideoMime(att.upload?.mimeType) ? (
                    <Film
                      className="size-3 text-primary/60"
                      aria-hidden="true"
                    />
                  ) : (
                    <Paperclip
                      className="size-3 text-primary/60"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0 overflow-hidden">
                  <p className="text-[11px] font-medium truncate">
                    {att.upload?.filename}
                  </p>
                  <p className="text-[9px] text-muted-foreground uppercase">
                    {(att.upload?.size / 1024 / 1024).toFixed(2)} MB ·{' '}
                    {att.upload?.mimeType.split('/')[1]}
                  </p>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <a
                        href={att.upload?.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="View attachment"
                        className="p-1 hover:text-primary focus-visible:ring-2 focus-visible:outline-none rounded"
                      >
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>View attachment</p>
                    </TooltipContent>
                  </Tooltip>

                  {canRemoveItems && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingRemoval({
                              kind: 'attachment',
                              uploadId: att.upload.id,
                              filename:
                                att.upload?.filename || 'this attachment',
                            })
                          }
                          aria-label="Remove attachment"
                          className="p-1 hover:text-red-500 focus-visible:ring-2 focus-visible:outline-none rounded"
                        >
                          <X className="size-3" aria-hidden="true" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        <p>Remove attachment</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>
            ))}

            {/* Empty state */}
            {(!ticket?.attachments || ticket.attachments.length === 0) &&
              (readOnly ? (
                <div className="w-full flex flex-col items-center justify-center py-5 gap-1.5 text-muted-foreground/60 border border-dashed border-border/50 rounded-lg">
                  <ImageIcon className="size-6" aria-hidden="true" />
                  <p className="text-[11px] italic">No attachments</p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex flex-col items-center justify-center py-6 gap-2 text-muted-foreground/60 border border-dashed border-border/50 rounded-lg hover:border-primary/30 hover:text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  <ImageIcon className="size-7" aria-hidden="true" />
                  <p className="text-[11px]">Click to upload an attachment</p>
                </button>
              ))}
          </SidebarSection>

          {/* ── Image Viewer Dialog ─────────────────────────────────── */}
          <Dialog
            open={!!viewingImage}
            onOpenChange={(open) => !open && setViewingImage(null)}
          >
            <DialogContent className="sm:max-w-4xl p-4 flex flex-col items-center justify-center bg-background border-border">
              <DialogHeader className="w-full flex items-center justify-between pb-2 border-b border-border/20">
                <DialogTitle className="text-sm font-semibold truncate max-w-[85%]">
                  {viewingImage?.filename || 'Attachment Preview'}
                </DialogTitle>
              </DialogHeader>
              <div className="relative w-full max-h-[75vh] flex items-center justify-center overflow-hidden p-2 my-2">
                {viewingImage?.url && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={viewingImage.url}
                    alt={viewingImage.filename || 'Attachment preview'}
                    className="max-h-[70vh] max-w-full object-contain rounded-md shadow-lg"
                  />
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Separator className="bg-border/30" />

          {/* ── Linked Assets ──────────────────────────────────────── */}
          <SidebarSection
            label="Linked Assets"
            action={
              !readOnly ? (
                !canLinkAsset ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex">
                        <Button
                          variant="ghost"
                          size="icon"
                          data-testid="ticket-add-linked-asset"
                          className="size-6 text-muted-foreground"
                          disabled
                          aria-label="Add linked asset"
                        >
                          <Plus className="size-3" aria-hidden="true" />
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      <p>Save the ticket first</p>
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <Popover open={isLinkingOpen} onOpenChange={setIsLinkingOpen}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            data-testid="ticket-add-linked-asset"
                            className="size-6 text-muted-foreground hover:text-primary"
                            aria-label="Add linked asset"
                          >
                            <Plus className="size-3" aria-hidden="true" />
                          </Button>
                        </PopoverTrigger>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        <p>Add linked asset</p>
                      </TooltipContent>
                    </Tooltip>
                <PopoverContent className="w-80 p-0" align="end">
                  <Tabs
                    defaultValue="docs"
                    value={activeTab}
                    onValueChange={(v) => setActiveTab(v as 'docs' | 'fokeras')}
                    className="w-full"
                  >
                    <div className="p-2 border-b">
                      <TabsList className="grid grid-cols-2 w-full">
                        <TabsTrigger
                          value="docs"
                          data-testid="ticket-link-tab-docs"
                          className="text-xs"
                        >
                          Docs
                        </TabsTrigger>
                        <TabsTrigger
                          value="fokeras"
                          data-testid="ticket-link-tab-fokeras"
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
                        className="max-h-80 no-scrollbar"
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
                              .filter((doc) => !linkedDocumentIds.has(doc.id))
                              .map((doc) => (
                                <CommandItem
                                  key={doc.id}
                                  value={
                                    doc.name
                                      ? `${doc.name} ${doc.id}`
                                      : `untitled ${doc.id}`
                                  }
                                  onSelect={() => {
                                    onLinkDoc(doc.id);
                                    setIsLinkingOpen(false);
                                  }}
                                  className="flex items-center gap-3 px-3 py-2 cursor-pointer"
                                >
                                  <FileText className="size-4 shrink-0 text-primary" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">
                                      {doc.name || 'Untitled Document'}
                                    </p>
                                  </div>
                                  <Plus className="size-3 shrink-0 text-muted-foreground" />
                                </CommandItem>
                              ))}
                          {activeTab === 'fokeras' &&
                            fokerasData?.myFokeras
                              .filter((f) => !linkedFokeraIds.has(f.id))
                              .map((f) => (
                                <CommandItem
                                  key={f.id}
                                  value={
                                    f.name
                                      ? `${f.name} ${f.id}`
                                      : `untitled ${f.id}`
                                  }
                                  onSelect={() => {
                                    onLinkFokera(f.id);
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
                )
              ) : undefined
            }
          >
            <div className="space-y-2">
              {/* Document links */}
              {(ticket?.documentLinks || []).map((link) => (
                <div
                  key={link.id}
                  className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                >
                  <button
                    type="button"
                    onClick={() => onNavigateToDoc(link.document.id)}
                    className="flex items-center gap-2 flex-1 min-w-0 hover:underline cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 rounded"
                  >
                    <div className="size-6 rounded bg-primary/10 flex items-center justify-center shrink-0">
                      <FileText
                        className="size-3 text-primary"
                        aria-hidden="true"
                      />
                    </div>
                    <span className="text-[11px] font-medium truncate">
                      {link.document?.name}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                    {canRemoveItems && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingRemoval({
                                kind: 'document',
                                id: link.document.id,
                                name: link.document?.name || 'this document',
                              })
                            }
                            aria-label="Unlink document"
                            className="p-1 hover:text-red-500 focus-visible:ring-2 focus-visible:outline-none rounded"
                          >
                            <X className="size-3" aria-hidden="true" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          <p>Unlink document</p>
                        </TooltipContent>
                      </Tooltip>
                    )}

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => onNavigateToDoc(link.document.id)}
                          aria-label="Navigate to document"
                          className="p-1 hover:text-primary transition-colors focus-visible:ring-2 focus-visible:outline-none rounded"
                        >
                          <ArrowRight
                            className="size-3 text-muted-foreground hover:text-primary"
                            aria-hidden="true"
                          />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Navigate to document</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              ))}

              {/* Fokera links */}
              {(ticket?.fokeraLinks || []).map((link) => (
                <div
                  key={link.id}
                  className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                >
                  <button
                    type="button"
                    onClick={onNavigateToFokera}
                    className="flex items-center gap-2 flex-1 min-w-0 hover:underline cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 rounded"
                  >
                    <div className="size-6 rounded bg-purple-500/10 flex items-center justify-center shrink-0">
                      <Zap
                        className="size-3 text-purple-500"
                        aria-hidden="true"
                      />
                    </div>
                    <span className="text-[11px] font-medium truncate">
                      {link.fokera.name}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                    {canRemoveItems && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingRemoval({
                                kind: 'fokera',
                                id: link.fokera.id,
                                name: link.fokera?.name || 'this fokera',
                              })
                            }
                            aria-label="Unlink fokera"
                            className="p-1 hover:text-red-500 focus-visible:ring-2 focus-visible:outline-none rounded"
                          >
                            <X className="size-3" aria-hidden="true" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          <p>Unlink fokera</p>
                        </TooltipContent>
                      </Tooltip>
                    )}

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={onNavigateToFokera}
                          aria-label="Navigate to fokera"
                          className="p-1 hover:text-primary transition-colors focus-visible:ring-2 focus-visible:outline-none rounded"
                        >
                          <ArrowRight
                            className="size-3 text-muted-foreground hover:text-primary"
                            aria-hidden="true"
                          />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Navigate to fokera</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              ))}

              {!ticket?.documentLinks?.length &&
                !ticket?.fokeraLinks?.length && (
                  <div className="flex flex-col items-center justify-center py-4 text-center gap-2">
                    <p className="text-[11px] text-muted-foreground italic">
                      No linked assets
                    </p>
                    {!readOnly &&
                      (!canLinkAsset ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex">
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled
                                className="h-6 text-[10px] px-2 text-muted-foreground"
                              >
                                <Plus className="size-3 mr-1" aria-hidden="true" />{' '}
                                Link asset
                              </Button>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" sideOffset={6}>
                            <p>Save the ticket first</p>
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-[10px] px-2 text-primary hover:text-primary hover:bg-primary/10"
                          onClick={() => setIsLinkingOpen(true)}
                        >
                          <Plus className="size-3 mr-1" aria-hidden="true" />{' '}
                          Link asset
                        </Button>
                      ))}
                  </div>
                )}
            </div>
          </SidebarSection>
        </div>
      </ScrollArea>

      {/* ── Watchers footer ──────────────────────────────────────────── */}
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
              onClick={onToggleWatcher}
            >
              {isWatching ? (
                <>
                  <EyeOff className="size-3" aria-hidden="true" /> Stop watching
                </>
              ) : (
                <>
                  <Eye className="size-3" aria-hidden="true" /> Watch ticket
                </>
              )}
            </Button>
          </div>

          {ticket?.watchers && ticket.watchers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ticket.watchers.map((w) => (
                <Tooltip key={w.id}>
                  <TooltipTrigger asChild>
                    <div className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-md bg-background border border-border/50 text-[10px]">
                      <Avatar className="size-4 shrink-0">
                        {w.user.image ? (
                          <AvatarImage asChild src={w.user.image || undefined}>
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
                      <span className="max-w-25 truncate">
                        {w.user.name ||
                          w.user.email?.split('@')[0] ||
                          'Unknown'}
                      </span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    <p>{w.user.name || w.user.email || 'Watcher'}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          )}
        </div>
      </div>

      <AlertDialog
        open={!!pendingRemoval}
        onOpenChange={(open) => {
          if (!open && !isRemoving) setPendingRemoval(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingRemoval?.kind === 'attachment'
                ? 'Remove attachment?'
                : pendingRemoval?.kind === 'document'
                  ? 'Unlink document?'
                  : 'Unlink fokera?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemoval?.kind === 'attachment'
                ? `Are you sure you want to remove "${pendingRemoval.filename}" from this ticket?`
                : pendingRemoval?.kind === 'document'
                  ? `Are you sure you want to unlink "${pendingRemoval.name}" from this ticket?`
                  : `Are you sure you want to unlink "${pendingRemoval?.name}" from this ticket?`}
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
              {isRemoving
                ? 'Removing...'
                : pendingRemoval?.kind === 'attachment'
                  ? 'Remove'
                  : 'Unlink'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
