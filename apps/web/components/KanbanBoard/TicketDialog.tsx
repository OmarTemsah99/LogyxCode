'use client';

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { X } from 'lucide-react';
import { useSession } from '@/lib/auth-client';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import { uploadFile } from '@/lib/upload';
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
import {
  useApolloClient,
  useMutation,
  useQuery,
  useSubscription,
} from '@apollo/client/react';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

import {
  getPriorityColor,
  parseLocalDate,
  toLocalDateInputValue,
  type TicketDialogProps,
} from './TicketDialog/ticket-dialog.types';
import {
  getTicketDialogSchema,
  type TicketDialogValues,
} from './TicketDialog/ticket-dialog.schema';
import { TicketMainInfo } from './TicketDialog/TicketMainInfo';
import { TicketComments } from './TicketDialog/TicketComments';
import { TicketSidebar } from './TicketDialog/TicketSidebar';

/**
 * TicketDialog handles both ticket creation and editing within the Kanban board.
 * It manages full-stack validation using Zod and react-hook-form, and coordinates
 * interactions with the Apollo cache for real-time updates.
 *
 * @param props - See {@link TicketDialogProps}
 */
export const TicketDialog = ({
  open,
  ticketId,
  projectId,
  defaultStatus,
  columns,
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

  // ── Queries (Fetched early for validation context) ───────────────────
  const { data, loading, refetch } = useQuery(GetKanbanTicketDocument, {
    variables: { id: ticketId ?? '' },
    skip: !ticketId || !open,
  });

  const ticket = data?.kanbanTicket;

  const originalDueDate = toLocalDateInputValue(ticket?.dueDate);

  const resolverSchema = React.useMemo(() => {
    return getTicketDialogSchema(originalDueDate);
  }, [originalDueDate]);

  // ── Form configuration ───────────────────────────────────────────────
  const form = useForm<TicketDialogValues>({
    resolver: zodResolver(resolverSchema),
    mode: 'onBlur',
    defaultValues: {
      title: '',
      description: '',
      status: defaultStatus || columns[0]?.id || '',
      priority: TicketPriority.Medium,
      assigneeIds: [],
      dueDate: '',
    },
  });

  const {
    reset,
    handleSubmit,
    formState: { isDirty },
  } = form;

  // ── UI state ─────────────────────────────────────────────────────────
  const [commentText, setCommentText] = useState('');
  const [isLinkingOpen, setIsLinkingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'docs' | 'fokeras'>('docs');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Draft attachments & cleanup for create mode ─────────────────────
  const [draftAttachments, setDraftAttachments] = useState<
    Array<{
      id: string;
      upload: {
        id: string;
        url: string;
        filename: string;
        mimeType: string;
        size: number;
      };
    }>
  >([]);

  const draftAttachmentsRef = useRef(draftAttachments);
  useEffect(() => {
    draftAttachmentsRef.current = draftAttachments;
  }, [draftAttachments]);

  const [deleteUpload] = useMutation(DeleteUploadDocument);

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

  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
    null,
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
    onCompleted: () => {
      refetch();
      toast.success('Attachment removed');
    },
  });

  // ── Derived ───────────────────────────────────────────────────────────

  const members = membersData?.workspaceMembers ?? [];

  const priorityValue = form.watch('priority');
  const activePriorityColor = getPriorityColor(priorityValue || 'medium');

  // Effective ticket object (combines draft attachments during creation mode)
  const effectiveTicket = isCreateMode
    ? { attachments: draftAttachments, projectId }
    : ticket;

  // ── Effects ───────────────────────────────────────────────────────────

  const lastResetTicketId = useRef<string | null>(null);

  // Clear the sentinel and cleanup draft uploads whenever the dialog closes
  useEffect(() => {
    if (!open) {
      cleanupDraftAttachments();
      lastResetTicketId.current = null;
    }
  }, [open, cleanupDraftAttachments]);

  // Populate form with ticket data as soon as it arrives (edit mode).
  // Kept separate from the open/close effect so it fires whenever `ticket`
  // resolves — whether that's immediately from cache or after a network round-trip.
  useEffect(() => {
    if (!open) return;

    if (isCreateMode) {
      if (lastResetTicketId.current !== 'new') {
        reset({
          title: '',
          description: '',
          status: defaultStatus || columns[0]?.id || '',
          priority: TicketPriority.Medium,
          assigneeIds: [],
          dueDate: '',
        });
        lastResetTicketId.current = 'new';
      }
    } else if (ticket && lastResetTicketId.current !== ticket.id) {
      reset({
        title: ticket.title || '',
        description:
          typeof ticket.description === 'string' ? ticket.description : '',
        priority: (ticket.priority as TicketPriority) || TicketPriority.Medium,
        status: ticket.status || columns[0]?.id || '',
        assigneeIds: ticket.assignees?.map((a) => a.id) || [],
        dueDate: toLocalDateInputValue(ticket.dueDate),
      });
      lastResetTicketId.current = ticket.id;
    }
  }, [open, ticket, isCreateMode, defaultStatus, reset, columns]);

  // ── Handlers ──────────────────────────────────────────────────────────

  const onFormSubmit = async (values: TicketDialogValues) => {
    setIsSaving(true);
    try {
      if (isCreateMode) {
        const res = (await onCreate({
          ...values,
          dueDate: parseLocalDate(values.dueDate),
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
        onClose();
      } else if (ticket) {
        await onUpdate({
          ...values,
          id: ticket.id,
          dueDate: parseLocalDate(values.dueDate),
        });
        reset(values);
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
      cleanupDraftAttachments();
      onClose();
      return;
    }
    if (ticket) {
      reset({
        title: ticket.title || '',
        description:
          typeof ticket.description === 'string' ? ticket.description : '',
        priority: ticket.priority || TicketPriority.Medium,
        status: ticket.status || columns[0]?.id || '',
        assigneeIds: ticket.assignees?.map((a) => a.id) || [],
        dueDate: toLocalDateInputValue(ticket.dueDate),
      });
    }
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
      const uploadRes = await uploadFile(
        client,
        file,
        UploadContext.TicketAttachment,
        { projectId: ticket?.projectId || projectId },
      );
      const { id: uploadId, url } = uploadRes;
      const filename = file.name;
      const mimeType = file.type;
      const size = file.size;

      if (isCreateMode) {
        const newDraft = {
          id: uploadId,
          upload: { id: uploadId, url, filename, mimeType, size },
        };
        setDraftAttachments((prev) => [...prev, newDraft]);
        toast.success('Attachment added');
      } else {
        await addAttachment({ variables: { ticketId: ticketId!, uploadId } });
      }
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
      <DialogContent
        showCloseButton={false}
        className="h-[min(85dvh,calc(100dvh-2rem))] max-h-[calc(100dvh-2rem)] sm:max-h-[min(85dvh,calc(100dvh-2rem))] w-[calc(100%-2rem)] sm:max-w-[95vw] xl:max-w-300 2xl:max-w-350 p-0 flex flex-col bg-background border-border overflow-hidden gap-0"
      >
        <FormProvider {...form}>
          {/* Priority accent stripe */}
          <div
            className="h-0.75 w-full shrink-0 transition-colors duration-300"
            style={{ background: activePriorityColor }}
          />

          {/* Non-overlapping top bar with dedicated close button */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-border/50 bg-background shrink-0">
            <DialogHeader className="text-left min-w-0">
              <DialogTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">
                {isCreateMode ? 'Create Ticket' : 'Ticket Details'}
              </DialogTitle>
            </DialogHeader>
            <Tooltip>
              <TooltipTrigger asChild>
                <DialogClose asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Close ticket dialog"
                    className="size-7 text-muted-foreground hover:text-foreground shrink-0"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </DialogClose>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                <p>Close</p>
              </TooltipContent>
            </Tooltip>
          </div>

          {/* ── Loading skeleton ─────────────────────────────────────── */}
          {!isCreateMode && loading && !ticket && (
            <div className="flex-1 flex flex-col p-8 space-y-8 overflow-y-auto">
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
          {(isCreateMode || ticket) && (
            <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden min-h-0">
              {/* LEFT — main content flexbox container */}
              <div className="flex-1 flex flex-col lg:border-r border-border/50 min-w-0 lg:overflow-hidden">
                <form
                  onSubmit={handleSubmit(onFormSubmit)}
                  className="flex-1 flex flex-col min-h-0 lg:overflow-hidden"
                >
                  <ScrollArea className="flex-1 min-h-0">
                    <div className="px-5 sm:px-8 py-6 space-y-7">
                      <TicketMainInfo
                        isCreateMode={isCreateMode}
                        defaultStatus={defaultStatus || columns[0]?.id || ''}
                        isDirty={isDirty}
                        isSaving={isSaving}
                        readOnly={isViewer}
                        members={members}
                        membersLoading={membersLoading}
                        onCancel={handleCancelEdit}
                        onClose={onClose}
                        columns={columns}
                      />

                      {/* Comments — edit mode only, inside ScrollArea so never squeezed */}
                      {!isCreateMode && ticket && (
                        <TicketComments
                          comments={ticket.comments || []}
                          commentText={commentText}
                          setCommentText={setCommentText}
                          currentUserId={session?.user?.id}
                          readOnly={isViewer}
                          canDeleteComment={canDeleteItem}
                          onAddComment={handleAddComment}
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
                      )}
                    </div>
                  </ScrollArea>
                </form>
              </div>

              {/* RIGHT — sidebar */}
              {(isCreateMode || ticket) && (
                <TicketSidebar
                  ticket={effectiveTicket}
                  ticketId={ticketId}
                  isCreateMode={isCreateMode}
                  readOnly={isViewer}
                  canDelete={
                    isCreateMode
                      ? !isViewer
                      : canDeleteItem(ticket?.authorId)
                  }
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
                  members={members}
                  onFileChange={handleFileUpload}
                  onRemoveAttachment={async ({ uploadId, ticket: t }) => {
                    if (isCreateMode) {
                      await deleteUpload({ variables: { id: uploadId } }).catch(
                        console.error,
                      );
                      setDraftAttachments((prev) =>
                        prev.filter((att) => att.upload.id !== uploadId),
                      );
                      toast.success('Attachment removed');
                    } else if (ticketId && t) {
                      await removeAttachment({
                        variables: { ticketId, uploadId },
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
                                    readField(
                                      'id',
                                      readField('upload', ref),
                                    ) !== uploadId,
                                );
                              },
                            },
                          });
                        },
                      });
                    }
                  }}
                  onLinkDoc={(documentId) =>
                    linkDoc({ variables: { ticketId: ticketId!, documentId } })
                  }
                  onUnlinkDoc={async (documentId) => {
                    await unlinkDoc({
                      variables: { ticketId: ticketId!, documentId },
                    });
                  }}
                  onLinkFokera={(fokeraId) =>
                    linkFokera({ variables: { ticketId: ticketId!, fokeraId } })
                  }
                  onUnlinkFokera={async (fokeraId) => {
                    await unlinkFokera({
                      variables: { ticketId: ticketId!, fokeraId },
                    });
                  }}
                  onToggleWatcher={handleToggleWatcher}
                  onNavigateToDoc={handleNavigateToDoc}
                  onNavigateToFokera={handleNavigateToFokera}
                />
              )}
            </div>
          )}
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
