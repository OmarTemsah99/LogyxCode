'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/lib/auth-client';
import { uploadFile } from '@/lib/upload';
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
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  PRIORITY_OPTIONS,
  TicketDialogProps,
} from './TicketDialog/ticket-dialog.types';
import { TicketMainInfo } from './TicketDialog/TicketMainInfo';
import { TicketComments } from './TicketDialog/TicketComments';
import { TicketSidebar } from './TicketDialog/TicketSidebar';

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

  // ── UI state ─────────────────────────────────────────────────────────
  const [commentText, setCommentText] = useState('');
  const [isLinkingOpen, setIsLinkingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'docs' | 'fokeras'>('docs');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Form fields ───────────────────────────────────────────────────────
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>(
    TicketPriority.Medium,
  );
  const [status, setStatus] = useState<TicketStatus>(defaultStatus);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('');

  // ── Queries ───────────────────────────────────────────────────────────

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

  // ── Subscription ──────────────────────────────────────────────────────

  useSubscription(OnTicketUpdatedDocument, {
    variables: { ticketId: ticketId ?? '' },
    skip: !ticketId || !open,
    onData: ({ data: subData }) => {
      const event = subData.data?.ticketUpdated;
      if (event && event.updatedBy !== session?.user?.id) {
        toast.info(
          `Ticket updated: ${event.changeType.replace('_', ' ').toLowerCase()}`,
        );
      }
      if (event) refetch();
    },
  });

  // ── Mutations ─────────────────────────────────────────────────────────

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

  // ── Derived ───────────────────────────────────────────────────────────

  const ticket = data?.kanbanTicket;
  const members = membersData?.workspaceMembers ?? [];

  const activePriorityColor =
    PRIORITY_OPTIONS.find((p) => p.value === priority)?.color ?? '#f59e0b';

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

  // ── Effects ───────────────────────────────────────────────────────────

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

  // ── Handlers ──────────────────────────────────────────────────────────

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
          status,
          dueDate: dueDate ? new Date(dueDate) : undefined,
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
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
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

  const handleNavigateToDoc = (documentId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('view');
    params.set('documentId', documentId);
    router.push(`?${params.toString()}`);
    onClose();
  };

  const handleNavigateToFokera = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', 'thoughts');
    router.push(`?${params.toString()}`);
    onClose();
  };

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-[1000px] xl:max-w-[1400px] p-0 flex flex-col bg-background/95 backdrop-blur-2xl border-primary/20 overflow-hidden gap-0">
        {/* Priority accent stripe */}
        <div
          className="h-[3px] w-full shrink-0 transition-colors duration-300"
          style={{ background: activePriorityColor }}
        />

        <DialogHeader className="sr-only">
          <DialogTitle>
            {isCreateMode ? 'Create Ticket' : ticket?.title || 'Ticket Details'}
          </DialogTitle>
        </DialogHeader>

        {/* ── Loading skeleton ─────────────────────────────────────── */}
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

        {/* ── Not found ────────────────────────────────────────────── */}
        {!isCreateMode && !loading && !ticket && (
          <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
            Ticket not found
          </div>
        )}

        {/* ── Main layout ──────────────────────────────────────────── */}
        {(isCreateMode || (!loading && ticket)) && (
          <div className="flex-1 flex overflow-hidden min-h-0">
            {/* LEFT — main content */}
            <div className="flex-1 flex flex-col border-r border-border/30 min-w-0">
              <ScrollArea className="flex-1">
                <div className="px-8 py-6 space-y-7">
                  <TicketMainInfo
                    title={title}
                    setTitle={setTitle}
                    description={description}
                    setDescription={setDescription}
                    priority={priority}
                    setPriority={setPriority}
                    status={status}
                    setStatus={setStatus}
                    assigneeIds={assigneeIds}
                    setAssigneeIds={setAssigneeIds}
                    dueDate={dueDate}
                    setDueDate={setDueDate}
                    isCreateMode={isCreateMode}
                    defaultStatus={defaultStatus}
                    isDirty={isDirty}
                    isSaving={isSaving}
                    members={members}
                    membersLoading={membersLoading}
                    onSave={handleSave}
                    onCancel={handleCancelEdit}
                    onClose={onClose}
                  />

                  {/* Comments — edit mode only */}
                  {!isCreateMode && ticket && (
                    <TicketComments
                      comments={ticket.comments || []}
                      commentText={commentText}
                      setCommentText={setCommentText}
                      currentUserId={session?.user?.id}
                      onAddComment={handleAddComment}
                      onDeleteComment={(id) =>
                        deleteComment({ variables: { id } })
                      }
                    />
                  )}
                </div>
              </ScrollArea>
            </div>

            {/* RIGHT — sidebar */}
            {(isCreateMode || ticket) && (
              <TicketSidebar
                ticket={ticket}
                ticketId={ticketId}
                isCreateMode={isCreateMode}
                isUploading={isUploading}
                currentUserId={session?.user?.id}
                isLinkingOpen={isLinkingOpen}
                setIsLinkingOpen={setIsLinkingOpen}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                docsData={docsData}
                fokerasData={fokerasData}
                docsLoading={docsLoading}
                fokerasLoading={fokerasLoading}
                fileInputRef={fileInputRef}
                onFileChange={handleFileUpload}
                onRemoveAttachment={({ ticketId: tid, uploadId, ticket: t }) =>
                  removeAttachment({
                    variables: { ticketId: tid, uploadId },
                    optimisticResponse: {
                      __typename: 'Mutation',
                      removeTicketAttachment: true,
                    },
                    update: (cache) => {
                      cache.modify({
                        id: cache.identify(t!),
                        fields: {
                          attachments(existingRefs, { readField }) {
                            return existingRefs.filter(
                              (ref: { __ref: string }) =>
                                readField('id', readField('upload', ref)) !==
                                uploadId,
                            );
                          },
                        },
                      });
                    },
                  })
                }
                onLinkDoc={(documentId) =>
                  linkDoc({ variables: { ticketId: ticketId!, documentId } })
                }
                onUnlinkDoc={(documentId) =>
                  unlinkDoc({ variables: { ticketId: ticketId!, documentId } })
                }
                onLinkFokera={(fokeraId) =>
                  linkFokera({ variables: { ticketId: ticketId!, fokeraId } })
                }
                onUnlinkFokera={(fokeraId) =>
                  unlinkFokera({ variables: { ticketId: ticketId!, fokeraId } })
                }
                onToggleWatcher={handleToggleWatcher}
                onNavigateToDoc={handleNavigateToDoc}
                onNavigateToFokera={handleNavigateToFokera}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
