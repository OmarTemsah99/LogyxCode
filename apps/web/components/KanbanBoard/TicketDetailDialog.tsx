'use client';

import React, { useState, useRef } from 'react';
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
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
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
} from '@/src/gql/graphql';
import { toast } from 'sonner';
import { useSession } from '@/lib/auth-client';
import { uploadFile } from '@/lib/upload';
import Link from 'next/link';

interface TicketDetailDialogProps {
  open: boolean;
  ticketId: string | undefined;
  onClose: () => void;
}

const PRIORITY_COLORS: Record<TicketPriority, string> = {
  [TicketPriority.Low]: 'bg-green-500/10 text-green-500 border-green-500/20',
  [TicketPriority.Medium]: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  [TicketPriority.High]: 'bg-red-500/10 text-red-500 border-red-500/20',
  [TicketPriority.Urgent]: 'bg-red-600 text-white border-red-600',
};

export const TicketDetailDialog = ({
  open,
  ticketId,
  onClose,
}: TicketDetailDialogProps) => {
  const client = useApolloClient();
  const [commentText, setCommentText] = useState('');
  const [isLinkingOpen, setIsLinkingOpen] = useState(false);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'docs' | 'fokeras'>('docs');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: session } = useSession();

  // Queries
  const { data, loading, refetch } = useQuery(GetKanbanTicketDocument, {
    variables: { id: ticketId ?? '' },
    skip: !ticketId || !open,
  });

  const { data: docsData } = useQuery(GetMyDocumentsDocument, {
    variables: { workspaceId: session?.user?.id || '' }, // Assuming user specific for now or needs organizational context
    skip: !isLinkingOpen || activeTab !== 'docs' || !session?.user?.id,
  });

  const { data: fokerasData } = useQuery(GetMyFokerasDocument, {
    variables: { workspaceId: session?.user?.id || '' },
    skip: !isLinkingOpen || activeTab !== 'fokeras' || !session?.user?.id,
  });

  // Subscriptions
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

  // Mutations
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
    onCompleted: (data) => {
      refetch();
      toast.success(data.toggleTicketWatcher ? 'Now watching' : 'Unwatched');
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

  if (!ticketId) return null;

  const ticket = data?.kanbanTicket;

  const handleAddComment = async () => {
    if (!commentText.trim()) return;
    try {
      await addComment({
        variables: {
          input: {
            ticketId: ticketId!,
            content: commentText.trim(),
          },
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
        {
          projectId: ticket?.projectId,
        },
      );

      await addAttachment({
        variables: {
          ticketId: ticketId!,
          uploadId,
        },
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      toast.error(`Upload failed: ${errorMessage}`);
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
        variables: {
          ticketId: ticketId!,
          userId: session.user.id,
        },
      });
    } catch {
      toast.error('Failed to update watcher');
    }
  };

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

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-4xl h-[85vh] p-0 flex flex-col bg-background/95 backdrop-blur-2xl border-primary/20 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{ticket?.title || 'Ticket Details'}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="animate-spin size-8 text-primary" />
          </div>
        ) : !ticket ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            Ticket not found
          </div>
        ) : (
          <>
            <div className="flex-1 flex overflow-hidden">
              {/* Main Content Area */}
              <div className="flex-1 flex flex-col border-r border-border/50">
                <ScrollArea className="flex-1">
                  <div className="p-8 space-y-8">
                    {/* Header: Title & Status */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <Badge
                          variant="outline"
                          className={
                            PRIORITY_COLORS[ticket.priority as TicketPriority]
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
                      <h2 className="text-3xl font-bold tracking-tight text-foreground/90 leading-tight">
                        {ticket.title}
                      </h2>
                    </div>

                    {/* Description */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Description
                      </h4>
                      <div className="text-foreground/80 leading-relaxed whitespace-pre-wrap min-h-[100px] p-4 rounded-xl bg-muted/30 border border-border/40">
                        {ticket.description || (
                          <span className="italic text-muted-foreground/50">
                            No description provided.
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Comments Section */}
                    <div className="space-y-6">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="size-4 text-primary" />
                        <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                          Comments
                        </h4>
                      </div>

                      <div className="space-y-4">
                        {(ticket.comments || []).map((comment) => (
                          <div key={comment.id} className="flex gap-4 group">
                            <Avatar className="size-8">
                              <AvatarImage
                                src={comment.author.image || undefined}
                              />
                              <AvatarFallback>
                                {comment.author?.name?.[0]}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">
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

                      <div className="space-y-3 pt-4">
                        <Textarea
                          placeholder="Add a comment..."
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          className="bg-background/50 border-primary/10 min-h-[100px] focus:border-primary/40 focus:ring-primary/10"
                        />
                        <div className="flex justify-end">
                          <Button
                            onClick={handleAddComment}
                            disabled={!commentText.trim()}
                            className="bg-primary hover:bg-primary/90 text-white"
                          >
                            Post Comment
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </ScrollArea>
              </div>

              {/* Sidebar Area */}
              <div className="w-80 flex flex-col bg-muted/20">
                <ScrollArea className="flex-1">
                  <div className="p-6 space-y-8">
                    {/* People Section */}
                    <div className="space-y-4">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        People
                      </h4>
                      <div className="space-y-3">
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
                                <AvatarImage
                                  src={ticket.assignee.image || undefined}
                                />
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

                    {/* Dates Section */}
                    <div className="space-y-4">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        Dates
                      </h4>
                      <div className="space-y-3">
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
                    </div>

                    <Separator className="bg-border/30" />

                    {/* Attachments Section */}
                    <div className="space-y-4">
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

                      <div className="space-y-2">
                        {(ticket.attachments || []).map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center gap-2 p-2 rounded-lg bg-background/50 border border-border/30 hover:border-primary/20 group"
                          >
                            <div className="size-6 rounded bg-primary/5 flex items-center justify-center">
                              <Paperclip className="size-3 text-primary/60" />
                            </div>
                            <div className="flex-1 min-w-0 overflow-hidden">
                              <p className="text-[11px] font-medium truncate">
                                {att.upload?.filename}
                              </p>
                              <p className="text-[9px] text-muted-foreground uppercase">
                                {(att.upload?.size / 1024 / 1024).toFixed(2)} MB
                                • {att.upload?.mimeType.split('/')[1]}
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
                          <p className="text-[11px] text-muted-foreground italic text-center py-2">
                            No attachments
                          </p>
                        )}
                      </div>
                    </div>

                    <Separator className="bg-border/30" />

                    {/* Links Section */}
                    <div className="space-y-4">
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
                              onValueChange={(v) => setActiveTab(v as 'docs' | 'fokeras')}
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
                                    placeholder="Search..."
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

                {/* Watcher Toggle Footer */}
                <div className="p-4 bg-background/50 border-t border-border/50">
                  <Button
                    variant="outline"
                    className="w-full text-xs gap-2 border-primary/10 bg-background/50"
                    onClick={handleToggleWatcher}
                  >
                    <Eye className="size-3" />
                    {ticket.watchers?.some(
                      (w) => w.user.id === session?.user?.id,
                    )
                      ? 'Watching'
                      : 'Watch Ticket'}
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
