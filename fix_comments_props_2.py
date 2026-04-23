import sys

def modify_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()

    # Update the component parameters to include isAddingComment
    old_props = """  /** Callback to delete a comment by ID */
  onDeleteComment: (id: string) => void;
}"""
    new_props = """  /** Callback to delete a comment by ID */
  onDeleteComment: (id: string) => void;
  /** Whether a comment is currently being added */
  isAddingComment?: boolean;
}"""
    content = content.replace(old_props, new_props)

    with open(filepath, 'w') as f:
        f.write(content)

modify_file('apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx')
