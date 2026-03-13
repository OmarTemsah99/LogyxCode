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
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  PartialBlock,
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
import { GetMyDocumentsDocument, UploadContext } from '@/src/gql/graphql';
import type { GetMyDocumentsQuery } from '@/src/gql/graphql';
import { uploadFile } from '@/lib/upload';
import { useWorkspace } from '@/components/workspace-context';
import { InfoBlock } from './customBlocks/InfoBlock';

import '@blocknote/shadcn/style.css';

export interface EditorProps {
  initialContent?: PartialBlock[];
  onChange?: (blocks: Block[], markdown: string) => void;
  onLinksChange?: (links: string[]) => void;
  editable?: boolean;
  projectId?: string;
  documentId?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onEditorReady?: (editor: any) => void;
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

  const editor = useCreateBlockNote({
    schema,
    initialContent: initialContent?.length ? initialContent : undefined,
    uploadFile: async (file: File) => {
      const { url } = await uploadFile(
        apolloClient as ApolloClient,
        file,
        UploadContext.EditorInline,
        { projectId, documentId },
      );
      return url;
    },
  });

  useEffect(() => {
    if (!editable) {
      editor.isEditable = false;
    } else {
      editor.isEditable = true;
    }
  }, [editor, editable]);

  useEffect(() => {
    if (editor && onEditorReady) {
      onEditorReady(editor);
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
