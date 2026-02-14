'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  FileText,
  Plus,
  Search,
  MoreVertical,
  Eye,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  CreateDocumentDocument,
  DeleteDocumentDocument,
  GetMyDocumentsDocument,
  UpdateDocumentDocument,
} from '@/src/gql/graphql';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';

interface Document {
  id: string;
  sid: number;
  content: Record<string, unknown> | null;
  rawContent: string | null;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

interface MarkdownBlock {
  type: 'heading' | 'code' | 'paragraph';
  level?: number;
  text?: string;
  language?: string;
  content?: string;
}

interface ParsedContent {
  blocks: MarkdownBlock[];
  raw: string;
  timestamp: string;
}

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

const DocumentsEditor = () => {
  const { data, loading, error } = useQuery(GetMyDocumentsDocument);
  const [createDocument] = useMutation(CreateDocumentDocument, {
    refetchQueries: [{ query: GetMyDocumentsDocument }],
  });
  const [updateDocument] = useMutation(UpdateDocumentDocument, {
    refetchQueries: [{ query: GetMyDocumentsDocument }],
  });
  const [deleteDocument] = useMutation(DeleteDocumentDocument, {
    refetchQueries: [{ query: GetMyDocumentsDocument }],
  });

  const [selectedDocument, setSelectedDocument] = useState<Document | null>(
    null,
  );
  const [editContent, setEditContent] = useState('');
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const documents = data?.myDocuments as Document[] | undefined;

  const filteredDocuments = documents?.filter((doc) => {
    const searchLower = searchQuery.toLowerCase();
    return (
      doc.rawContent?.toLowerCase().includes(searchLower) ||
      doc.id.toLowerCase().includes(searchLower)
    );
  });

  const handleCreateNew = async () => {
    try {
      const result = await createDocument({
        variables: {
          createDocumentInput: {
            rawContent: '# Untitled\n\nStart writing...',
            content: parseMarkdownToJSON('# Untitled\n\nStart writing...'),
          },
        },
      });

      if (result.data?.createDocument) {
        const newDoc = result.data.createDocument;
        setSelectedDocument({
          id: newDoc.id,
          sid: newDoc.sid,
          content: newDoc.content,
          rawContent: newDoc.rawContent,
          authorId: newDoc.authorId,
          createdAt: newDoc.createdAt.toString(),
          updatedAt: newDoc.updatedAt.toString(),
        });
        setEditContent(newDoc.rawContent || '');
        setViewMode('edit');
      }
    } catch (err) {
      console.error('Error creating document:', err);
    }
  };

  const handleSelectDocument = (doc: Document) => {
    setSelectedDocument(doc);
    setEditContent(doc.rawContent || '');
    setViewMode('edit');
  };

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

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!confirm('Are you sure you want to delete this document?')) return;

    try {
      await deleteDocument({ variables: { id } });
      if (selectedDocument?.id === id) {
        setSelectedDocument(null);
        setEditContent('');
      }
    } catch (err) {
      console.error('Error deleting document:', err);
    }
  };

  const getDocumentTitle = (doc: Document) => {
    if (!doc.rawContent) return 'Untitled';
    const firstLine = doc.rawContent.split('\n')[0];
    if (!firstLine) return 'Untitled';
    return firstLine.replace(/^#+\s*/, '').substring(0, 40) || 'Untitled';
  };

  if (loading)
    return (
      <div className="flex items-center justify-center h-screen">
        Loading...
      </div>
    );
  if (error)
    return (
      <div className="flex items-center justify-center h-screen">
        Error: {error.message}
      </div>
    );

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <div
        className={`${
          isSidebarOpen ? 'w-80' : 'w-0'
        } transition-all duration-300 border-r bg-muted/30 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">
              Documents
            </h2>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsSidebarOpen(false)}
              className="h-8 w-8 lg:hidden"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search documents..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9"
            />
          </div>

          <Button
            onClick={handleCreateNew}
            className="w-full gap-2 h-9"
            size="sm"
          >
            <Plus className="h-4 w-4" />
            New Document
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredDocuments?.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              No documents found
            </div>
          ) : (
            <div className="p-2">
              {filteredDocuments?.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => handleSelectDocument(doc)}
                  className={`w-full text-left p-3 rounded-lg mb-1 transition-colors group cursor-pointer ${
                    selectedDocument?.id === doc.id
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-muted'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 flex-1 min-w-0">
                      <FileText className="h-4 w-4 mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">
                          {getDocumentTitle(doc)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {new Date(doc.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        asChild
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <MoreVertical className="h-3 w-3" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(doc.id);
                          }}
                          className="text-destructive"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Editor Area */}
      <div className="flex-1 flex flex-col">
        {selectedDocument ? (
          <>
            {/* Editor Header */}
            <div className="border-b px-6 py-3 flex items-center justify-between bg-background">
              <div className="flex items-center gap-3">
                {!isSidebarOpen && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsSidebarOpen(true)}
                    className="h-8 w-8"
                  >
                    <FileText className="h-4 w-4" />
                  </Button>
                )}
                <h1 className="text-lg font-medium">
                  {getDocumentTitle(selectedDocument)}
                </h1>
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

            {/* Editor Content */}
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
                            <p className="leading-7 not-first:mt-6">
                              {children}
                            </p>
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
                            const match = /language-(\w+)/.exec(
                              className || '',
                            );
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
      </div>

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
