import sys
import os

def patch_dialog():
    filepath = 'apps/web/components/KanbanBoard/TicketDialog.tsx'
    with open(filepath, 'r') as f:
        content = f.read()

    # 1. Update the mutation definition
    old_mutation = """  const [addComment] = useMutation(AddTicketCommentDocument, {"""
    new_mutation = """  const [addComment, { loading: isAddingComment }] = useMutation(AddTicketCommentDocument, {"""
    content = content.replace(old_mutation, new_mutation)

    # 2. Update the TicketComments component call
    old_props = """                        onAddComment={handleAddComment}
                        onDeleteComment={(id) =>
                          deleteComment({ variables: { id } })
                        }"""
    new_props = """                        onAddComment={handleAddComment}
                        onDeleteComment={(id) =>
                          deleteComment({ variables: { id } })
                        }
                        isAddingComment={isAddingComment}"""
    content = content.replace(old_props, new_props)

    with open(filepath, 'w') as f:
        f.write(content)


def patch_comments():
    filepath = 'apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx'
    with open(filepath, 'r') as f:
        content = f.read()

    # 1. Update the Props interface
    old_props = """  /** Callback to delete a comment by ID */
  onDeleteComment: (id: string) => void;
}"""
    new_props = """  /** Callback to delete a comment by ID */
  onDeleteComment: (id: string) => void;
  /** Whether a comment is currently being added */
  isAddingComment?: boolean;
}"""
    content = content.replace(old_props, new_props)

    # 2. Update the component parameters
    old_params = """export function TicketComments({
  comments,
  commentText,
  setCommentText,
  currentUserId,
  onAddComment,
  onDeleteComment,
}: TicketCommentsProps) {"""
    new_params = """export function TicketComments({
  comments,
  commentText,
  setCommentText,
  currentUserId,
  onAddComment,
  onDeleteComment,
  isAddingComment,
}: TicketCommentsProps) {"""
    content = content.replace(old_params, new_params)

    # 3. Update the Button and Textarea
    old_textarea = """        <Textarea
          placeholder="Add a comment… (⌘↵ to post)"
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onAddComment();
          }}
          className="bg-background/50 border-primary/10 min-h-[80px] focus:border-primary/30 resize-none text-sm"
        />
        <div className="flex justify-end">
          <Button
            onClick={onAddComment}
            disabled={!commentText.trim()}
            size="sm"
            className="bg-primary hover:bg-primary/90 text-white text-xs h-8"
          >
            Post Comment
          </Button>
        </div>"""

    new_textarea = """        <Textarea
          placeholder="Add a comment… (⌘↵ to post)"
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onAddComment();
          }}
          className="bg-background/50 border-primary/10 min-h-[80px] focus:border-primary/30 resize-none text-sm"
          disabled={isAddingComment}
        />
        <div className="flex justify-end">
          <Button
            onClick={onAddComment}
            disabled={!commentText.trim() || isAddingComment}
            size="sm"
            className="bg-primary hover:bg-primary/90 text-white text-xs h-8 gap-2"
          >
            {isAddingComment && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {isAddingComment ? 'Posting...' : 'Post Comment'}
          </Button>
        </div>"""

    content = content.replace(old_textarea, new_textarea)

    # 4. Add Loader2 import
    old_import = """import { MessageSquare } from 'lucide-react';"""
    new_import = """import { MessageSquare, Loader2 } from 'lucide-react';"""
    content = content.replace(old_import, new_import)

    with open(filepath, 'w') as f:
        f.write(content)

patch_dialog()
patch_comments()
