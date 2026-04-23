import sys

def modify_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()

    # 1. Update the Button and Textarea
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

    # 2. Add Loader2 import
    old_import = """import { MessageSquare } from 'lucide-react';"""
    new_import = """import { MessageSquare, Loader2 } from 'lucide-react';"""
    content = content.replace(old_import, new_import)

    with open(filepath, 'w') as f:
        f.write(content)

modify_file('apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx')
