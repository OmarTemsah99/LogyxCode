'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Bold,
  Italic,
  Strikethrough,
  Save,
  Loader2,
  Pencil,
  Underline as UnderlineIcon,
  SeparatorHorizontal,
  Code,
  X,
  Type,
  Trash2,
} from 'lucide-react';
import { sanitize } from 'isomorphic-dompurify';
import { Marked } from 'marked';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const fokeraMarked = new Marked({
  gfm: true,
  breaks: true,
});

fokeraMarked.use({
  renderer: {
    strong(token) {
      return `<strong class="text-[#6155f5] font-bold">${this.parser.parseInline(token.tokens || [])}</strong>`;
    },
    em(token) {
      return `<em class="italic opacity-80">${this.parser.parseInline(token.tokens || [])}</em>`;
    },
    del(token) {
      return `<del class="line-through opacity-50">${this.parser.parseInline(token.tokens || [])}</del>`;
    },
    hr() {
      return `<hr class="my-6 border-[#6155f5]/20 shadow-[0_0_10px_rgba(97,85,245,0.1)]" />`;
    },
    code(token) {
      const escaped = token.text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
      return `<pre class="bg-[#1a1a2e]/90 dark:bg-black/60 p-4 rounded-xl border border-[#6155f5]/20 my-4 font-mono text-[11px] overflow-x-auto text-[#6155f5] dark:text-[#6155f5]/90 shadow-2xl backdrop-blur-md"><code>${escaped}</code></pre>`;
    },
    codespan(token) {
      const escaped = token.text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
      return `<code class="bg-[#6155f5]/10 dark:bg-[#6155f5]/15 px-1.5 py-0.5 rounded-md text-[#6155f5] font-mono text-[11px] border border-[#6155f5]/10">${escaped}</code>`;
    },
    paragraph(token) {
      return `<p class="mb-3 leading-relaxed">${this.parser.parseInline(token.tokens || [])}</p>`;
    },
  },
});

// Simple Markdown to HTML Parser
export const renderMarkdown = (
  text: string,
  placeholder: string = 'Write your thoughts...',
) => {
  if (!text)
    return `<p class="text-muted-foreground/30 italic">${placeholder}</p>`;

  // Handle custom underline before parsing markdown
  const preProcessedText = text.replace(
    /<u>(.*?)<\/u>/g,
    '<u class="underline decoration-[#6155f5]/50">$1</u>',
  );

  return fokeraMarked.parse(preProcessedText) as string;
};

interface FokeraEditorProps {
  name?: string | null;
  initialContent?: string | unknown;
  onChange?: (content: string) => void;
  onSave?: (content?: string) => void;
  onDelete?: () => void;
  onRename?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  isSaving?: boolean;
  isDirty?: boolean;
  selected?: boolean;
  isNew?: boolean;
  placeholder?: string;
  className?: string;
  dragHandleClass?: string;
  lockedBy?: { userId: string; name: string } | null;
  isReadOnly?: boolean;
}

