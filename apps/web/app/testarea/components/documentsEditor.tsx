'use client';

/**
 * @file documentsEditor.tsx
 * @description A Notion-style WYSIWYG document editor powered by BlockNote.
 * Supports slash commands, drag-and-drop blocks, and dark/light themes.
 * Integrates with Apollo/GraphQL for document persistence.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { FileText, Plus } from 'lucide-react';
import { Block, PartialBlock } from '@blocknote/core';
import DynamicEditor from './DynamicEditor';
import {
  CreateDocumentDocument,
  UpdateDocumentDocument,
  GetDocumentDocument,
  RenameDocumentDocument,
} from '@/src/gql/graphql';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface Document {
  id: string;
  sid: number;
  name: string | null;
  content: Record<string, unknown> | null;
  rawContent: string | null;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

const AUTOSAVE_DELAY_MS = 1500;

const DocumentsEditor = ({
  projectId,
  folderId,
  documentId,
}: {
  projectId?: string;
  folderId?: string;
  documentId?: string;
}) => {
  const { data: docData } = useQuery(GetDocumentDocument, {
    variables: { id: documentId ?? '' },
    skip: !documentId,
  });

  const [createDocument] = useMutation(CreateDocumentDocument);
  const [updateDocument] = useMutation(UpdateDocumentDocument);
  const [renameDocument] = useMutation(RenameDocumentDocument);

  const [selectedDocument, setSelectedDocument] = useState<Document | null>(
    null,
  );
  const [docName, setDocName] = useState('');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>(
    'saved',
  );
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout>>(null);
  const latestBlocksRef = useRef<Block[]>([]);

  useEffect(() => {
    if (docData?.document) {
      const doc = docData.document;
      setSelectedDocument({
        id: doc.id,
        sid: doc.sid,
        name: doc.name,
        content: doc.content as Record<string, unknown> | null,
        rawContent: doc.rawContent,
        authorId: doc.authorId,
        createdAt: doc.createdAt.toString(),
        updatedAt: doc.updatedAt.toString(),
      });
      setDocName(doc.name || 'Untitled');
    } else if (!documentId) {
      setSelectedDocument(null);
      setDocName('');
    }
  }, [docData, documentId]);

  const handleSave = useCallback(
    async (blocks: Block[], markdown: string) => {
      if (!selectedDocument) return;
      setSaveStatus('saving');
      try {
        await updateDocument({
          variables: {
            updateDocumentInput: {
              id: selectedDocument.id,
              content: blocks,
              rawContent: markdown,
            },
          },
        });
        setSaveStatus('saved');
      } catch (err) {
        console.error('Error saving document:', err);
        setSaveStatus('unsaved');
      }
    },
    [selectedDocument, updateDocument],
  );

  const handleEditorChange = useCallback(
    (blocks: Block[], markdown: string) => {
      latestBlocksRef.current = blocks;
      setSaveStatus('unsaved');
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(
        () => handleSave(blocks, markdown),
        AUTOSAVE_DELAY_MS,
      );
    },
    [handleSave],
  );

  const handleRename = async () => {
    if (!selectedDocument || !docName.trim()) return;
    if (docName === selectedDocument.name) return;
    try {
      await renameDocument({
        variables: {
          renameDocumentInput: {
            id: selectedDocument.id,
            name: docName,
          },
        },
      });
      setSelectedDocument((prev) => (prev ? { ...prev, name: docName } : null));
    } catch (err) {
      console.error('Error renaming document:', err);
    }
  };

  const handleCreateNew = async () => {
    if (!projectId) {
      alert('Please select a project first.');
      return;
    }
    try {
      const result = await createDocument({
        variables: {
          createDocumentInput: {
            name: 'Untitled',
            rawContent: '',
            content: [],
            projectId: projectId,
            folderId: folderId,
          },
        },
      });

      if (result.data?.createDocument) {
        const newDoc = result.data.createDocument;
        setSelectedDocument({
          id: newDoc.id,
          sid: newDoc.sid,
          name: newDoc.name,
          content: newDoc.content,
          rawContent: newDoc.rawContent,
          authorId: newDoc.authorId,
          createdAt: newDoc.createdAt.toString(),
          updatedAt: newDoc.updatedAt.toString(),
        });
        setDocName('Untitled');
      }
    } catch (err) {
      console.error('Error creating document:', err);
    }
  };

  const initialContent = selectedDocument?.content as
    | PartialBlock[]
    | undefined;

  return (
    <div className="flex-1 flex flex-col h-full bg-background text-foreground overflow-hidden">
      {selectedDocument ? (
        <>
          {/* Toolbar */}
          <div className="px-4 py-2 flex items-center justify-between shrink-0 border-b border-border">
            <div className="flex items-center gap-1">
              <span className="text-xs text-muted-foreground font-medium px-2">
                {docName || 'Untitled'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : 'Unsaved changes'}
              </span>
            </div>
          </div>

          {/* Editor Body */}
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-[720px] mx-auto px-16 pb-24 pt-12">
              {/* Title */}
              <Input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                onBlur={handleRename}
                className="w-full bg-transparent border-none block mb-6 text-[2.5rem] font-bold leading-tight tracking-tight text-foreground placeholder:text-muted-foreground/30 focus:outline-none"
                placeholder="Untitled"
              />

              {/* BlockNote Editor */}
              <DynamicEditor
                key={selectedDocument.id}
                initialContent={initialContent}
                onChange={handleEditorChange}
              />
            </div>
          </div>

          {/* Bottom status bar */}
          <div className="shrink-0 px-6 py-2 flex items-center justify-end gap-4 border-t border-border">
            <span className="text-xs text-muted-foreground">
              Last edited{' '}
              {new Date(selectedDocument.updatedAt).toLocaleDateString(
                'en-US',
                { month: 'short', day: 'numeric' },
              )}
            </span>
          </div>
        </>
      ) : (
        /* Empty state */
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-16 h-16 bg-muted rounded-xl flex items-center justify-center mx-auto mb-4">
              <FileText size={28} className="text-muted-foreground" />
            </div>
            <p className="text-muted-foreground text-sm mb-4">
              Select a page or create a new one
            </p>
            <Button
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
              onClick={handleCreateNew}
            >
              <Plus size={16} />
              New page
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentsEditor;
