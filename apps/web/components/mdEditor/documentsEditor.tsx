'use client';

/**
 * @file documentsEditor.tsx
 * @description A Notion-style WYSIWYG document editor powered by BlockNote.
 * Supports slash commands, drag-and-drop blocks, and dark/light themes.
 * Integrates with Apollo/GraphQL for document persistence.
 */

import {
  useActiveDocumentStore,
  type DocumentHeading,
} from '@/store/useActiveDocumentStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { Slider } from '@/components/ui/slider';
import { extractDocumentLinks } from '@/lib/extract-document-links';
import { useQueryErrorType } from '@/hooks/useQueryErrorType';
import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { DocumentSkeleton } from './DocumentSkeleton';
import {
  CreateDocumentDocument,
  GetDocumentDocument,
  SyncDocumentLinksDocument,
  RenameDocumentDocument,
  GetWorkspaceMembersDocument,
  DocumentBacklinksDocument,
  DocumentOutgoingLinksDocument,
  DocumentGraphDocument,
  GetMyDocumentsDocument,
  GetMyProjectsDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  Block,
  PartialBlock,
  BlockNoteEditor,
  DefaultBlockSchema,
  DefaultInlineContentSchema,
  DefaultStyleSchema,
} from '@blocknote/core';
import {
  AlertCircle,
  Check,
  Database,
  Loader2,
  Network,
  Plus,
  Save,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { LogyMascot } from '@/components/mascot/LogyMascot';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import DynamicEditor from './DynamicEditor';
import { useSession } from '@/lib/auth-client';
import { useWorkspace } from '@/components/workspace-context';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { useSyncEngine } from '@/hooks/useSyncEngine';
import { usePresence } from '@/hooks/usePresence';
import { PluginSlotActions } from '@/components/plugins/PluginSlotActions';
import { Separator } from '@/components/ui/separator';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

interface DocumentStats {
  words: number;
  readingMinutes: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractInlineText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';

  const parts: string[] = [];
  for (const item of content) {
    if (typeof item === 'string') {
      parts.push(item);
      continue;
    }
    if (!isRecord(item)) continue;
    if (item.type === 'text' && typeof item.text === 'string') {
      parts.push(item.text);
    } else if (item.type === 'link' && Array.isArray(item.content)) {
      parts.push(extractInlineText(item.content));
    } else if (
      item.type === 'documentMention' &&
      isRecord(item.props) &&
      typeof item.props.documentName === 'string'
    ) {
      parts.push(item.props.documentName);
    }
  }
  return parts.join('');
}

function collectBlockTexts(blocks: unknown, out: string[]): void {
  if (!Array.isArray(blocks)) return;
  for (const node of blocks) {
    if (!isRecord(node)) continue;
    if (node.content !== undefined) {
      const text = extractInlineText(node.content);
      if (text) out.push(text);
    }
    if (isRecord(node.content) && Array.isArray(node.content.rows)) {
      collectTableRowTexts(node.content.rows, out);
    }
    if (Array.isArray(node.children)) {
      collectBlockTexts(node.children, out);
    }
  }
}

function collectTableRowTexts(rows: unknown[], out: string[]): void {
  for (const row of rows) {
    if (!isRecord(row) || !Array.isArray(row.cells)) continue;
    for (const cell of row.cells) {
      const text = extractInlineText(cell);
      if (text) out.push(text);
    }
  }
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function extractDocumentStats(
  blocks: unknown,
  rawContent?: string | null,
): DocumentStats {
  const textParts: string[] = [];
  collectBlockTexts(blocks, textParts);
  const blockText = textParts.join(' ');
  const words = countWords(blockText) || countWords(rawContent ?? '');
  return {
    words,
    readingMinutes: words === 0 ? 0 : Math.max(1, Math.ceil(words / 200)),
  };
}

function extractDocumentHeadings(blocks: unknown): DocumentHeading[] {
  const headings: DocumentHeading[] = [];

  const visit = (nodes: unknown): void => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (!isRecord(node)) continue;
      if (node.type === 'heading' && isRecord(node.props)) {
        const level = node.props.level;
        const id = typeof node.id === 'string' ? node.id : '';
        const text = extractInlineText(node.content).trim();
        if (id && text && (level === 1 || level === 2 || level === 3)) {
          headings.push({ id, text, level });
        }
      }
      if (Array.isArray(node.children)) {
        visit(node.children);
      }
    }
  };

  visit(blocks);
  return headings;
}

