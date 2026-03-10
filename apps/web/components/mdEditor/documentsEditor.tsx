'use client';

/**
 * @file documentsEditor.tsx
 * @description A Notion-style WYSIWYG document editor powered by BlockNote.
 * Supports slash commands, drag-and-drop blocks, and dark/light themes.
 * Integrates with Apollo/GraphQL for document persistence.
 */

import { useActiveDocument } from '@/components/active-document-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { extractDocumentLinks } from '@/lib/extract-document-links';
import {
  CreateDocumentDocument,
  GetDocumentDocument,
  RenameDocumentDocument,
  SyncDocumentLinksDocument,
  DocumentUpdatedDocument,
  GetWorkspaceMembersDocument,
  DocumentBacklinksDocument,
  DocumentOutgoingLinksDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery, useSubscription } from '@apollo/client/react';
import { Block, PartialBlock } from '@blocknote/core';
import { FileText, Loader2, Save, Plus, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import DynamicEditor from './DynamicEditor';
import { useSession } from '@/lib/auth-client';
import { useWorkspace } from '@/components/workspace-context';
import { toast } from 'sonner';
import { useSyncEngine } from '@/hooks/useSyncEngine';
import { usePresence } from '@/hooks/usePresence';

/**
 * @interface Document
 * @description Represents a document entity retrieved from the backend.
 */
interface Document {
  id: string;
  sid: number;
  name: string | null;
  content: Record<string, unknown> | null; // BlockNote structured content
  rawContent: string | null; // Markdown fallback
  authorId: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * @component DocumentsEditor
 * @description The main document editing interface. Handles document fetching,
 * auto-saving, renaming, and creation of new documents using BlockNote.
 *
 * @param {string} projectId - Optional ID of the project the document belongs to.
 * @param {string} folderId - Optional ID of the folder the document belongs to.
 * @param {string} documentId - ID of the document to load.
 */
const DocumentsEditor = ({
  projectId,
  folderId,
  documentId,
  isSplitView = false,
  onClose,
}: {
  projectId?: string;
  folderId?: string;
  documentId?: string;
  isSplitView?: boolean;
  onClose?: () => void;
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setActiveDocumentId, setActiveDocumentName } = useActiveDocument();
  const { data: session } = useSession();
  const { workspaceId } = useWorkspace();

  // Fetch document data from GraphQL
  const { data: docData, loading: docLoading } = useQuery(GetDocumentDocument, {
    variables: { id: documentId ?? '' },
    skip: !documentId,
    fetchPolicy: 'cache-and-network',
  });

  // GraphQL Mutations
  const [createDocument] = useMutation(CreateDocumentDocument);
  const [renameDocument] = useMutation(RenameDocumentDocument);
  const [syncDocumentLinks] = useMutation(SyncDocumentLinksDocument, {
    refetchQueries: [DocumentBacklinksDocument, DocumentOutgoingLinksDocument],
  });

  // Workspace Role for RBAC
  const { data: membersData } = useQuery(GetWorkspaceMembersDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
  });

  const currentMember = membersData?.workspaceMembers?.find(
    (m) => m.userId === session?.user?.id,
  );

  // Component State
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(
    null,
  );
  const [docName, setDocName] = useState('');
  const [saveStatus, setSaveStatus] = useState<
    'saved' | 'saving' | 'unsaved' | 'error'
  >('saved');
  const [editorWidth, setEditorWidth] = useState(1450);

  const latestBlocksRef = useRef<Block[]>([]);
  const latestLinksRef = useRef<string[]>([]);

  // Derived RBAC state
  const isReadOnly =
    currentMember?.role === 'member' &&
    selectedDocument &&
    selectedDocument.authorId !== session?.user?.id;

  // Live Collaboration Subscription
  useSubscription(DocumentUpdatedDocument, {
    variables: { documentId: documentId ?? '' },
    skip: !documentId || !session?.user?.id,
    onData: ({ data }) => {
      const event = data.data?.documentUpdated;
      if (event && event.updatedBy !== session?.user?.id) {
        toast.info('Document updated remotely', {
          description: 'A teammate made changes. Click to refresh.',
          action: {
            label: 'Refresh',
            onClick: () => window.location.reload(),
          },
          duration: 10000,
        });
      }
    },
  });

  /**
   * Effect: Load editor width from localStorage on mount.
   */
  useEffect(() => {
    const savedWidth = localStorage.getItem('editor-width');
    if (savedWidth) {
      const parsed = parseInt(savedWidth, 10);
      if (!isNaN(parsed)) setEditorWidth(parsed);
    }
  }, []);

  /**
   * Effect: Persist editor width to localStorage on change.
   */
  useEffect(() => {
    localStorage.setItem('editor-width', editorWidth.toString());
  }, [editorWidth]);

  /**
   * Effect: Synchronize local state with fetched GraphQL data.
   */
  useEffect(() => {
    if (docData?.document) {
      const doc = docData.document;
      const content = doc.content as Block[] | null;

      setSelectedDocument({
        id: doc.id,
        sid: doc.sid,
        name: doc.name,
        content: content as Record<string, unknown> | null,
        rawContent: doc.rawContent,
        authorId: doc.authorId,
        projectId: doc.projectId,
        createdAt: doc.createdAt.toString(),
        updatedAt: doc.updatedAt.toString(),
        // Pass version along to avoid TS errors when casting later
        ...(doc as Record<string, unknown>),
      });
      setDocName(doc.name || 'Untitled');

      // Initialize latestLinksRef from existing content to prevent overwriting with empty list
      if (content) {
        latestLinksRef.current = extractDocumentLinks(content);
      }

      // Also sync globally active document ID and name
      setActiveDocumentId(doc.id);
      setActiveDocumentName(doc.name || 'Untitled');
    } else if (!documentId) {
      setSelectedDocument(null);
      setDocName('');
      setActiveDocumentId(null);
      setActiveDocumentName(null);
    }
  }, [docData, documentId, setActiveDocumentId, setActiveDocumentName]);

  // Real-time Presence / Focus Tracking
  const { lockedBy, lockedByName } = usePresence(selectedDocument?.id ?? '');

  const isLockedByOther = !!lockedBy && lockedBy !== session?.user?.id;
  const isDynamicReadOnly = isReadOnly || isLockedByOther;

  // Sync Engine for Real-Time diffs
  const { syncStatus, handleEditorChangeDebounced, flushSync } = useSyncEngine({
    documentId: selectedDocument?.id ?? '',
    initialVersion:
      ((selectedDocument as Record<string, unknown> | null)
        ?.version as number) ?? 1,
    initialBlocks: (selectedDocument?.content as unknown as Block[]) || [],
    isReadOnly: isDynamicReadOnly as boolean,
    onSave: () => {
      if (latestLinksRef.current.length > 0 && selectedDocument) {
        syncDocumentLinks({
          variables: {
            sourceId: selectedDocument.id,
            projectId: projectId || selectedDocument.projectId,
            newTargetIds: latestLinksRef.current,
          },
        }).catch((err) => console.error(err));
      }
    },
  });

  /**
   * Effect: Sync save status from engine to UI.
   */
  useEffect(() => {
    setSaveStatus(syncStatus);
  }, [syncStatus]);

  /**
   * Effect: Keyboard listener for manual saving (Ctrl+S or Cmd+S)
   */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Ctrl+S or Cmd+S
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); // Prevent browser save dialog
        if (syncStatus === 'unsaved' && !isDynamicReadOnly) {
          flushSync();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [syncStatus, isDynamicReadOnly, flushSync]);

  /**
   * handleEditorChange: Called on every keystroke by BlockNote.
   *
   * FIX: Added an explicit `isDynamicReadOnly` guard here in addition to the
   * guard inside useSyncEngine.  When the user switches the active document
   * in split-view, `isDynamicReadOnly` can briefly flip true→false while
   * BlockNote is re-emitting its current document during the editability
   * transition.  Without this guard those events would race past the sync
   * engine's hash check (because the hash hasn't been initialised yet for the
   * newly-active pane) and queue a phantom save.
   */
  const handleEditorChange = useCallback(
    (blocks: Block[], markdown: string) => {
      // Primary guard — never save when read-only, regardless of what BlockNote
      // fires.  This also catches the editability-toggle window described above.
      if (isDynamicReadOnly) return;

      latestBlocksRef.current = blocks;

      // 1. Pass blocks and markdown to the engine. It will diff the JSON blocks
      //    against baseline and auto-debounce the combined package save.
      //    If JSON block content is identical to the last sync
      //    the engine will cleanly no-op.
      handleEditorChangeDebounced(blocks, markdown);
    },
    [isDynamicReadOnly, handleEditorChangeDebounced],
  );

  /**
   * handleRename: Updates the document name in the database.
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
      setSelectedDocument((prev) => (prev ? { ...prev, name: docName } : null));
      setActiveDocumentName(docName);
    } catch (err) {
      console.error('Error renaming document:', err);
    }
  };

  /**
   * handleCreateNew: Creates a fresh document and selects it.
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
          projectId: newDoc.projectId,
          createdAt: newDoc.createdAt.toString(),
          updatedAt: newDoc.updatedAt.toString(),
        });
        setDocName('Untitled');
        setActiveDocumentId(newDoc.id);
        setActiveDocumentName('Untitled');

        // Update URL to the new document
        const params = new URLSearchParams(searchParams.toString());
        params.set('documentId', newDoc.id);
        router.push(`?${params.toString()}`);
      }
    } catch (err) {
      console.error('Error creating document:', err);
    }
  };

  const initialContent = selectedDocument?.content as
    | PartialBlock[]
    | undefined;

  return (
    <div
      className="flex-1 flex flex-col min-h-0 min-w-0 h-full bg-background text-foreground overflow-hidden"
      onClickCapture={() => {
        if (documentId) {
          setActiveDocumentId(documentId);
          setActiveDocumentName(docName || 'Untitled');
        }
      }}
    >
      {documentId && docLoading ? (
        <div className="flex-1 flex flex-col min-h-0 min-w-0 h-full">
          {/* Toolbar */}
          <div className="px-4 py-2.5 flex items-center justify-between border-b border-border">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-20" />
          </div>

          {/* Editor body */}
          <div className="flex-1 flex min-h-0 min-w-0">
            <div className="flex-1">
              <div className="mx-auto px-16 pb-24 pt-12 max-w-[1450px]">
                {/* Title */}
                <Skeleton className="h-10 w-1/2 mb-6" />

                {/* Fake blocks */}
                <div className="space-y-3 bg-muted/50 p-10 rounded-lg">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-[92%]" />
                  <Skeleton className="h-4 w-[85%]" />
                  <Skeleton className="h-4 w-[96%]" />
                  <Skeleton className="h-4 w-[75%]" />
                  <Skeleton className="h-4 w-[88%]" />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="px-6 py-2 flex justify-between border-t border-border">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      ) : selectedDocument ? (
        <>
          {/* Toolbar */}
          <div className="flex items-center justify-between px-4 py-2.5 shrink-0 border-b border-border">
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted-foreground font-medium py-2 px-2">
                {docName || 'Untitled'}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <span className="text-xs text-muted-foreground ml-2">
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : 'Unsaved changes'}
              </span>

              <Button
                variant={saveStatus === 'unsaved' ? 'solid' : 'secondary'}
                size="sm"
                onClick={flushSync}
                disabled={
                  saveStatus === 'saving' ||
                  isDynamicReadOnly ||
                  saveStatus === 'saved'
                }
                className="flex items-center gap-2 h-8"
              >
                {saveStatus === 'saving' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save
              </Button>

              <div className="flex items-center gap-1">
                {isSplitView && onClose && (
                  <Button
                    onClick={onClose}
                    variant="ghost"
                    size="icon-sm"
                    title="Close Document"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 flex min-h-0 min-w-0">
            <ScrollArea className="flex-1 min-h-0 min-w-0">
              <div
                className={`mx-auto transition-all duration-300 ${
                  isSplitView
                    ? 'w-full px-8 pb-24 pt-12'
                    : 'px-16 pb-24 pt-12 h-full'
                }`}
                style={
                  isSplitView
                    ? { maxWidth: '100%' }
                    : { maxWidth: `${editorWidth}px`, width: '100%' }
                }
              >
                {/* Input fields disabled if readonly */}
                <Input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  onBlur={handleRename}
                  disabled={isDynamicReadOnly as boolean}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  className={`w-full bg-transparent border-none block text-[2.5rem] font-bold leading-tight tracking-tight text-foreground placeholder:text-muted-foreground/30 focus:outline-none ${isDynamicReadOnly ? 'opacity-80' : ''}`}
                  placeholder="Document Title"
                />

                <div
                  className={`flex-1 w-full mx-auto py-8 px-4 h-full relative cursor-text min-w-0 ${isSplitView ? 'overflow-x-hidden' : ''}`}
                >
                  {isLockedByOther ? (
                    <div className="absolute top-0 right-4 p-2 z-10 transition-opacity">
                      <Badge
                        variant="destructive"
                        className="flex flex-row items-center gap-2 px-3 py-1 text-xs"
                      >
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                        </span>
                        Locked by {lockedByName || 'Another User'}
                      </Badge>
                    </div>
                  ) : isReadOnly ? (
                    <div className="absolute top-0 right-4 p-2 bg-muted/50 text-xs text-muted-foreground rounded-md z-10 border">
                      View Only
                    </div>
                  ) : null}
                  <DynamicEditor
                    key={selectedDocument.id}
                    initialContent={initialContent}
                    onChange={handleEditorChange}
                    onLinksChange={(links) => {
                      if (!isDynamicReadOnly) latestLinksRef.current = links;
                    }}
                    editable={!isDynamicReadOnly}
                    projectId={projectId}
                    documentId={selectedDocument.id}
                  />
                </div>
              </div>
            </ScrollArea>
          </div>

          {/* Bottom status bar */}
          <div className="shrink-0 px-6 py-2 flex items-center justify-end gap-6 border-t border-border bg-background">
            {!isSplitView && (
              <div className="flex items-center gap-3 w-48">
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  Width
                </span>
                <Slider
                  value={[editorWidth]}
                  onValueChange={(vals) => setEditorWidth(vals[0] ?? 1450)}
                  min={500}
                  max={2400}
                  step={10}
                  className="cursor-pointer"
                  title="Adjust editor width"
                />
              </div>
            )}
            <span className="text-xs text-muted-foreground">
              Last edited{' '}
              {new Date(selectedDocument.updatedAt).toLocaleDateString(
                'en-US',
                {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                },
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