const FokeraEditor: React.FC<FokeraEditorProps> = ({
  name,
  initialContent,
  onChange,
  onSave,
  onDelete,
  onRename,
  onFocus,
  onBlur,
  isSaving,
  isDirty,
  selected,
  isNew,
  placeholder = 'Write your thoughts...',
  className = '',
  dragHandleClass = '',
  lockedBy,
  isReadOnly,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (isNew) {
      setIsEditing(true);
      // Give it a tiny delay to ensure render is done and focus it
      const timer = setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          // Move cursor to end
          const val = textareaRef.current.value;
          textareaRef.current.setSelectionRange(val.length, val.length);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isNew]);

  const saveStatus = isSaving ? 'saving' : isDirty ? 'unsaved' : 'saved';

  useEffect(() => {
    if (initialContent) {
      if (typeof initialContent === 'string') {
        setContent(initialContent);
      } else if (Array.isArray(initialContent)) {
        try {
          const text = (initialContent as unknown[])
            .map(
              (b) =>
                (b as { content?: { text?: string }[] }).content?.[0]?.text ||
                '',
            )
            .join('\n');
          setContent(text);
        } catch (e) {
          console.warn('Failed to parse legacy content', e);
          setContent('');
        }
      }
    }
  }, [initialContent]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    setContent(newContent);
    onChange?.(newContent);
  };

  const insertText = useCallback(
    (before: string, after: string = '') => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selection = textarea.value.substring(start, end);
      const replacement = before + selection + after;

      const newContent =
        textarea.value.substring(0, start) +
        replacement +
        textarea.value.substring(end);

      setContent(newContent);
      onChange?.(newContent);

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + before.length, end + before.length);
      }, 0);
    },
    [onChange],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) {
      switch (e.key.toLowerCase()) {
        case 'b':
          e.preventDefault();
          insertText('**', '**');
          break;
        case 'i':
          e.preventDefault();
          insertText('_', '_');
          break;
        case 'u':
          e.preventDefault();
          insertText('<u>', '</u>');
          break;
        case 's':
          e.preventDefault();
          onSave?.();
          break;
      }
    }
  };

  return (
    <div
      className={`flex flex-col h-full w-full rounded-2xl overflow-hidden group/editor transition-all duration-500 bg-background/60 dark:bg-background/40 backdrop-blur-3xl border shadow-2xl relative ${selected ? 'border-[#6155f5]/60' : 'border-[#6155f5]/20 hover:border-[#6155f5]/30'} ${className}`}
      onClick={(e) => {
        if (!isEditing && !lockedBy && !isReadOnly) {
          setIsEditing(true);
          e.stopPropagation();
        }
      }}
    >
      {/* Background Brand Glow */}
      <div className="absolute inset-0 bg-[#6155f5]/3 dark:bg-[#6155f5]/2 pointer-events-none" />
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#6155f5]/10 blur-[100px] pointer-events-none rounded-full" />

      {/* Premium Integrated Header */}
      <div
        className={`h-12 shrink-0 bg-black/5 dark:bg-white/5 border-b border-[#6155f5]/10 flex items-center justify-between px-4 z-10 cursor-grab fokera-drag-handle active:cursor-grabbing group/header ${dragHandleClass}`}
      >
        <div className="flex-1 flex items-center gap-2.5 min-w-0 pr-4">
          <div className="w-2 h-2 rounded-full bg-[#6155f5] shadow-[0_0_10px_#6155f5] animate-pulse" />
          <span className="text-[10px] uppercase tracking-[0.2em] font-black text-[#6155f5] dark:text-[#6155f5]/80 truncate selection:bg-[#6155f5]/20">
            {name || 'Untethered Thought'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isReadOnly && (
            <div className="flex items-center gap-1.5 opacity-0 group-hover/header:opacity-100 focus-within:opacity-100 transition-all duration-300">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Rename thought bubble"
                className="h-8 w-8 text-muted-foreground hover:bg-[#6155f5]/10 hover:text-[#6155f5]  focus-visible:ring-2 focus-visible:ring-[#6155f5] rounded-xl nodrag"
                onClick={(e) => {
                  e.stopPropagation();
                  onRename?.();
                }}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete thought bubble"
                className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive  focus-visible:ring-2 focus-visible:ring-destructive rounded-xl nodrag"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.();
                }}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
              <div className="w-px h-4 bg-[#6155f5]/20 mx-1" />
            </div>
          )}
          {!isReadOnly && (
            <Button
              variant={saveStatus === 'unsaved' ? 'solid' : 'secondary'}
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onSave?.();
              }}
              disabled={saveStatus === 'saving' || saveStatus === 'saved'}
              className="flex items-center gap-2 h-8"
            >
              {saveStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span className="text-[10px] font-black tracking-tight uppercase whitespace-nowrap">
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : 'Save changes'}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* Dynamic Toolbar - Integrated Floating Style */}
      <div
        className={`flex items-center gap-1.5 px-3 border-b border-[#6155f5]/10 bg-[#6155f5]/5 transition-all duration-500 ease-in-out z-10 overflow-hidden ${isEditing ? 'opacity-100 h-10' : 'opacity-0 h-0'}`}
      >
        <TooltipProvider delayDuration={300}>
          <ToolbarButton
            onClick={() => insertText('**', '**')}
            icon={<Bold className="w-4 h-4" aria-hidden="true" />}
            label="Bold"
            shortcut="Ctrl+B"
          />
          <ToolbarButton
            onClick={() => insertText('_', '_')}
            icon={<Italic className="w-4 h-4" aria-hidden="true" />}
            label="Italic"
            shortcut="Ctrl+I"
          />
          <ToolbarButton
            onClick={() => insertText('~~', '~~')}
            icon={<Strikethrough className="w-4 h-4" aria-hidden="true" />}
            label="Strike"
          />
          <ToolbarButton
            onClick={() => insertText('<u>', '</u>')}
            icon={<UnderlineIcon className="w-4 h-4" aria-hidden="true" />}
            label="Underline"
            shortcut="Ctrl+U"
          />
          <div className="w-px h-5 bg-[#6155f5]/20 mx-1.5" />
          <ToolbarButton
            onClick={() => insertText('\n---\n')}
            icon={<SeparatorHorizontal className="w-4 h-4" aria-hidden="true" />}
            label="Divider"
          />
          <ToolbarButton
            onClick={() => insertText('```\n', '\n```')}
            icon={<Code className="w-4 h-4" aria-hidden="true" />}
            label="Code Block"
          />

          <div className="flex-1" />

          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close editor"
            onClick={(e) => {
              e.stopPropagation();
              setIsEditing(false);
            }}
            className="h-8 w-8 text-muted-foreground hover:text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/50 rounded-xl"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </TooltipProvider>
      </div>

      {/* Lock Indicator */}
      {lockedBy && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-[8px] font-bold uppercase tracking-tighter px-3 py-1 rounded-full z-60 shadow-[0_0_15px_rgba(245,158,11,0.5)] flex items-center gap-1.5 animate-in fade-in zoom-in duration-300">
          <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
          Locked by {lockedBy.name}
        </div>
      )}

      {/* Master Content Area */}
      <div
        className={`flex-1 relative min-h-0 bg-black/5 flex flex-col ${lockedBy ? 'opacity-60 grayscale-[0.5]' : ''}`}
      >
        {isEditing && !lockedBy ? (
          <textarea
            ref={textareaRef}
            value={content}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            onFocus={onFocus}
            onBlur={onBlur}
            placeholder={placeholder}
            autoFocus
            className="flex-1 w-full bg-transparent p-6 resize-none focus:outline-none focus:ring-0 text-[14px] leading-relaxed font-mono selection:bg-[#6155f5]/30 scrollbar-hide text-foreground/90 fokera-editor-textarea nowheel nodrag"
          />
        ) : (
          <div
            className="flex-1 w-full overflow-y-auto p-6 text-[14px] leading-relaxed cursor-text selection:bg-[#6155f5]/30 scrollbar-hide markdown-preview nowheel nodrag"
            dangerouslySetInnerHTML={{
              __html: sanitize(renderMarkdown(content, placeholder)),
            }}
          />
        )}

        {/* Interaction blocker for locked state */}
        {lockedBy && (
          <div
            className="absolute inset-0 z-50 cursor-not-allowed"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          />
        )}
      </div>

      {/* Glassy Footer / Context Bar */}
      <div className="px-4 py-2 bg-black/10 dark:bg-black/30 border-t border-[#6155f5]/10 flex justify-between items-center transition-all duration-300 backdrop-blur-md fokera-footer cursor-grab active:cursor-grabbing group/footer">
        <div className="flex items-center gap-4">
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all duration-300 ${isEditing ? 'bg-[#6155f5]/15 border-[#6155f5]/30' : 'bg-white/10 dark:bg-white/5 border-black/10 dark:border-white/10'}`}
          >
            <Type
              className={`w-3 h-3 ${isEditing ? 'text-[#6155f5]' : 'text-muted-foreground'}`}
            />
            <span
              className={`text-[9px] uppercase font-black tracking-widest ${isEditing ? 'text-[#6155f5]' : 'text-muted-foreground/60'}`}
            >
              {isEditing ? 'Edit Mode' : 'View Mode'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-muted-foreground/50 dark:text-muted-foreground/40 text-[9px] font-mono tracking-widest">
          <span className="flex items-center gap-1.5 hover:text-[#6155f5] transition-colors uppercase">
            {content.split(/\s+/).filter(Boolean).length} words
          </span>
          <div className="w-1 h-1 rounded-full bg-black/20 dark:bg-white/20" />
          <span className="flex items-center gap-1.5 hover:text-[#6155f5] transition-colors uppercase tabular-nums">
            {content.length} chars
          </span>
        </div>
      </div>
    </div>
  );
};

interface ToolbarButtonProps {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  onClick,
  icon,
  label,
  shortcut,
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 hover:bg-primary/10 hover:text-primary transition-colors nodrag"
        onClick={onClick}
        aria-label={label}
      >
        {icon}
      </Button>
    </TooltipTrigger>
    <TooltipContent side="top">
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-[10px] font-semibold">{label}</span>
        {shortcut && (
          <span className="text-[9px] opacity-60 font-mono">{shortcut}</span>
        )}
      </div>
    </TooltipContent>
  </Tooltip>
);

export default FokeraEditor;
