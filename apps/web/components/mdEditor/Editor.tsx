'use client';

/**
 * @file Editor.tsx
 * @description BlockNote WYSIWYG editor component with dark/light theme support.
 * Uses @blocknote/shadcn for ShadCN-compatible UI.
 */

import { useEffect, useMemo } from 'react';
import {
  Block,
  BlockNoteSchema,
  createCodeBlockSpec,
  PartialBlock,
} from '@blocknote/core';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import { useTheme } from 'next-themes';
import { codeBlockOptions } from '@blocknote/code-block';

import '@blocknote/shadcn/style.css';
import '@blocknote/core/fonts/inter.css';

export interface EditorProps {
  initialContent?: PartialBlock[];
  onChange?: (blocks: Block[], markdown: string) => void;
  editable?: boolean;
}

const Editor = ({ initialContent, onChange, editable = true }: EditorProps) => {
  const { resolvedTheme } = useTheme();

  const editor = useCreateBlockNote({
    schema: BlockNoteSchema.create().extend({
      blockSpecs: {
        codeBlock: createCodeBlockSpec(codeBlockOptions),
      },
    }),
    initialContent: initialContent?.length ? initialContent : undefined,
  });

  useEffect(() => {
    if (!editable) {
      editor.isEditable = false;
    } else {
      editor.isEditable = true;
    }
  }, [editor, editable]);

  const blockNoteTheme = useMemo(() => {
    return resolvedTheme === 'dark' ? 'dark' : 'light';
  }, [resolvedTheme]);

  return (
    <BlockNoteView
      editor={editor}
      theme={blockNoteTheme}
      onChange={async () => {
        const markdown = await editor.blocksToMarkdownLossy(editor.document);
        onChange?.(editor.document, markdown);
      }}
    />
  );
};

export default Editor;
