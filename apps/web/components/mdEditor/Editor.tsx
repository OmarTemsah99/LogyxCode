'use client';

/**
 * @file Editor.tsx
 * @description BlockNote WYSIWYG editor component with dark/light theme support.
 * Uses @blocknote/shadcn for ShadCN-compatible UI.
 */

import { useEffect, useMemo, useRef } from 'react';
import {
  Block,
  DefaultBlockSchema,
  DefaultInlineContentSchema,
  DefaultStyleSchema,
  BlockNoteSchema,
  createCodeBlockSpec,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  PartialBlock,
  BlockNoteEditor,
} from '@blocknote/core';
import {
  SuggestionMenuController,
  useCreateBlockNote,
  getDefaultReactSlashMenuItems,
} from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import { useTheme } from 'next-themes';
import { codeBlockOptions } from '@blocknote/code-block';
import {
  AlertCircleIcon,
  InfoIcon,
  LightbulbIcon,
  StarIcon,
  AlertTriangleIcon,
} from 'lucide-react';
import { useQuery, useApolloClient } from '@apollo/client/react';
import { ApolloClient } from '@apollo/client';

import { DocumentMention } from '../../lib/document-mention';
import { extractDocumentLinks } from '../../lib/extract-document-links';
import {
  parseInitialEditorContent,
  sanitizeCodeBlockLanguages,
} from '../../lib/code-block-languages';
import { GetMyDocumentsDocument, UploadContext } from '@/src/gql/graphql';
import type { GetMyDocumentsQuery } from '@/src/gql/graphql';
import { uploadFile } from '@/lib/upload';
import { resolveDesktopAssetUrl } from '@/lib/desktop-asset-url';
import { useWorkspace } from '@/components/workspace-context';
import { InfoBlock } from './customBlocks/InfoBlock';

import '@blocknote/shadcn/style.css';

export interface EditorProps {
  initialContent?: PartialBlock[] | unknown;
  rawContent?: string | null;
  onChange?: (blocks: Block[], markdown: string) => void;
  onLinksChange?: (links: string[]) => void;
  editable?: boolean;
  projectId?: string;
  documentId?: string;
  onEditorReady?: (
    editor: BlockNoteEditor<
      DefaultBlockSchema,
      DefaultInlineContentSchema,
      DefaultStyleSchema
    >,
  ) => void;
}

/**
 * @function Editor
 * @description The core WYSIWYG editor component.
 *
 * Major Features:
 * - Wiki-links: Supports `[[` trigger to search and link to other documents in the project.
 * - Auto-linking: Automatically extracts mentioned documents and notifies parent via `onLinksChange`.
 * - Persistence: Integrates with Apollo for fetching project documents for link suggestions.
 *
 * @param {EditorProps} props - Editor configuration and content.
 */
