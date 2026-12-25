'use client';
import { useState } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { format } from 'date-fns';
import { MessageSquare, Loader2 } from 'lucide-react';
import { ConfirmationDialog } from '@/components/ThoughtsBoard/ConfirmationDialog';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { resolveUserAvatar } from '@/lib/mascot-avatars';

// ── Types ─────────────────────────────────────────────────────────────────

interface Comment {
  id: string;
  content: string;
  createdAt: string | Date;
  author: {
    id: string;
    name?: string | null;
    image?: string | null;
  };
}

/**
 * Props for the TicketComments component.
 */
interface TicketCommentsProps {
  /** List of comments to display */
  comments: Comment[];
  /** Current text in the comment input field */
  commentText: string;
  /** Callback to update the comment input field text */
  setCommentText: (v: string) => void;
  /** ID of the currently logged-in user (for delete permission) */
  currentUserId?: string;
  /** Whether the user is in read-only mode (viewer) */
  readOnly?: boolean;
  /** Role-aware helper determining if the current user can delete a comment */
  canDeleteComment?: (authorId?: string | null) => boolean;
  /** Callback to submit a new comment */
  onAddComment: () => void;
  /** Callback to delete a comment by ID */
  onDeleteComment: (id: string) => void;
  /** Whether a comment is currently being added */
  isAddingComment?: boolean;
  /** The ID of the comment currently being deleted */
  deletingCommentId?: string | null;
}

/**
 * TicketComments renders a list of comments and an input field for adding new ones.
 *
 * @param props - See {@link TicketCommentsProps}
 */
export function TicketComments({
  comments,
  commentText,
  setCommentText,
  currentUserId,
  readOnly = false,
  canDeleteComment,
  onAddComment,
  onDeleteComment,
  isAddingComment,
  deletingCommentId,
}: TicketCommentsProps) {
  const [commentToDelete, setCommentToDelete] = useState<string | null>(null);
  const { modKey, enterKey, formatShortcut } = usePlatformShortcuts();
  return (
    <div className="space-y-4 pt-4 border-t border-border/20">
      {/* Header */}
      <div className="flex items-center gap-2">
        <MessageSquare className="size-4 text-primary" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Comments
        </h4>
        {comments.length > 0 && (
          <Badge
            variant="secondary"
            className="h-4 px-1.5 text-[10px] font-semibold rounded-md"
          >
            {comments.length}
          </Badge>
        )}
      </div>

      {/* Comment list */}
      {comments.length > 0 && (
        <ScrollArea className="max-h-50 pr-4">
          <div className="space-y-4">
            {comments.map((comment) => (
              <div key={comment.id} className="flex gap-3 group">
                <Avatar className="size-7 shrink-0 mt-0.5">
                  <AvatarImage
                    src={resolveUserAvatar(
                      comment.author.image,
                      comment.author.id || comment.author.name,
                    )}
                  />
                  <AvatarFallback>{comment.author?.name?.[0]}</AvatarFallback>
                </Avatar>

                <div className="flex-1 space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      {comment.author?.name}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-muted-foreground">
                        {format(new Date(comment.createdAt), 'MMM d, h:mm a')}
                      </span>
                      {(canDeleteComment
                        ? canDeleteComment(comment.author.id)
                        : currentUserId === comment.author.id) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => setCommentToDelete(comment.id)}
                              aria-label="Delete comment"
                              disabled={deletingCommentId === comment.id}
                              className={`text-[10px] text-red-500 hover:text-red-600 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-red-500/50 rounded-sm px-1 transition-opacity flex items-center gap-1 ${
                                deletingCommentId === comment.id
                                  ? 'opacity-100 cursor-not-allowed'
                                  : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                              }`}
                            >
                              {deletingCommentId === comment.id ? (
                                <>
                                  <Loader2
                                    className="size-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                  <span className="sr-only">Deleting…</span>
                                </>
                              ) : (
                                'Delete'
                              )}
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Delete comment</p>
                          </TooltipContent>
                        </Tooltip>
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
      )}

      {/* Add comment */}
      {!readOnly && (
        <div className="space-y-2 pb-6">
          <Label htmlFor="comment-input" className="sr-only">
            Add comment
          </Label>
          <Textarea
            id="comment-input"
            data-testid="ticket-comment-input"
            placeholder={`Add a comment… (${formatShortcut([modKey, enterKey])} to post)`}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onAddComment();
            }}
            className="bg-background/50 border-primary/10 min-h-17.5 focus:border-primary/30 resize-none text-sm"
            disabled={isAddingComment}
          />
          <div className="flex justify-end">
            <Button
              onClick={onAddComment}
              data-testid="ticket-comment-submit"
              disabled={!commentText.trim() || isAddingComment}
              size="sm"
              className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs h-8 gap-2"
            >
              {isAddingComment && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {isAddingComment ? 'Posting...' : 'Post Comment'}
            </Button>
          </div>
        </div>
      )}

      <ConfirmationDialog
        isOpen={!!commentToDelete}
        onClose={() => setCommentToDelete(null)}
        onConfirm={async () => {
          if (commentToDelete) {
            await onDeleteComment(commentToDelete);
            setCommentToDelete(null);
          }
        }}
        title="Delete Comment"
        description="Are you sure you want to delete this comment? This action cannot be undone."
        confirmText="Delete"
        isLoading={!!deletingCommentId}
      />
    </div>
  );
}
