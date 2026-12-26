'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  useApolloClient,
  useMutation,
  useQuery,
  useSubscription,
} from '@apollo/client/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Maximize2, Minimize2, Paperclip } from 'lucide-react';
import { toast } from 'sonner';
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
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import { useSession } from '@/lib/auth-client';
import {
  SUPPORTED_ATTACHMENTS_SUMMARY,
  createWebLinkFile,
  isSupportedAttachmentFile,
  resolveAttachmentMimeType,
} from '@/lib/attachment-types';
import { uploadFile } from '@/lib/upload';
import { cn } from '@/lib/utils';
import {
  AddTicketAttachmentDocument,
  AddTicketCommentDocument,
  DeleteTicketCommentDocument,
  DeleteUploadDocument,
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
  ToggleTicketWatcherDocument,
  UnlinkDocumentFromTicketDocument,
  UnlinkFokeraFromTicketDocument,
  UploadContext,
} from '@/src/gql/graphql';
import { useUIStore, type TicketPeekMode } from '@/store/useUIStore';
import { DynamicTicketRichEditor } from './TicketDialog/DynamicTicketRichEditor';
import { TicketComments } from './TicketDialog/TicketComments';
import { TicketConnectedKnowledge } from './TicketDialog/TicketConnectedKnowledge';
import { TicketHeaderBar } from './TicketDialog/TicketHeaderBar';
import {
  TicketAttachmentsSection,
  TicketMetadataFooter,
  TicketPropertiesPanel,
  type TicketAttachmentItem,
} from './TicketDialog/TicketPropertiesPanel';
import { TicketQuickCreateModal } from './TicketDialog/TicketQuickCreateModal';
import {
  getPriorityColor,
  getStatusColor,
  parseLocalDate,
  toLocalDateInputValue,
  type TicketDialogProps,
} from './TicketDialog/ticket-dialog.types';
import {
  TICKET_DESCRIPTION_MAX_CHARS,
  isBlockNoteFloatingTarget,
} from './TicketDialog/ticket-rich-editor.utils';
import { useTicketShortcuts } from './TicketDialog/useTicketShortcuts';

interface TicketDraftState {
  title: string;
  description: string;
  status: string;
  priority: TicketPriority;
  assigneeIds: string[];
  dueDate: string;
}

const EMPTY_DRAFT: TicketDraftState = {
  title: '',
  description: '',
  status: '',
  priority: TicketPriority.Medium,
  assigneeIds: [],
  dueDate: '',
};

/**
 * TicketDialog implements Direction C (Hybrid Best-of-Both):
 * - Create Mode: Compact Linear-style Quick-Create Dialog with BlockNote WYSIWYG editor & horizontal property bar.
 * - Details / Edit Mode: Switchable Side Peek Drawer (keeps Kanban board interactive) ↔ 70/30 Center Modal,
 *   with optimistic instant property saves, auto-saving title/description, promoted Connected Knowledge strip,
 *   drag/paste attachments, and keyboard shortcuts (S/P/A/D/W/Esc).
 */