function areHeadingsEqual(
  a: DocumentHeading[],
  b: DocumentHeading[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (item, idx) =>
      item.id === b[idx]?.id &&
      item.text === b[idx]?.text &&
      item.level === b[idx]?.level,
  );
}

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
  slot = 'main',
  onClose,
}: {
  projectId?: string;
  folderId?: string;
  documentId?: string;
  isSplitView?: boolean;
  slot?: 'main' | 'split';
  onClose?: () => void;
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setActiveDocumentId = useActiveDocumentStore(
    (s) => s.setActiveDocumentId,
  );
  const setActiveDocumentName = useActiveDocumentStore(
    (s) => s.setActiveDocumentName,
  );
  const setActiveDocumentProjectId = useActiveDocumentStore(
    (s) => s.setActiveDocumentProjectId,
  );
  const setActiveDocumentHeadings = useActiveDocumentStore(
    (s) => s.setActiveDocumentHeadings,
  );
  const { data: session } = useSession();
  const { workspaceId } = useWorkspace();
  const { modKey, shiftKey, formatShortcut } = usePlatformShortcuts();
  const referencesShortcutLabel = formatShortcut([modKey, shiftKey, 'G']);
  const isBacklinksOpen = searchParams.get('view') === 'backlinks';

  // Fetch document data from GraphQL
  const {
    data: docData,
    loading: docLoading,
    error: docError,
    refetch,
  } = useQuery(GetDocumentDocument, {
    variables: { id: documentId ?? '' },
    skip: !documentId,
    fetchPolicy: 'cache-and-network',
  });

  const errorType = useQueryErrorType(docError);

  // GraphQL Mutations
  const [createDocument, { loading: isCreatingDoc }] = useMutation(
    CreateDocumentDocument,
    {
      refetchQueries: [
      {
        query: GetMyDocumentsDocument,
        variables: {
          workspaceId: workspaceId ?? '',
          projectId: projectId ?? '',
        },
      },
      {
        query: GetMyProjectsDocument,
        variables: {
          workspaceId: workspaceId ?? '',
        },
      },
    ],
  });
  const [renameDocument] = useMutation(RenameDocumentDocument);
  const [syncDocumentLinks] = useMutation(SyncDocumentLinksDocument, {
    refetchQueries: [
      DocumentBacklinksDocument,
      DocumentOutgoingLinksDocument,
      DocumentGraphDocument,
    ],
  });

  // Workspace Role for RBAC
  const { isDesktop, cloudUserId } = useWorkspaceMode();
  const { data: membersData } = useQuery(GetWorkspaceMembersDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
  });

  const sessionUserId = session?.user?.id;
  const effectiveUserId =
    isDesktop && cloudUserId ? cloudUserId : sessionUserId;
  const currentMember = membersData?.workspaceMembers?.find(
    (m) =>
      (effectiveUserId && m.userId === effectiveUserId) ||
      (sessionUserId && m.userId === sessionUserId),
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
  const [docStats, setDocStats] = useState<DocumentStats>({
    words: 0,
    readingMinutes: 0,
  });
  const [isMounted, setIsMounted] = useState(false);

  const isDesktopRuntime = isMounted && isTauriRuntime();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  /**
   * `editorKey` is used as the `key` prop on <DynamicEditor>.
   * Bumping it forces BlockNote to fully re-mount and re-initialize with
   * fresh `initialContent`, which is required when we need to update the
   * editor's internal state after a background refetch from another user's save.
   *
   * Format: "<documentId>-<updatedAt>" — changes only when the server confirms
   * new content AND we have no pending local edits (syncStatus === 'saved').
   */
  const [editorKey, setEditorKey] = useState<string>('');

  /**
   * Tracks the `updatedAt` timestamp of the content that the currently-mounted
   * editor was initialized with.  Used to detect when a background refetch
   * delivers genuinely newer server content.
   */
  const mountedUpdatedAtRef = useRef<string>('');

  const latestBlocksRef = useRef<Block[]>([]);
  const latestLinksRef = useRef<string[]>([]);
  const latestHeadingsRef = useRef<DocumentHeading[]>([]);
  const titleTextareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: backlinksData } = useQuery(DocumentBacklinksDocument, {
    variables: { documentId: selectedDocument?.id ?? '' },
    skip: !selectedDocument?.id,
    fetchPolicy: 'cache-and-network',
  });
  const { data: outgoingLinksData } = useQuery(DocumentOutgoingLinksDocument, {
    variables: { documentId: selectedDocument?.id ?? '' },
    skip: !selectedDocument?.id,
    fetchPolicy: 'cache-and-network',
  });
  const referenceCount =
    (backlinksData?.documentBacklinks?.length ?? 0) +
    (outgoingLinksData?.documentOutgoingLinks?.length ?? 0);

  const syncHeadingsToStore = useCallback(
    (headings: DocumentHeading[], nextProjectId: string | null) => {
      latestHeadingsRef.current = headings;
      const store = useActiveDocumentStore.getState();
      if (!areHeadingsEqual(store.activeDocumentHeadings, headings)) {
        setActiveDocumentHeadings(headings);
      }
      if (store.activeDocumentProjectId !== nextProjectId) {
        setActiveDocumentProjectId(nextProjectId);
      }
    },
    [setActiveDocumentHeadings, setActiveDocumentProjectId],
  );

  const adjustTitleHeight = useCallback(() => {
    const el = titleTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  // Derived RBAC state: only 'viewer' is read-only on workspace documents;
  // 'member', 'admin', and 'owner' can collaboratively edit all workspace documents.
  const isReadOnly = currentMember?.role === 'viewer';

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

  useEffect(() => {
    adjustTitleHeight();
  }, [adjustTitleHeight, docName, selectedDocument?.id, isSplitView, editorWidth]);

  useEffect(() => {
    const el = titleTextareaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(() => {
        rafId = null;
        adjustTitleHeight();
      });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [adjustTitleHeight, selectedDocument?.id]);

  useEffect(() => {
    return () => {
      const store = useActiveDocumentStore.getState();
      if (!documentId || store.activeDocumentId === documentId) {
        store.setActiveDocumentHeadings([]);
      }
    };
  }, [documentId]);

  /**
   * Effect: Synchronize local state with fetched GraphQL data.
   *
   * We distinguish two cases:
   *
   * A) First load / document switch — `mountedUpdatedAtRef` is empty or the
   *    document ID changed.  We unconditionally mount the editor with server
   *    content and record the `updatedAt` timestamp as the "mounted" baseline.
   *
   * B) Background refetch (cache-and-network delivering a newer snapshot while
   *    the editor is already open) — only re-mount the editor if:
   *      1. The server `updatedAt` is newer than what we mounted with, AND
   *      2. The user has no unsaved local edits (saveStatus === 'saved').
   *    Condition 2 prevents clobbering in-progress typing; the stale-content
   *    problem for that case is left to the existing conflict/reload flow.
   */
  useEffect(() => {
    if (docData?.document) {
      const doc = docData.document;
      const content = doc.content as Block[] | null;
      const newUpdatedAt = doc.updatedAt.toString();
      const isFirstLoad =
        !mountedUpdatedAtRef.current ||
        mountedUpdatedAtRef.current === '' ||
        // Different document entirely — always remount.
        (selectedDocument && selectedDocument.id !== doc.id);

      const isBackgroundUpdate =
        !isFirstLoad && mountedUpdatedAtRef.current !== newUpdatedAt;

      setSelectedDocument({
        id: doc.id,
        sid: doc.sid,
        name: doc.name,
        content: content as Record<string, unknown> | null,
        rawContent: doc.rawContent,
        authorId: doc.authorId,
        projectId: doc.projectId,
        createdAt: doc.createdAt.toString(),
        updatedAt: newUpdatedAt,
        ...(doc as Record<string, unknown>),
      });
      setDocName(doc.name || 'Untitled');

      if (content) {
        latestLinksRef.current = extractDocumentLinks(content);
      } else {
        latestLinksRef.current = [];
      }

      const initialStats = extractDocumentStats(content, doc.rawContent);
      setDocStats(initialStats);
      const initialHeadings = extractDocumentHeadings(content);
      syncHeadingsToStore(initialHeadings, projectId ?? doc.projectId ?? null);

      setActiveDocumentId(doc.id);
      setActiveDocumentName(doc.name || 'Untitled');

      if (isFirstLoad) {
        // Seed the editor key so DynamicEditor mounts with server content.
        mountedUpdatedAtRef.current = newUpdatedAt;
        setEditorKey(`${doc.id}-${newUpdatedAt}`);
      } else if (isBackgroundUpdate && syncStatusRef.current === 'saved') {
        // Another user saved while we have no local changes: safely refresh
        // the editor to show their content and reset the sync baseline.
        mountedUpdatedAtRef.current = newUpdatedAt;
        setEditorKey(`${doc.id}-${newUpdatedAt}`);
        // resetBaseline is called below (after useSyncEngine is declared).
        // We signal this via a ref so the effect below can act on it.
        pendingBaselineResetRef.current = true;
      }
    } else if (!documentId) {
      setSelectedDocument(null);
      setDocName('');
      setDocStats({ words: 0, readingMinutes: 0 });
      latestHeadingsRef.current = [];
      setActiveDocumentId(null);
      setActiveDocumentName(null);
      setActiveDocumentProjectId(null);
      setActiveDocumentHeadings([]);
      mountedUpdatedAtRef.current = '';
      setEditorKey('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    docData,
    documentId,
    projectId,
    setActiveDocumentId,
    setActiveDocumentName,
    setActiveDocumentProjectId,
    setActiveDocumentHeadings,
    syncHeadingsToStore,
  ]);
  // NOTE: `saveStatus` and `selectedDocument` are intentionally omitted from
  // the dep array to avoid re-running on every keystroke.  We read saveStatus
  // via a ref (syncStatusRef) in the background-update branch below.

  // Real-time Presence / Focus Tracking
  const { lockedBy, lockedByName } = usePresence(selectedDocument?.id ?? '');

  const isLockedByOther = !!lockedBy && lockedBy !== session?.user?.id;
  const isDynamicReadOnly = isReadOnly || isLockedByOther;

  /**
   * Carries the blocks that should become the new baseline after a background
   * refetch triggers an editor re-mount.  Consumed once by the effect below.
   */
  const pendingBaselineResetRef = useRef(false);

  /**
   * Mirror of `syncStatus` kept in a ref so the docData effect closure can
   * read the current value without becoming stale (effects capture the value
   * at the time they were created, but we want the *current* status).
   */
  const syncStatusRef = useRef(saveStatus);
  useEffect(() => {
    syncStatusRef.current = saveStatus;
  }, [saveStatus]);

  // Sync Engine for Real-Time diffs
  const {
    syncStatus,
    handleEditorChangeDebounced,
    flushSync,
    resetBaseline,
    seedBaseline,
  } = useSyncEngine({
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
    onSaveSuccess: (newUpdatedAt) => {
      mountedUpdatedAtRef.current = newUpdatedAt;
    },
  });

  /**
   * Effect: Apply a pending baseline reset after a background refetch caused
   * the editor to re-mount.  We do this in a separate effect (not inline in
   * the docData effect) because `resetBaseline` isn't available until after
   * `useSyncEngine` is called.
   */
  useEffect(() => {
    if (pendingBaselineResetRef.current === true) {
      resetBaseline();
      pendingBaselineResetRef.current = false;
    }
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
   * handleEditorReady: Called by BlockNote once the editor instance is created
   * and its blocks have been normalized from initialContent.
   *
   * This is the correct moment to seed the sync baseline because:
   *  - The editor has parsed and normalized the server blocks (added default
   *    props, generated stable IDs, etc.)
   *  - No user interaction has occurred yet
   *
   * Seeding here means undo-to-clean works even on the very first session
   * before any save, and after a page refresh.
   */
  const handleEditorReady = useCallback(
    (
      editor: BlockNoteEditor<
        DefaultBlockSchema,
        DefaultInlineContentSchema,
        DefaultStyleSchema
      >,
    ) => {
      const normalizedBlocks = editor.document as Block[];
      latestBlocksRef.current = normalizedBlocks;
      setDocStats(
        extractDocumentStats(normalizedBlocks, selectedDocument?.rawContent),
      );
      const headings = extractDocumentHeadings(normalizedBlocks);
      latestHeadingsRef.current = headings;
      const store = useActiveDocumentStore.getState();
      if (!isSplitView || store.activeDocumentId === selectedDocument?.id) {
        syncHeadingsToStore(
          headings,
          projectId ?? selectedDocument?.projectId ?? null,
        );
      }
      if (!isDynamicReadOnly) {
        seedBaseline(normalizedBlocks);
      }
    },
    [
      isDynamicReadOnly,
      isSplitView,
      projectId,
      seedBaseline,
      selectedDocument?.id,
      selectedDocument?.projectId,
      selectedDocument?.rawContent,
      syncHeadingsToStore,
    ],
  );

  /**
   * handleEditorChange: Called on every keystroke by BlockNote.
   *
   * @guard isDynamicReadOnly - Prevents any sync attempts if the document is
   * locked by another user or if the user has read-only permissions for this workspace.
   *
   * @logic - It passes blocks to the sync engine which handles the diffing,
   * versioning, and debounced saving to the GraphQL backend.
   */
  const handleEditorChange = useCallback(
    (blocks: Block[], markdown: string) => {
      // Primary guard — never save when read-only, regardless of what BlockNote
      // fires.  This also catches the editability-toggle window described above.
      if (isDynamicReadOnly) return;

      latestBlocksRef.current = blocks;
      setDocStats(extractDocumentStats(blocks, markdown));
      syncHeadingsToStore(
        extractDocumentHeadings(blocks),
        projectId ?? selectedDocument?.projectId ?? null,
      );

      // 1. Pass blocks and markdown to the engine. It will diff the JSON blocks
      //    against baseline and auto-debounce the combined package save.
      handleEditorChangeDebounced(blocks, markdown);
    },
    [
      isDynamicReadOnly,
      handleEditorChangeDebounced,
      projectId,
      selectedDocument?.projectId,
      syncHeadingsToStore,
    ],
  );

  const handleToggleReferences = useCallback(() => {
    if (selectedDocument) {
      const store = useActiveDocumentStore.getState();
      store.setActiveDocument(selectedDocument.id, docName || 'Untitled', slot);
      syncHeadingsToStore(
        latestHeadingsRef.current,
        projectId ?? selectedDocument.projectId ?? null,
      );
    }
    const params = new URLSearchParams(searchParams.toString());
    if (params.get('view') === 'backlinks') {
      params.delete('view');
    } else {
      params.set('view', 'backlinks');
    }
    router.push(`?${params.toString()}`);
  }, [
    docName,
    projectId,
    router,
    searchParams,
    selectedDocument,
    slot,
    syncHeadingsToStore,
  ]);

  /**
   * handleRename: Updates the document name in the database.
   */
  const handleRename = useCallback(async () => {
    const trimmed = docName.trim();
    if (!selectedDocument) return;
    if (!trimmed) {
      setDocName(selectedDocument.name || 'Untitled');
      return;
    }
    if (trimmed === selectedDocument.name) return;
    try {
      await renameDocument({
        variables: {
          renameDocumentInput: {
            id: selectedDocument.id,
            name: trimmed,
          },
        },
      });
      setDocName(trimmed);
      setSelectedDocument((prev) => (prev ? { ...prev, name: trimmed } : null));
      setActiveDocumentName(trimmed);
    } catch (err) {
      console.error('Error renaming document:', err);
      toast.error('Failed to rename document');
    }
  }, [selectedDocument, docName, renameDocument, setActiveDocumentName]);

  /**
   * handleCreateNew: Creates a fresh document and selects it.
   */
  const handleCreateNew = async () => {
    if (!projectId) {
      toast.error('Please select a project first.');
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
        setDocStats({ words: 0, readingMinutes: 0 });
        latestHeadingsRef.current = [];
        setActiveDocumentId(newDoc.id);
        setActiveDocumentName('Untitled');
        setActiveDocumentProjectId(newDoc.projectId);
        setActiveDocumentHeadings([]);

        // Update URL to the new document
        const params = new URLSearchParams(searchParams.toString());
        params.set('documentId', newDoc.id);
        router.push(`?${params.toString()}`);
      }
    } catch (err) {
      console.error('Error creating document:', err);
      toast.error('Failed to create document');
    }
  };

  const initialContent = selectedDocument?.content as
    | PartialBlock[]
    | undefined;

  // Memoize the editor section to prevent re-renders from presence heartbeats
  const memoizedEditor = useMemo(() => {
    if (!selectedDocument) return null;

    return (
      <div
        className={`mx-auto ${
          isSplitView
            ? 'w-full px-4 sm:px-8 pb-24 pt-12 min-h-full'
            : 'px-4 sm:px-8 lg:px-16 pb-24 pt-12 h-full'
        }`}
        style={
          isSplitView
            ? { maxWidth: '100%' }
            : { maxWidth: `${editorWidth}px`, width: '100%' }
        }
      >
        <textarea
          ref={titleTextareaRef}
          rows={1}
          value={docName}
          aria-label="Document title"
          onChange={(e) => setDocName(e.target.value.replace(/\r?\n/g, ' '))}
          onBlur={handleRename}
          disabled={isDynamicReadOnly as boolean}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className="w-full resize-none overflow-hidden bg-transparent border-0 p-0 block text-3xl sm:text-[2.5rem] font-bold leading-tight tracking-tight text-foreground placeholder:text-muted-foreground/40 focus-visible:outline-none focus-visible:ring-0 disabled:opacity-80 disabled:cursor-default"
          placeholder="Document Title"
        />

        <div
          className={`flex-1 w-full mx-auto py-4 h-full relative cursor-text min-w-0 ${isSplitView ? 'overflow-x-hidden' : ''}`}
          style={{ minHeight: '700px' }}
        >
          <DynamicEditor
            key={editorKey || selectedDocument.id}
            initialContent={initialContent}
            rawContent={selectedDocument.rawContent}
            onChange={handleEditorChange}
            onEditorReady={handleEditorReady}
            onLinksChange={(links) => {
              if (!isDynamicReadOnly) latestLinksRef.current = links;
            }}
            editable={!isDynamicReadOnly}
            projectId={projectId}
            documentId={selectedDocument.id}
          />
        </div>
      </div>
    );
  }, [
    isSplitView,
    editorWidth,
    editorKey,
    docName,
    isDynamicReadOnly,
    initialContent,
    handleEditorChange,
    handleEditorReady,
    projectId,
    handleRename,
    selectedDocument,
  ]);

  if (documentId && docLoading) return <DocumentSkeleton />;
  if (errorType === 'unauthorized') return <AccessDenied section="Documents" />;
  if (errorType)
    return (
      <ErrorFallback
        section="Documents"
        errorType={errorType}
        onRetry={refetch}
      />
    );

  return (
    <div
      className="flex-1 flex flex-col min-h-0 min-w-0 h-full bg-background text-foreground overflow-hidden"
      onClickCapture={() => {
        if (documentId) {
          const store = useActiveDocumentStore.getState();
          store.setActiveDocument(documentId, docName || 'Untitled', slot);
          syncHeadingsToStore(
            latestHeadingsRef.current,
            projectId ?? selectedDocument?.projectId ?? null,
          );
        }
      }}
    >
      {selectedDocument ? (
        <>
          {/* Toolbar */}
          <div
            role="toolbar"
            aria-label="Document toolbar"
            className="flex items-center justify-between gap-3 px-4 py-2.5 shrink-0 border-b border-border"
          >
            <div
              role="group"
              aria-label="Document status"
              className="flex items-center gap-3 min-w-0"
            >
              <Button
                variant={
                  saveStatus === 'error'
                    ? 'destructive'
                    : saveStatus === 'unsaved'
                      ? 'solid'
                      : saveStatus === 'saving'
                        ? 'secondary'
                        : 'ghost'
                }
                size="sm"
                onClick={flushSync}
                disabled={
                  saveStatus === 'saving' ||
                  isDynamicReadOnly ||
                  saveStatus === 'saved'
                }
                className={`min-w-[124px] justify-center h-8 shrink-0 ${
                  saveStatus === 'saved'
                    ? 'text-muted-foreground disabled:opacity-100'
                    : ''
                }`}
              >
                {saveStatus === 'saving' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : saveStatus === 'saved' ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : saveStatus === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : saveStatus === 'error'
                      ? 'Retry save'
                      : 'Save changes'}
              </Button>

              {isLockedByOther ? (
                <Badge
                  variant="destructive"
                  className="flex flex-row items-center gap-2 px-2.5 py-0.5 text-xs min-w-0 max-w-xs"
                >
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive-foreground opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-destructive-foreground"></span>
                  </span>
                  <span className="truncate">
                    Locked by {lockedByName || 'Another User'}
                  </span>
                </Badge>
              ) : isReadOnly ? (
                <Badge
                  variant="outline"
                  className="text-xs text-muted-foreground shrink-0"
                >
                  Viewer (Read-Only)
                </Badge>
              ) : null}
            </div>

            <div
              role="group"
              aria-label="Document actions"
              className="flex items-center gap-1 shrink-0"
            >
              <PluginSlotActions
                slot="document-toolbar"
                projectId={projectId ?? selectedDocument.projectId}
                documentId={selectedDocument.id}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={isBacklinksOpen ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={handleToggleReferences}
                    aria-pressed={isBacklinksOpen}
                    aria-label={
                      referenceCount > 0
                        ? `Toggle references panel (${referenceCount})`
                        : 'Toggle references panel'
                    }
                    className="h-8 gap-1.5 px-2.5 text-xs font-medium shrink-0"
                  >
                    <Network className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>References</span>
                    {referenceCount > 0 && (
                      <Badge
                        variant={isBacklinksOpen ? 'outline' : 'secondary'}
                        className="h-4 min-w-4 px-1 text-[10px] font-mono tabular-nums leading-none"
                      >
                        {referenceCount}
                      </Badge>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  <span>References ({referencesShortcutLabel})</span>
                </TooltipContent>
              </Tooltip>
              {isSplitView && onClose && (
                <>
                  <Separator
                    orientation="vertical"
                    decorative={false}
                    className="mx-1 h-4"
                  />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        onClick={onClose}
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Close Document"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      <p>Close Document</p>
                    </TooltipContent>
                  </Tooltip>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 flex min-h-0 min-w-0">
            <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden bn-editor-scroll">
              {memoizedEditor}
            </div>
          </div>

          {/* Bottom status bar */}
          <div className="shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border bg-background">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                {docStats.words === 0
                  ? '0 words'
                  : `${docStats.words.toLocaleString()} ${docStats.words === 1 ? 'word' : 'words'} · ${docStats.readingMinutes} min read`}
              </span>
              {isDesktopRuntime && (
                <Badge
                  variant="outline"
                  className="gap-1 px-2 py-0 text-[10px] font-medium text-muted-foreground shrink-0"
                >
                  <Database className="h-3 w-3" aria-hidden="true" />
                  <span>Local SQLite</span>
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2">
              {!isSplitView && (
                <div className="flex items-center gap-2.5 w-60">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    Width
                  </span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Slider
                        value={[editorWidth]}
                        onValueChange={(vals) => setEditorWidth(vals[0] ?? 1450)}
                        min={500}
                        max={2400}
                        step={10}
                        aria-label="Adjust editor width"
                        className="cursor-pointer flex-1"
                      />
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6}>
                      <span className="tabular-nums">
                        Editor width: {editorWidth}px
                      </span>
                    </TooltipContent>
                  </Tooltip>
                  <span className="text-xs text-muted-foreground tabular-nums w-12 text-right shrink-0">
                    {editorWidth}px
                  </span>
                </div>
              )}
              <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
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
          </div>
        </>
      ) : (
        /* Empty state */
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center flex flex-col items-center">
            <div className="mb-3">
              <LogyMascot
                size={92}
                mood={isCreatingDoc ? 'thinking' : 'idle'}
                enableIdleSleep={!isCreatingDoc}
              />
            </div>
            <p className="text-muted-foreground text-sm mb-4">
              {isCreatingDoc
                ? 'Creating your new page...'
                : isReadOnly
                  ? 'Select a document from the sidebar to view (Viewer Read-Only)'
                  : 'Select a page or create a new one'}
            </p>
            {!isReadOnly && (
              <Button
                disabled={isCreatingDoc}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
                onClick={handleCreateNew}
              >
                {isCreatingDoc ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Plus size={16} />
                )}
                {isCreatingDoc ? 'Creating...' : 'New page'}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentsEditor;