const Editor = ({
  initialContent,
  rawContent,
  onChange,
  onLinksChange,
  editable = true,
  projectId,
  documentId,
  onEditorReady,
}: EditorProps) => {
  const { resolvedTheme } = useTheme();
  const { workspaceId } = useWorkspace();

  const { data: projectDocs } = useQuery(GetMyDocumentsDocument, {
    variables: { workspaceId: workspaceId ?? '', projectId: projectId || '' },
    skip: !projectId || !workspaceId,
  });

  const schema = useMemo(() => {
    return BlockNoteSchema.create({
      blockSpecs: {
        ...defaultBlockSpecs,
        codeBlock: createCodeBlockSpec(codeBlockOptions),
        info: InfoBlock(),
      },
      inlineContentSpecs: {
        ...defaultInlineContentSpecs,
        documentMention: DocumentMention,
      },
    });
  }, []);

  const apolloClient = useApolloClient();

  const { blocks: sanitizedInitialContent, fallbackMarkdown } = useMemo(
    () => parseInitialEditorContent(initialContent, rawContent),
    [initialContent, rawContent],
  );
  const hydratedMarkdownRef = useRef<string | null>(null);

  const editor = useCreateBlockNote({
    schema,
    initialContent: sanitizedInitialContent,
    resolveFileUrl: async (url: string) => resolveDesktopAssetUrl(url),
    uploadFile: async (file: File) => {
      const { url } = await uploadFile(
        apolloClient as ApolloClient,
        file,
        UploadContext.EditorInline,
        { projectId, documentId },
      );
      return url;
    },
    editorProps: {
      attributes: {
        'aria-label': 'Document Editor',
        role: 'textbox',
      },
    },
    // Custom paste handler to support Markdown
    onPaste: (event: ClipboardEvent) => {
      const markdown = event.clipboardData?.getData('text/plain');
      if (
        markdown &&
        (markdown.startsWith('#') ||
          markdown.includes('\n#') ||
          markdown.includes('**') ||
          markdown.includes('_') ||
          markdown.includes('```') ||
          markdown.includes('- ') ||
          markdown.includes('1. '))
      ) {
        // If it looks like Markdown, try to parse it
        const parseMarkdown = async () => {
          try {
            const parsedBlocks = await editor.tryParseMarkdownToBlocks(markdown);
            const blocks = sanitizeCodeBlockLanguages(
              parsedBlocks as PartialBlock[],
            );
            if (blocks.length > 0) {
              const currentBlock = editor.getTextCursorPosition().block;
              // If the current block is empty, replace it. Otherwise insert after.
              if (
                currentBlock.type === 'paragraph' &&
                Array.isArray(currentBlock.content) &&
                currentBlock.content.length === 0
              ) {
                editor.replaceBlocks([currentBlock], blocks as typeof parsedBlocks);
              } else {
                editor.insertBlocks(blocks as typeof parsedBlocks, currentBlock, 'after');
              }
            }
          } catch (e) {
            console.error('Failed to parse pasted markdown:', e);
          }
        };

        parseMarkdown();
        return false; // Prevent default paste if we handled it
      }
      return true; // Fallback to default behavior
    },
  });

  useEffect(() => {
    if (!fallbackMarkdown || sanitizedInitialContent) return;
    if (hydratedMarkdownRef.current === fallbackMarkdown) return;
    let cancelled = false;
    let completed = false;
    hydratedMarkdownRef.current = fallbackMarkdown;

    const hydrateMarkdown = async () => {
      try {
        const parsedBlocks =
          await editor.tryParseMarkdownToBlocks(fallbackMarkdown);
        if (cancelled) return;
        const blocks = sanitizeCodeBlockLanguages(
          parsedBlocks as PartialBlock[],
        );
        if (blocks.length > 0) {
          editor.replaceBlocks(editor.document, blocks as typeof parsedBlocks);
        }
        completed = true;
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to hydrate markdown content:', err);
        }
      }
    };

    void hydrateMarkdown();
    return () => {
      cancelled = true;
      if (!completed) {
        hydratedMarkdownRef.current = null;
      }
    };
  }, [editor, fallbackMarkdown, sanitizedInitialContent]);

  useEffect(() => {
    if (!editable) {
      editor.isEditable = false;
    } else {
      editor.isEditable = true;
    }
  }, [editor, editable]);

  useEffect(() => {
    if (editor && onEditorReady) {
      onEditorReady(
        editor as unknown as BlockNoteEditor<
          DefaultBlockSchema,
          DefaultInlineContentSchema,
          DefaultStyleSchema
        >,
      );
    }
  }, [editor, onEditorReady]);

  const blockNoteTheme = useMemo(() => {
    return resolvedTheme === 'dark' ? 'dark' : 'light';
  }, [resolvedTheme]);

  return (
    <BlockNoteView
      editor={editor}
      theme={blockNoteTheme}
      onChange={() => {
        setTimeout(async () => {
          const markdown = await editor.blocksToMarkdownLossy(editor.document);
          onChange?.(editor.document as unknown as Block[], markdown);

          // Extract and notify about links
          const links = extractDocumentLinks(
            editor.document as unknown as Block[],
          );
          onLinksChange?.(links);
        }, 0);
      }}
    >
      <SuggestionMenuController
        triggerCharacter="/"
        getItems={async (query) =>
          getDefaultReactSlashMenuItems(editor).filter((item) =>
            item.title.toLowerCase().includes(query.toLowerCase()),
          )
        }
      />
      <SuggestionMenuController
        triggerCharacter=">[!"
        getItems={async (query) => {
          const types = [
            { type: 'info', title: 'Info', icon: <InfoIcon size={18} /> },
            { type: 'tip', title: 'Tip', icon: <LightbulbIcon size={18} /> },
            {
              type: 'important',
              title: 'Important',
              icon: <StarIcon size={18} />,
            },
            {
              type: 'warning',
              title: 'Warning',
              icon: <AlertTriangleIcon size={18} />,
            },
            {
              type: 'danger',
              title: 'Danger',
              icon: <AlertCircleIcon size={18} />,
            },
          ];

          return types
            .filter((t) => t.type.includes(query.toLowerCase()))
            .map((t) => ({
              title: t.title,
              icon: t.icon,
              onItemClick: () => {
                editor.updateBlock(editor.getTextCursorPosition().block, {
                  type: 'info',
                  props: {
                    type: t.type as
                      | 'info'
                      | 'tip'
                      | 'important'
                      | 'warning'
                      | 'danger',
                  },
                });
              },
            }));
        }}
      />
      <SuggestionMenuController
        triggerCharacter="[["
        getItems={async (query) => {
          if (!projectDocs?.myDocuments) return [];

          return projectDocs.myDocuments
            .filter((doc: GetMyDocumentsQuery['myDocuments'][number]) =>
              doc.name?.toLowerCase().includes(query.toLowerCase()),
            )
            .map((doc: GetMyDocumentsQuery['myDocuments'][number]) => ({
              title: doc.name || 'Untitled',
              onItemClick: () => {
                editor.insertInlineContent([
                  {
                    type: 'documentMention',
                    props: {
                      documentId: doc.id,
                      documentName: doc.name || 'Untitled',
                    },
                  },
                ]);
              },
            }));
        }}
      />
    </BlockNoteView>
  );
};

export default Editor;
