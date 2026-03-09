'use client';

/**
 * @file documentsEditor.tsx
 * @description A Notion-style WYSIWYG document editor powered by BlockNote.
 * Supports slash commands, drag-and-drop blocks, and dark/light themes.
 * Integrates with Apollo/GraphQL for document persistence.
 */

import { useActiveDocument } from '@/components/active-document-context';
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
  UpdateDocumentDocument,
  DocumentUpdatedDocument,
  GetWorkspaceMembersDocument,
  DocumentBacklinksDocument,
  DocumentOutgoingLinksDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery, useSubscription } from '@apollo/client/react';
import { Block, PartialBlock } from '@blocknote/core';
import { FileText, Plus, X } from 'lucide-react';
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

const AUTOSAVE_DELAY_MS = 1500;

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
  const [updateDocument] = useMutation(UpdateDocumentDocument);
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editorInstance, setEditorInstance] = useState<any>(null);

  // Refs for tracking latest state without triggering re-renders
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout>>(null);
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
  const { remoteUsers, lockedBy } = usePresence(
    selectedDocument?.id ?? '',
    editorInstance,
  );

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
  });

  /**
   * Effect: Sync save status from engine to UI.
   */
  useEffect(() => {
    setSaveStatus(syncStatus);
  }, [syncStatus]);

  /**
   * handleSave: Used for immediate explicit saves (ctrl+S or link updates).
   */
  const handleSave = useCallback(
    async (blocks?: Block[], markdown?: string) => {
      if (!selectedDocument || isDynamicReadOnly) return;

      // The Sync Engine handles the blocks. We still use updateDocument for rawContent (markdown) and title updates on save if needed.
      if (markdown !== undefined) {
        updateDocument({
          variables: {
            updateDocumentInput: {
              id: selectedDocument.id,
              rawContent: markdown,
            },
          },
        }).catch((err) => console.error(err));
      }

      // Sync links immediately if needed
      if (latestLinksRef.current.length > 0) {
        syncDocumentLinks({
          variables: {
            sourceId: selectedDocument.id,
            projectId: projectId || selectedDocument.projectId,
            newTargetIds: latestLinksRef.current,
          },
        }).catch((err) => console.error(err));
      }

      // Flush any pending json block diffs using the engine
      await flushSync();
    },
    [
      selectedDocument,
      updateDocument,
      syncDocumentLinks,
      projectId,
      isDynamicReadOnly,
      flushSync,
    ],
  );

  /**
   * handleEditorChange: Called on every keystroke by BlockNote.
   */
  const handleEditorChange = useCallback(
    (blocks: Block[], markdown: string) => {
      if (isDynamicReadOnly) return;
      latestBlocksRef.current = blocks;

      // 1. Pass blocks to the engine. It will diff against baseline and auto-debounced save.
      handleEditorChangeDebounced(blocks);

      // 2. We use our old debounce handler exclusively for the markdown save to reduce DB writes for non-critical fallback text
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(
        () => handleSave(undefined, markdown),
        AUTOSAVE_DELAY_MS * 2,
      );
    },
    [handleSave, isDynamicReadOnly, handleEditorChangeDebounced],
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

            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground ml-2">
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : 'Unsaved changes'}
              </span>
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
                    <div className="absolute top-0 right-4 p-2 bg-yellow-500/20 text-yellow-600 text-xs font-medium rounded-md z-10 border border-yellow-500/30 flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-yellow-500"></span>
                      </span>
                      Document locked by another user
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
                    onEditorReady={setEditorInstance}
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

      {/* Dynamic styles to show active cursors / soft locks */}
      {remoteUsers.length > 0 && (
        <style>
          {remoteUsers
            .map(
              (user) => `
            .bn-container [data-id="${user.blockId}"] {
              position: relative;
            }
            .bn-container [data-id="${user.blockId}"]::after {
              content: "${user.name}";
              position: absolute;
              top: -12px;
              right: 0;
              background: ${user.color};
              color: white;
              font-size: 10px;
              padding: 2px 6px;
              border-radius: 4px;
              z-index: 50;
              opacity: 0.8;
              pointer-events: none;
            }
            .bn-container [data-id="${user.blockId}"] > div {
              border-right: 2px solid ${user.color};
            }
          `,
            )
            .join('\n')}
        </style>
      )}
    </div>
  );
};

export default DocumentsEditor;