export const TicketDialog = ({
  open,
  ticketId,
  projectId,
  projectName,
  defaultStatus,
  columns,
  onClose,
  onSaved,
  onCreate,
  onUpdate,
  onDelete,
  openSource = 'board',
}: TicketDialogProps) => {
  const isCreateMode = !ticketId;

  const { data: session } = useSession();
  const { isDesktop, cloudUserId } = useWorkspaceMode();
  const sessionUserId = session?.user?.id;
  const effectiveUserId =
    isDesktop && cloudUserId ? cloudUserId : sessionUserId;
  const isOwnUserId = useCallback(
    (candidateId: string | null | undefined): boolean =>
      Boolean(
        candidateId &&
          ((effectiveUserId && candidateId === effectiveUserId) ||
            (sessionUserId && candidateId === sessionUserId)),
      ),
    [effectiveUserId, sessionUserId],
  );
  const client = useApolloClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const ticketPeekMode = useUIStore((s) => s.ticketPeekMode);
  const setTicketPeekMode = useUIStore((s) => s.setTicketPeekMode);

  // ── Queries ───────────────────────────────────────────────────────────
  const { data, loading, refetch } = useQuery(GetKanbanTicketDocument, {
    variables: { id: ticketId ?? '' },
    skip: !ticketId || !open,
  });

  const ticket = data?.kanbanTicket;

  const { data: projectData } = useQuery(GetProjectDocument, {
    variables: { id: projectId },
    skip: !projectId,
  });
  const workspaceId = projectData?.project?.organizationId;
  const { isViewer, canDeleteItem } = useWorkspacePermissions(workspaceId);

  const { data: membersData, loading: membersLoading } = useQuery(
    GetWorkspaceMembersDocument,
    { variables: { workspaceId: workspaceId ?? '' }, skip: !workspaceId },
  );

  // ── UI State ──────────────────────────────────────────────────────────
  const [commentText, setCommentText] = useState('');
  const [isLinkingOpen, setIsLinkingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'docs' | 'fokeras'>('docs');
  const [isUploading, setIsUploading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [dueDateOpen, setDueDateOpen] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
    null,
  );
  const [saveIndicator, setSaveIndicator] = useState<
    'idle' | 'saving' | 'saved'
  >('idle');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [modeOverride, setModeOverride] = useState<TicketPeekMode | null>(null);

  const [draft, setDraft] = useState<TicketDraftState>(EMPTY_DRAFT);
  const draftRef = useRef<TicketDraftState>(EMPTY_DRAFT);
  const hydratedTicketIdRef = useRef<string | null>(null);
  const pendingSaveTimerRef = useRef<number | null>(null);
  const savedClearTimerRef = useRef<number | null>(null);
  const dirtyTextRef = useRef(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  // Reset per-open mode override when dialog opens/switches source
  useEffect(() => {
    if (!open) {
      setModeOverride(null);
      setIsDraggingFiles(false);
      dragDepthRef.current = 0;
      setStatusOpen(false);
      setPriorityOpen(false);
      setAssigneeOpen(false);
      setDueDateOpen(false);
      setIsDeleteConfirmOpen(false);
      setTitleError(null);
      setSaveIndicator('idle');
    } else if (openSource === 'deeplink') {
      setModeOverride('center');
    } else {
      setModeOverride(null);
    }
  }, [open, openSource, ticketId]);

  const effectivePeekMode: TicketPeekMode = modeOverride ?? ticketPeekMode;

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

  // ── Subscription ──────────────────────────────────────────────────────
  useSubscription(OnTicketUpdatedDocument, {
    variables: { ticketId: ticketId ?? '' },
    skip: !ticketId || !open,
    onData: ({ data: subData }) => {
      const event = subData.data?.ticketUpdated;
      if (event && !isOwnUserId(event.updatedBy)) {
        toast.info(
          `Ticket updated: ${event.changeType.replace('_', ' ').toLowerCase()}`,
        );
      }
      if (event) refetch();
    },
  });

  // ── Mutations ─────────────────────────────────────────────────────────
  const [deleteUpload] = useMutation(DeleteUploadDocument);
  const [draftAttachments, setDraftAttachments] = useState<
    TicketAttachmentItem[]
  >([]);
  const draftAttachmentsRef = useRef(draftAttachments);
  useEffect(() => {
    draftAttachmentsRef.current = draftAttachments;
  }, [draftAttachments]);

  const cleanupDraftAttachments = useCallback(() => {
    if (draftAttachmentsRef.current.length > 0) {
      draftAttachmentsRef.current.forEach((att) => {
        deleteUpload({ variables: { id: att.upload.id } }).catch((err) => {
          console.error('Failed to cleanup draft upload:', err);
        });
      });
      setDraftAttachments([]);
      draftAttachmentsRef.current = [];
    }
  }, [deleteUpload]);

  const [addComment, { loading: isAddingComment }] = useMutation(
    AddTicketCommentDocument,
    {
      onCompleted: () => {
        setCommentText('');
        refetch();
        toast.success('Comment added');
      },
    },
  );

  const [deleteComment] = useMutation(DeleteTicketCommentDocument, {
    onCompleted: () => {
      refetch();
      toast.success('Comment deleted');
      setDeletingCommentId(null);
    },
    onError: () => {
      setDeletingCommentId(null);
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
    refetchQueries: ['ProjectAttachments', 'GetDeletedUploads'],
    onCompleted: () => {
      refetch();
      toast.success('Attachment moved to Trash');
    },
  });

  // ── Hydration & Optimistic Save Engine ────────────────────────────────
  useEffect(() => {
    if (!open) {
      cleanupDraftAttachments();
      hydratedTicketIdRef.current = null;
      dirtyTextRef.current = false;
      if (pendingSaveTimerRef.current !== null) {
        window.clearTimeout(pendingSaveTimerRef.current);
        pendingSaveTimerRef.current = null;
      }
      if (savedClearTimerRef.current !== null) {
        window.clearTimeout(savedClearTimerRef.current);
        savedClearTimerRef.current = null;
      }
    }
  }, [open, cleanupDraftAttachments]);

  useEffect(() => {
    if (!open || isCreateMode || !ticket) return;
    if (hydratedTicketIdRef.current === ticket.id && dirtyTextRef.current) {
      return;
    }
    const next: TicketDraftState = {
      title: ticket.title || '',
      description:
        typeof ticket.description === 'string' ? ticket.description : '',
      status: ticket.status || columns[0]?.id || '',
      priority: (ticket.priority as TicketPriority) || TicketPriority.Medium,
      assigneeIds: ticket.assignees?.map((a) => a.id) || [],
      dueDate: toLocalDateInputValue(ticket.dueDate),
    };
    setDraft(next);
    draftRef.current = next;
    hydratedTicketIdRef.current = ticket.id;
    setTitleError(null);
  }, [open, isCreateMode, ticket, columns]);

  const persistTicketPatch = useCallback(
    async (patch: Partial<TicketDraftState>) => {
      if (!ticket || isViewer) return;
      const merged: TicketDraftState = {
        ...draftRef.current,
        ...patch,
      };
      draftRef.current = merged;
      setDraft(merged);

      const trimmedTitle = merged.title.trim();
      if (trimmedTitle.length < 3) {
        setTitleError('Title must be at least 3 characters.');
        return;
      }
      setTitleError(null);

      if (merged.description.length > TICKET_DESCRIPTION_MAX_CHARS) {
        toast.error(
          `Description must be at most ${TICKET_DESCRIPTION_MAX_CHARS} characters.`,
        );
        return;
      }

      if (savedClearTimerRef.current !== null) {
        window.clearTimeout(savedClearTimerRef.current);
        savedClearTimerRef.current = null;
      }
      setSaveIndicator('saving');
      dirtyTextRef.current = false;

      try {
        await onUpdate({
          id: ticket.id,
          title: trimmedTitle,
          description: merged.description,
          status: merged.status,
          priority: merged.priority,
          assigneeIds: merged.assigneeIds,
          dueDate: parseLocalDate(merged.dueDate),
        });
        onSaved?.();
        setSaveIndicator('saved');
        savedClearTimerRef.current = window.setTimeout(() => {
          setSaveIndicator('idle');
        }, 1600);
      } catch (err) {
        console.error('Failed to save ticket:', err);
        setSaveIndicator('idle');
        toast.error('Failed to save ticket changes');
      }
    },
    [ticket, isViewer, onUpdate, onSaved],
  );

  const scheduleTextSave = useCallback(
    (patch: Partial<Pick<TicketDraftState, 'title' | 'description'>>) => {
      if (!ticket || isViewer) return;
      dirtyTextRef.current = true;
      const next: TicketDraftState = { ...draftRef.current, ...patch };
      draftRef.current = next;
      setDraft(next);
      if (pendingSaveTimerRef.current !== null) {
        window.clearTimeout(pendingSaveTimerRef.current);
      }
      pendingSaveTimerRef.current = window.setTimeout(() => {
        pendingSaveTimerRef.current = null;
        void persistTicketPatch({});
      }, 1200);
    },
    [ticket, isViewer, persistTicketPatch],
  );

  const flushPendingTextSave = useCallback(() => {
    if (pendingSaveTimerRef.current !== null) {
      window.clearTimeout(pendingSaveTimerRef.current);
      pendingSaveTimerRef.current = null;
      if (dirtyTextRef.current && ticket && !isViewer) {
        void persistTicketPatch({});
      }
    }
  }, [ticket, isViewer, persistTicketPatch]);

  const handleClose = useCallback(() => {
    flushPendingTextSave();
    onClose();
  }, [flushPendingTextSave, onClose]);

  // ── Derived ───────────────────────────────────────────────────────────
  const members = membersData?.workspaceMembers ?? [];
  const activePriorityColor = getPriorityColor(draft.priority || 'medium');
  const activeColumn = columns.find(
    (col) => col.id === (draft.status || ticket?.status || defaultStatus),
  );
  const activeStatusLabel = activeColumn?.name ?? 'Todo';
  const activeStatusColor =
    activeColumn?.color || getStatusColor(activeStatusLabel);
  const resolvedProjectName =
    projectName || projectData?.project?.name || 'Project';
  const isWatching = Boolean(
    ticket?.watchers?.some((w) => isOwnUserId(w.user.id)),
  );

  const openOnlyPicker = useCallback(
    (target: 'status' | 'priority' | 'assignee' | 'dueDate') => {
      setStatusOpen(target === 'status');
      setPriorityOpen(target === 'priority');
      setAssigneeOpen(target === 'assignee');
      setDueDateOpen(target === 'dueDate');
    },
    [],
  );

  // ── Handlers ──────────────────────────────────────────────────────────
  const handleQuickCreate = useCallback(
    async (payload: {
      title: string;
      description: string;
      status: string;
      priority: TicketPriority;
      assigneeIds: string[];
      dueDate: Date | null;
      keepOpen: boolean;
    }): Promise<boolean> => {
      setIsCreating(true);
      try {
        const res = (await onCreate({
          title: payload.title,
          description: payload.description,
          status: payload.status,
          priority: payload.priority,
          assigneeIds: payload.assigneeIds,
          dueDate: payload.dueDate,
        })) as { data?: { createKanbanTicket?: { id: string } } } | undefined;

        const newTicketId = res?.data?.createKanbanTicket?.id;
        if (newTicketId && draftAttachmentsRef.current.length > 0) {
          for (const att of draftAttachmentsRef.current) {
            await addAttachment({
              variables: { ticketId: newTicketId, uploadId: att.upload.id },
            });
          }
        }
        setDraftAttachments([]);
        draftAttachmentsRef.current = [];
        onSaved?.();
        if (!payload.keepOpen) {
          onClose();
        }
        return true;
      } catch (err) {
        console.error('Failed to create ticket:', err);
        toast.error('Failed to create ticket');
        return false;
      } finally {
        setIsCreating(false);
      }
    },
    [onCreate, addAttachment, onSaved, onClose],
  );

  const uploadMediaFiles = useCallback(
    async (files: File[]) => {
      const validFiles = files.filter(isSupportedAttachmentFile);
      if (validFiles.length === 0) {
        toast.error(
          `Unsupported file type. Supported: ${SUPPORTED_ATTACHMENTS_SUMMARY}.`,
        );
        return;
      }
      if (validFiles.length < files.length) {
        toast.error(
          `Skipped ${files.length - validFiles.length} unsupported file(s). Supported: ${SUPPORTED_ATTACHMENTS_SUMMARY}.`,
        );
      }
      setIsUploading(true);
      try {
        for (const file of validFiles) {
          const uploadRes = await uploadFile(
            client,
            file,
            UploadContext.TicketAttachment,
            { projectId: ticket?.projectId || projectId },
          );
          const { id: uploadId, url } = uploadRes;
          const filename = file.name || `pasted-${Date.now()}.png`;
          const mimeType = uploadRes.mimeType || resolveAttachmentMimeType(file);
          const size = file.size;

          if (isCreateMode) {
            setDraftAttachments((prev) => [
              ...prev,
              { id: uploadId, upload: { id: uploadId, url, filename, mimeType, size } },
            ]);
            toast.success('Attachment added');
          } else if (ticketId) {
            await addAttachment({ variables: { ticketId, uploadId } });
          }
        }
      } catch (err) {
        toast.error(
          `Upload failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
        );
      } finally {
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [client, ticket?.projectId, projectId, isCreateMode, ticketId, addAttachment],
  );

  const handleAddWebLink = useCallback(
    async (url: string, title?: string) => {
      const { file } = createWebLinkFile(url, title);
      await uploadMediaFiles([file]);
    },
    [uploadMediaFiles],
  );

  const handleUploadInlineImage = useCallback(
    async (file: File): Promise<string> => {
      const { url } = await uploadFile(
        client,
        file,
        UploadContext.EditorInline,
        { projectId: ticket?.projectId || projectId },
      );
      return url;
    },
    [client, ticket?.projectId, projectId],
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    if (fileList.length === 0) return;
    void uploadMediaFiles(fileList);
  };

  const handleRemoveAttachment = async (uploadId: string) => {
    if (!ticketId || !ticket) return;
    await removeAttachment({
      variables: { ticketId, uploadId },
      optimisticResponse: {
        __typename: 'Mutation',
        removeTicketAttachment: true,
      },
      update: (cache) => {
        cache.modify({
          id: cache.identify(ticket),
          fields: {
            attachments(existingRefs, { readField }) {
              return existingRefs.filter(
                (ref: { __ref: string }) =>
                  readField('id', readField('upload', ref)) !== uploadId,
              );
            },
          },
        });
      },
    });
  };

  const handleToggleWatcher = useCallback(async () => {
    if (!ticketId) return;
    if (!session?.user?.id) {
      toast.error('You must be logged in to watch tickets');
      return;
    }
    try {
      await toggleWatcher({
        variables: { ticketId, userId: session.user.id },
      });
    } catch {
      toast.error('Failed to update watcher');
    }
  }, [session?.user?.id, ticketId, toggleWatcher]);

  useTicketShortcuts({
    enabled: open && !isCreateMode && Boolean(ticket) && !isDeleteConfirmOpen,
    readOnly: isViewer,
    onOpenStatus: () => openOnlyPicker('status'),
    onOpenPriority: () => openOnlyPicker('priority'),
    onOpenAssignee: () => openOnlyPicker('assignee'),
    onOpenDueDate: () => openOnlyPicker('dueDate'),
    onToggleWatch: () => void handleToggleWatcher(),
  });

  const handleCopyTicketLink = async () => {
    if (!ticket) return;
    const url = `${window.location.origin}/workspace?projectId=${ticket.projectId || projectId}&view=kanban&ticketId=${ticket.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Ticket link copied');
    } catch {
      toast.error('Failed to copy ticket link');
    }
  };

  const handleCopyTicketId = async () => {
    if (!ticket) return;
    try {
      await navigator.clipboard.writeText(ticket.id);
      toast.success('Ticket ID copied');
    } catch {
      toast.error('Failed to copy ticket ID');
    }
  };

  const handleDuplicateTicket = async () => {
    if (!ticket) return;
    try {
      await onCreate({
        title: `${ticket.title} (Copy)`,
        description:
          typeof ticket.description === 'string' ? ticket.description : '',
        priority: ticket.priority || TicketPriority.Medium,
        status: ticket.status || columns[0]?.id || '',
        assigneeIds: ticket.assignees?.map((a) => a.id) ?? [],
        dueDate: parseLocalDate(ticket.dueDate),
      });
      toast.success('Ticket duplicated');
    } catch {
      toast.error('Failed to duplicate ticket');
    }
  };

  const handleConfirmDeleteTicket = async () => {
    if (!ticket || !onDelete) return;
    setIsDeletingTicket(true);
    try {
      await onDelete(ticket.id);
      setIsDeleteConfirmOpen(false);
    } catch {
      toast.error('Failed to delete ticket');
    } finally {
      setIsDeletingTicket(false);
    }
  };

  const handleAddComment = async () => {
    if (!commentText.trim() || !ticketId) return;
    try {
      await addComment({
        variables: {
          input: { ticketId, content: commentText.trim() },
        },
      });
    } catch {
      toast.error('Failed to add comment');
    }
  };

  const handleNavigateToDoc = (documentId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('view');
    params.set('documentId', documentId);
    router.push(`?${params.toString()}`);
    handleClose();
  };

  const handleNavigateToFokera = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', 'thoughts');
    router.push(`?${params.toString()}`);
    handleClose();
  };

  const handleTogglePeekMode = () => {
    const next: TicketPeekMode = effectivePeekMode === 'side' ? 'center' : 'side';
    setModeOverride(next);
    setTicketPeekMode(next);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (isViewer || !Array.from(e.dataTransfer.types ?? []).includes('Files'))
      return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isViewer || !Array.from(e.dataTransfer.types ?? []).includes('Files'))
      return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (isViewer || !Array.from(e.dataTransfer.types ?? []).includes('Files'))
      return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFiles(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (isViewer) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    void uploadMediaFiles(files);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (isViewer) return;
    const mediaFiles = Array.from(e.clipboardData?.items ?? [])
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(
        (file): file is File =>
          file !== null && isSupportedAttachmentFile(file),
      );
    if (mediaFiles.length === 0) return;
    e.preventDefault();
    void uploadMediaFiles(mediaFiles);
  };

  // ── Create Mode → Compact Linear Quick-Create Modal ───────────────────
  if (isCreateMode) {
    return (
      <TicketQuickCreateModal
        open={open}
        projectName={resolvedProjectName}
        defaultStatus={defaultStatus || columns[0]?.id || ''}
        columns={columns}
        members={members}
        membersLoading={membersLoading}
        draftAttachments={draftAttachments}
        isUploading={isUploading}
        isSaving={isCreating}
        fileInputRef={fileInputRef}
        onFileChange={handleFileUpload}
        onUploadFiles={(files) => void uploadMediaFiles(files)}
        onAddWebLink={handleAddWebLink}
        onRemoveDraftAttachment={(uploadId) => {
          void deleteUpload({ variables: { id: uploadId } }).catch(
            console.error,
          );
          setDraftAttachments((prev) =>
            prev.filter((att) => att.upload.id !== uploadId),
          );
        }}
        onUploadInlineImage={handleUploadInlineImage}
        onCreate={handleQuickCreate}
        onClose={handleClose}
      />
    );
  }

  // ── Shared Detail Body (adapts to Side Peek or 70/30 Center Modal) ────
  const isSidePeek = effectivePeekMode === 'side';
  const canDeleteAssets = !isViewer && canDeleteItem(ticket?.authorId);
  const peekToggleButton = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          data-testid="ticket-toggle-peek-mode"
          onClick={handleTogglePeekMode}
          aria-label={
            isSidePeek ? 'Expand to center modal' : 'Switch to side peek'
          }
          className="mr-0.5 size-7 shrink-0 text-muted-foreground hover:text-foreground"
        >
          {isSidePeek ? (
            <Maximize2 className="size-3.5" aria-hidden="true" />
          ) : (
            <Minimize2 className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {isSidePeek ? 'Expand to 70/30 modal' : 'Switch to side peek'}
      </TooltipContent>
    </Tooltip>
  );

  const renderDetailContent = (titleSlot: React.ReactNode) => (
    <>
      <div
        className="h-0.75 w-full shrink-0 transition-colors duration-300"
        style={{ backgroundColor: activePriorityColor }}
      />

      {isDraggingFiles && !isViewer && (
        <div
          data-testid="ticket-drop-overlay"
          className="pointer-events-none absolute inset-3 z-50 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-popover/90 text-foreground backdrop-blur-sm"
        >
          <Paperclip className="size-8 text-primary" aria-hidden="true" />
          <p className="text-sm font-semibold">
            Drop images, videos, PDFs, HTML, or text files to attach
          </p>
          <p className="text-xs text-muted-foreground">
            Uploads immediately to this ticket
          </p>
        </div>
      )}

      <TicketHeaderBar
        projectName={resolvedProjectName}
        statusLabel={activeStatusLabel}
        statusColor={activeStatusColor}
        isCreateMode={false}
        readOnly={isViewer}
        ticketId={ticket?.id}
        watcherCount={ticket?.watchers?.length ?? 0}
        isWatching={isWatching}
        canDelete={Boolean(onDelete) && canDeleteItem(ticket?.authorId)}
        leadingAction={peekToggleButton}
        titleSlot={titleSlot}
        saveIndicator={saveIndicator}
        onProjectClick={handleClose}
        onStatusClick={() => openOnlyPicker('status')}
        onCopyLink={() => void handleCopyTicketLink()}
        onCopyId={() => void handleCopyTicketId()}
        onToggleWatch={() => void handleToggleWatcher()}
        onDuplicate={() => void handleDuplicateTicket()}
        onRequestDelete={() => setIsDeleteConfirmOpen(true)}
        onClose={handleClose}
      />

      {loading && !ticket ? (
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-36 w-full" />
          <div className="grid grid-cols-2 gap-4">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      ) : !ticket ? (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Ticket not found
        </div>
      ) : (
        <div
          className={cn(
            'flex min-h-0 flex-1 overflow-hidden',
            isSidePeek ? 'flex-col' : 'flex-col lg:flex-row',
          )}
        >
          {/* PRIMARY COLUMN */}
          <ScrollArea className="min-h-0 min-w-0 flex-1">
            <div className="space-y-6 px-5 py-5 sm:px-7">
              {/* Title */}
              <div className="space-y-1">
                <Label htmlFor="ticket-title" className="sr-only">
                  Ticket title
                </Label>
                {isViewer ? (
                  <h2 className="text-xl font-bold tracking-tight text-foreground">
                    {draft.title || ticket.title}
                  </h2>
                ) : (
                  <Input
                    id="ticket-title"
                    data-testid="ticket-title-input"
                    value={draft.title}
                    onChange={(e) =>
                      scheduleTextSave({ title: e.target.value })
                    }
                    onBlur={() => flushPendingTextSave()}
                    placeholder="Ticket title…"
                    className="h-auto border-transparent bg-transparent px-1 py-1 text-xl font-bold tracking-tight shadow-none hover:border-border/70 focus-visible:border-ring focus-visible:bg-input-bg"
                  />
                )}
                {titleError && (
                  <p role="alert" className="text-xs text-destructive">
                    {titleError}
                  </p>
                )}
              </div>

              {/* Side Peek compact horizontal properties bar */}
              {isSidePeek && (
                <TicketPropertiesPanel
                  layout="compact"
                  status={draft.status}
                  priority={draft.priority}
                  assigneeIds={draft.assigneeIds}
                  dueDate={draft.dueDate}
                  columns={columns}
                  members={members}
                  membersLoading={membersLoading}
                  readOnly={isViewer}
                  statusOpen={statusOpen}
                  onStatusOpenChange={setStatusOpen}
                  priorityOpen={priorityOpen}
                  onPriorityOpenChange={setPriorityOpen}
                  assigneeOpen={assigneeOpen}
                  onAssigneeOpenChange={setAssigneeOpen}
                  dueDateOpen={dueDateOpen}
                  onDueDateOpenChange={setDueDateOpen}
                  onPatchProperty={(patch) => void persistTicketPatch(patch)}
                />
              )}

              {/* BlockNote WYSIWYG Description */}
              <div className="space-y-2">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Description
                </h4>
                <DynamicTicketRichEditor
                  editorKey={ticket.id}
                  value={draft.description}
                  readOnly={isViewer}
                  uploadImage={handleUploadInlineImage}
                  onChange={(md) => scheduleTextSave({ description: md })}
                  onBlur={() => flushPendingTextSave()}
                />
              </div>

              {/* Promoted Connected Knowledge strip */}
              <TicketConnectedKnowledge
                documentLinks={ticket.documentLinks || []}
                fokeraLinks={ticket.fokeraLinks || []}
                readOnly={isViewer}
                canRemoveItems={canDeleteAssets}
                isLinkingOpen={isLinkingOpen}
                setIsLinkingOpen={setIsLinkingOpen}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                docsData={docsData}
                fokerasData={fokerasData}
                docsLoading={docsLoading}
                fokerasLoading={fokerasLoading}
                onLinkDoc={(documentId) =>
                  void linkDoc({ variables: { ticketId: ticket.id, documentId } })
                }
                onUnlinkDoc={async (documentId) => {
                  await unlinkDoc({
                    variables: { ticketId: ticket.id, documentId },
                  });
                }}
                onLinkFokera={(fokeraId) =>
                  void linkFokera({
                    variables: { ticketId: ticket.id, fokeraId },
                  })
                }
                onUnlinkFokera={async (fokeraId) => {
                  await unlinkFokera({
                    variables: { ticketId: ticket.id, fokeraId },
                  });
                }}
                onNavigateToDoc={handleNavigateToDoc}
                onNavigateToFokera={handleNavigateToFokera}
              />

              {/* Compact Side Peek attachments */}
              {isSidePeek && (
                <TicketAttachmentsSection
                  attachments={ticket.attachments || []}
                  readOnly={isViewer}
                  canDelete={canDeleteAssets}
                  isUploading={isUploading}
                  fileInputRef={fileInputRef}
                  onFileChange={handleFileUpload}
                  onAddWebLink={handleAddWebLink}
                  onRemoveAttachment={handleRemoveAttachment}
                  compact
                />
              )}

              {/* Comments */}
              <TicketComments
                comments={ticket.comments || []}
                commentText={commentText}
                setCommentText={setCommentText}
                currentUserId={session?.user?.id}
                readOnly={isViewer}
                canDeleteComment={canDeleteItem}
                onAddComment={() => void handleAddComment()}
                onDeleteComment={async (id) => {
                  setDeletingCommentId(id);
                  try {
                    await deleteComment({ variables: { id } });
                  } finally {
                    setDeletingCommentId(null);
                  }
                }}
                isAddingComment={isAddingComment}
                deletingCommentId={deletingCommentId}
              />

              {/* Compact Side Peek footer metadata */}
              {isSidePeek && (
                <TicketMetadataFooter
                  watchers={ticket.watchers || []}
                  author={ticket.author}
                  createdAt={ticket.createdAt}
                  updatedAt={ticket.updatedAt}
                  readOnly={isViewer}
                />
              )}
            </div>
          </ScrollArea>

          {/* RIGHT PROPERTIES RAIL (70/30 Center Modal only) */}
          {!isSidePeek && (
            <aside className="w-full shrink-0 border-t border-border bg-muted/15 lg:w-80 lg:border-t-0 lg:border-l xl:w-88">
              <ScrollArea className="h-full">
                <div className="p-5">
                  <TicketPropertiesPanel
                    layout="rail"
                    status={draft.status}
                    priority={draft.priority}
                    assigneeIds={draft.assigneeIds}
                    dueDate={draft.dueDate}
                    columns={columns}
                    members={members}
                    membersLoading={membersLoading}
                    readOnly={isViewer}
                    statusOpen={statusOpen}
                    onStatusOpenChange={setStatusOpen}
                    priorityOpen={priorityOpen}
                    onPriorityOpenChange={setPriorityOpen}
                    assigneeOpen={assigneeOpen}
                    onAssigneeOpenChange={setAssigneeOpen}
                    dueDateOpen={dueDateOpen}
                    onDueDateOpenChange={setDueDateOpen}
                    onPatchProperty={(patch) => void persistTicketPatch(patch)}
                    attachments={ticket.attachments || []}
                    canDeleteAttachments={canDeleteAssets}
                    isUploading={isUploading}
                    fileInputRef={fileInputRef}
                    onFileChange={handleFileUpload}
                    onAddWebLink={handleAddWebLink}
                    onRemoveAttachment={handleRemoveAttachment}
                    watchers={ticket.watchers || []}
                    author={ticket.author}
                    createdAt={ticket.createdAt}
                    updatedAt={ticket.updatedAt}
                  />
                </div>
              </ScrollArea>
            </aside>
          )}
        </div>
      )}
    </>
  );

  const interactOutsideGuard = (e: {
    target: EventTarget | null;
    preventDefault: () => void;
  }) => {
    if (isBlockNoteFloatingTarget(e.target)) {
      e.preventDefault();
      return;
    }
    if (
      isSidePeek &&
      e.target instanceof HTMLElement &&
      e.target.closest('[data-ticket-id]')
    ) {
      e.preventDefault();
    }
  };

  return (
    <>
      {isSidePeek ? (
        <Sheet
          open={open}
          modal={false}
          onOpenChange={(next) => !next && handleClose()}
        >
          <SheetContent
            side="right"
            hideOverlay
            showCloseButton={false}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={interactOutsideGuard}
            onPointerDownOutside={interactOutsideGuard}
            onEscapeKeyDown={(e) => {
              if (document.querySelector('.bn-suggestion-menu')) {
                e.preventDefault();
              }
            }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onPaste={handlePaste}
            className="flex w-full flex-col gap-0 overflow-hidden border-l border-border bg-background p-0 shadow-2xl sm:max-w-[560px] lg:max-w-[600px]"
          >
            {renderDetailContent(
              <SheetTitle className="sr-only">
                {ticket?.title || 'Ticket Details'}
              </SheetTitle>,
            )}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
          <DialogContent
            showCloseButton={false}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={interactOutsideGuard}
            onPointerDownOutside={interactOutsideGuard}
            onEscapeKeyDown={(e) => {
              if (document.querySelector('.bn-suggestion-menu')) {
                e.preventDefault();
              }
            }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onPaste={handlePaste}
            className="flex h-[min(85dvh,calc(100dvh-2rem))] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden border-border bg-background p-0 shadow-2xl sm:max-w-[95vw] xl:max-w-300 2xl:max-w-350"
          >
            {renderDetailContent(
              <DialogTitle className="sr-only">
                {ticket?.title || 'Ticket Details'}
              </DialogTitle>,
            )}
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog
        open={isDeleteConfirmOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isDeletingTicket) {
            setIsDeleteConfirmOpen(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete ticket?</AlertDialogTitle>
            <AlertDialogDescription>
              {ticket?.title
                ? `This permanently deletes "${ticket.title}". This action cannot be undone.`
                : 'This permanently deletes this ticket. This action cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingTicket}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingTicket}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDeleteTicket();
              }}
            >
              {isDeletingTicket ? 'Deleting…' : 'Delete ticket'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
