'use client';

/**
 * @file documentsEditor.tsx
 * @description A comprehensive Markdown editor component with sidebar navigation,
 * live preview, and Apollo/GraphQL integration for document persistence.
 */

import { useState, useEffect } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Plus, Eye, Edit3 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  CreateDocumentDocument,
  UpdateDocumentDocument,
  GetDocumentDocument,
  RenameDocumentDocument,
} from '@/src/gql/graphql';

/**
 * Represents a document stored in the database.
 */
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

/**
 * Representation of a single markdown element (heading, code, paragraph).
 */
interface MarkdownBlock {
  type: 'heading' | 'code' | 'paragraph';
  level?: number;
  text?: string;
  language?: string;
  content?: string;
}

/**
 * The structured result of parsing a markdown string.
 */
interface ParsedContent {
  blocks: MarkdownBlock[];
  raw: string;
  timestamp: string;
}

/**
 * Utility to convert raw Markdown text into a structured JSON format (ParsedContent).
 * Handles headings, code blocks with language detection, and paragraphs.
 *
 * @param markdown - The raw markdown string to parse.
 * @returns A ParsedContent object containing structured blocks and metadata.
 */
const parseMarkdownToJSON = (markdown: string): ParsedContent => {
  const lines = markdown.split('\n');
  const blocks: MarkdownBlock[] = [];
  let codeContent = '';
  let inCodeBlock = false;
  let codeLanguage = '';

  for (const line of lines) {
    if (line.startsWith('```')) {
      if (!inCodeBlock) {
        // Start code block
        inCodeBlock = true;
        codeLanguage = line.replace('```', '').trim();
        codeContent = '';
      } else {
        // End code block
        inCodeBlock = false;
        blocks.push({
          type: 'code',
          language: codeLanguage || 'text', // Fallback to 'text'
          content: codeContent.trim(),
        });
        codeContent = '';
        codeLanguage = ''; // Reset language
      }
    } else if (inCodeBlock) {
      codeContent += (codeContent ? '\n' : '') + line; //Proper newline handling
    } else if (line.startsWith('#')) {
      const level = line.match(/^#+/)?.[0].length || 1;
      const text = line.replace(/^#+\s*/, '').trim();
      if (text) {
        // Only push if text exists
        blocks.push({ type: 'heading', level, text });
      }
    } else if (line.trim()) {
      blocks.push({ type: 'paragraph', text: line.trim() });
    }
  }

  return { blocks, raw: markdown, timestamp: new Date().toISOString() };
};

/**
 * Main component for the Documents Editor application.
 * Manages document fetching, creation, editing, and previewing.
 */
const DocumentsEditor = ({
  projectId,
  folderId,
  documentId,
}: {
  projectId?: string;
  folderId?: string;
  documentId?: string;
}) => {
  // --- GraphQL Queries & Mutations ---
  const { data: docData } = useQuery(GetDocumentDocument, {
    variables: { id: documentId ?? '' },
    skip: !documentId,
  });

  const [createDocument] = useMutation(CreateDocumentDocument);
  const [updateDocument] = useMutation(UpdateDocumentDocument);
  const [renameDocument] = useMutation(RenameDocumentDocument);

  // --- Component State ---
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(
    null,
  );

  // Sync selectedDocument when docData changes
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
      setEditContent(doc.rawContent || '');
      setDocName(doc.name || 'New Document');
    } else if (!documentId) {
      setSelectedDocument(null);
      setEditContent('');
      setDocName('');
    }
  }, [docData, documentId]);
  const [editContent, setEditContent] = useState('');
  const [docName, setDocName] = useState('');
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');

  // --- Event Handlers ---

  /**
   * Creates a new document with default content and switches to it.
   */
  const handleCreateNew = async () => {
    if (!projectId) {
      alert('Please select a project first.');
      return;
    }

    try {
      const result = await createDocument({
        variables: {
          createDocumentInput: {
            name: 'New Document',
            rawContent: '# New Document\n\nStart writing...',
            content: parseMarkdownToJSON('# New Document\n\nStart writing...'),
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
        setEditContent(newDoc.rawContent || '');
        setDocName(newDoc.name || 'New Document');
        setViewMode('edit');
      }
    } catch (err) {
      console.error('Error creating document:', err);
    }
  };

  /**
   * Saves the current editor content to the backend.
   * Triggered on blur of the textarea.
   */
  const handleSave = async () => {
    if (!selectedDocument) return;

    try {
      const parsedContent = parseMarkdownToJSON(editContent);
      await updateDocument({
        variables: {
          updateDocumentInput: {
            id: selectedDocument.id,
            rawContent: editContent,
            content: parsedContent,
          },
        },
      });
    } catch (err) {
      console.error('Error saving document:', err);
    }
  };

  /**
   * Specifically handles renaming the document.
   */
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
      // Update local state to reflect the new name in selectedDocument
      setSelectedDocument((prev) => (prev ? { ...prev, name: docName } : null));
    } catch (err) {
      console.error('Error renaming document:', err);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-background overflow-hidden">
      {selectedDocument ? (
        <>
          {/* --- Editor Top Header --- */}
          <div className="border-b px-6 py-3 flex items-center justify-between bg-background">
            <div className="flex items-center gap-3 flex-1 mr-4">
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                onBlur={handleRename}
                className="text-lg font-medium bg-transparent border-none outline-none focus:ring-1 focus:ring-primary/20 rounded px-1 w-full"
                placeholder="Document Title"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-muted rounded-lg p-1">
                <Button
                  variant={viewMode === 'edit' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('edit')}
                  className="gap-2 h-7 px-3"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </Button>
                <Button
                  variant={viewMode === 'preview' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('preview')}
                  className="gap-2 h-7 px-3"
                >
                  <Eye className="h-3 w-3" />
                  Preview
                </Button>
              </div>
            </div>
          </div>

          {/* --- Editor/Preview Body --- */}
          <div className="flex-1 overflow-hidden">
            {viewMode === 'edit' ? (
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                onBlur={handleSave}
                className="w-full h-full resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 font-mono text-sm leading-relaxed p-8 rounded-none"
                placeholder="Start writing..."
              />
            ) : (
              <div className="h-full overflow-y-auto">
                <div className="max-w-4xl mx-auto px-8 py-8">
                  <article className="space-y-4">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({ children }) => (
                          <h1 className="scroll-m-20 text-4xl font-extrabold tracking-tight lg:text-5xl">
                            {children}
                          </h1>
                        ),
                        h2: ({ children }) => (
                          <h2 className="scroll-m-20 border-b pb-2 text-3xl font-semibold tracking-tight first:mt-0">
                            {children}
                          </h2>
                        ),
                        h3: ({ children }) => (
                          <h3 className="scroll-m-20 text-2xl font-semibold tracking-tight">
                            {children}
                          </h3>
                        ),
                        h4: ({ children }) => (
                          <h4 className="scroll-m-20 text-xl font-semibold tracking-tight">
                            {children}
                          </h4>
                        ),
                        p: ({ children }) => (
                          <p className="leading-7 not-first:mt-6">{children}</p>
                        ),
                        blockquote: ({ children }) => (
                          <blockquote className="mt-6 border-l-2 pl-6 italic">
                            {children}
                          </blockquote>
                        ),
                        ul: ({ children }) => (
                          <ul className="my-6 ml-6 list-disc [&>li]:mt-2">
                            {children}
                          </ul>
                        ),
                        ol: ({ children }) => (
                          <ol className="my-6 ml-6 list-decimal [&>li]:mt-2">
                            {children}
                          </ol>
                        ),
                        table: ({ children }) => (
                          <div className="my-6 w-full overflow-y-auto">
                            <table className="w-full">{children}</table>
                          </div>
                        ),
                        tr: ({ children }) => (
                          <tr className="m-0 border-t p-0 even:bg-muted">
                            {children}
                          </tr>
                        ),
                        th: ({ children }) => (
                          <th className="border px-4 py-2 text-left font-bold [[align=center]]:text-center [[align=right]]:text-right">
                            {children}
                          </th>
                        ),
                        td: ({ children }) => (
                          <td className="border px-4 py-2 text-left [[align=center]]:text-center [[align=right]]:text-right">
                            {children}
                          </td>
                        ),
                        code({ className, children }) {
                          const match = /language-(\w+)/.exec(className || '');
                          const customStyleObj: Record<
                            string,
                            number | string
                          > = {
                            borderRadius: '0.5rem',
                            padding: '1rem',
                            fontSize: '0.875rem',
                            lineHeight: '1.7',
                            background: '#1e293b',
                            marginTop: '1.5rem',
                            marginBottom: '1.5rem',
                          };
                          return match ? (
                            <SyntaxHighlighter
                              style={vscDarkPlus}
                              language={match[1]}
                              PreTag="div"
                              customStyle={customStyleObj}
                            >
                              {String(children).replace(/\n$/, '')}
                            </SyntaxHighlighter>
                          ) : (
                            <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold">
                              {children}
                            </code>
                          );
                        },
                      }}
                    >
                      {editContent || '*No content*'}
                    </ReactMarkdown>
                  </article>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center text-muted-foreground">
          <div className="text-center space-y-3">
            <FileText className="h-12 w-12 mx-auto opacity-50" />
            <p className="text-lg">Select a document or create a new one</p>
            <Button onClick={handleCreateNew} className="gap-2">
              <Plus className="h-4 w-4" />
              Create New Document
            </Button>
          </div>
        </div>
      )}

      <style>{`
        /* Override any default markdown styles if needed */
        article a {
          text-decoration: underline;
          text-underline-offset: 4px;
        }
        article a:hover {
          text-decoration: none;
        }
      `}</style>
    </div>
  );
};

export default DocumentsEditor;
