import sys

def modify_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()

    # Update the component parameters to include isAddingComment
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

    with open(filepath, 'w') as f:
        f.write(content)

modify_file('apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx')
