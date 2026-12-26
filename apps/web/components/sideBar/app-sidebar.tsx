'use client';

import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import {
  Bookmark,
  Brain,
  FileDown,
  FilePlus,
  FolderPlus,
  KanbanSquare,
  Network,
  Paperclip,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
} from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Kbd } from '@/components/ui/kbd';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import { useWorkspace } from '@/components/workspace-context';
import { useSession } from '@/lib/auth-client';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { LogyMascot } from '@/components/mascot/LogyMascot';
import { AddWebLinkPopover } from '@/components/AddWebLinkPopover';
import {
  ATTACHMENT_ACCEPT_ATTR,
  SUPPORTED_ATTACHMENTS_SUMMARY,
  createWebLinkFile,
  isSupportedAttachmentFile,
} from '@/lib/attachment-types';
import { uploadFile } from '@/lib/upload';
import {
  CreateDocumentDocument,
  CreateFolderDocument,
  CreateProjectDocument,
  DeleteDocumentDocument,
  DeleteFolderDocument,
  DeleteProjectDocument,
  DeleteUploadDocument,
  GetKanbanColumnsDocument,
  GetKanbanTicketsDocument,
  GetMyDocumentsDocument,
  GetMyFoldersDocument,
  GetMyProjectsDocument,
  MyBookmarksDocument,
  ProjectAttachmentsDocument,
  RenameDocumentDocument,
  RenameFolderDocument,
  RenameProjectDocument,
  RestoreDocumentDocument,
  RestoreFolderDocument,
  RestoreProjectDocument,
  RestoreUploadDocument,
  ToggleBookmarkDocument,
  UpdateUploadDocument,
  UploadContext,
} from '@/src/gql/graphql';
import { useNavigationStore } from '@/store/useNavigationStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useUIStore } from '@/store/useUIStore';
import { BlockNoteEditor } from '@blocknote/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeleteModal } from '../delete-modal';
import { ExportShareDialog } from '../export-share-dialog';
import { getStatusColor } from '../KanbanBoard/TicketDialog/ticket-dialog.types';
import {
  FileSearchDialog,
  recordRecentDocument,
  type PaletteTicketItem,
  type PaletteViewId,
} from '../file-search-dialog';
import { Button } from '../ui/button';
import { ProjectsSection } from './ProjectsSection';
import { FileTree, RenameTargetType, buildFolderTree } from './fileTree';
import { NavUser } from './nav-user';
import { WorkspaceSwitcher } from './workspace-switcher';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EditingState {
  id: string;
  type: RenameTargetType;
}

interface DeleteState {
  isOpen: boolean;
  id: string;
  name: string;
  type: 'project' | 'folder' | 'document' | 'attachment';
}

interface CreatingState {
  type: 'project' | 'folder' | 'document';
  parentId?: string;
  projectId?: string;
}

interface ExportState {
  open: boolean;
  doc: {
    id: string;
    name: string;
    authorId?: string | null;
    rawContent?: string | null;
    isPublic: boolean;
    shareToken?: string | null;
  } | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_DOCUMENT_CONTENT = '';

const DEFAULT_DELETE_STATE: DeleteState = {
  isOpen: false,
  id: '',
  name: '',
  type: 'project',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return (
    target.isContentEditable ||
    target.closest('[contenteditable="true"]') !== null
  );
}

function buildCurrentSearchParams(
  searchParams: ReturnType<typeof useSearchParams>,
) {
  return new URLSearchParams(searchParams.toString());
}

function capitalizeFirst(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function collectSubtreeFolderIds(
  rootFolderId: string,
  folders: ReadonlyArray<{ id: string; parentId?: string | null }>,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const siblings = childrenByParent.get(folder.parentId);
    if (siblings) {
      siblings.push(folder.id);
    } else {
      childrenByParent.set(folder.parentId, [folder.id]);
    }
  }

  const visited = new Set<string>([rootFolderId]);
  const queue: string[] = [rootFolderId];
  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId) continue;
    const children = childrenByParent.get(currentId);
    if (!children) continue;
    for (const childId of children) {
      if (visited.has(childId)) continue;
      visited.add(childId);
      queue.push(childId);
    }
  }
  return visited;
}

function clearDeletedIdsFromParams(
  params: URLSearchParams,
  deletedDocIds: ReadonlySet<string>,
  deletedAttachmentIds: ReadonlySet<string>,
): boolean {
  const docId = params.get('documentId');
  const splitDocId = params.get('splitDocumentId');
  const attId = params.get('attachmentId');
  const splitAttId = params.get('splitAttachmentId');

  const isDocDeleted = docId !== null && deletedDocIds.has(docId);
  const isSplitDocDeleted =
    splitDocId !== null && deletedDocIds.has(splitDocId);
  const isAttDeleted = attId !== null && deletedAttachmentIds.has(attId);
  const isSplitAttDeleted =
    splitAttId !== null && deletedAttachmentIds.has(splitAttId);

  if (
    !isDocDeleted &&
    !isSplitDocDeleted &&
    !isAttDeleted &&
    !isSplitAttDeleted
  ) {
    return false;
  }

  if (isDocDeleted) params.delete('documentId');
  if (isSplitDocDeleted) params.delete('splitDocumentId');
  if (isAttDeleted) params.delete('attachmentId');
  if (isSplitAttDeleted) params.delete('splitAttachmentId');

  const hasPrimary = params.has('documentId') || params.has('attachmentId');
  if (!hasPrimary) {
    const survivingSplitDoc = params.get('splitDocumentId');
    const survivingSplitAtt = params.get('splitAttachmentId');
    if (survivingSplitDoc) {
      params.set('documentId', survivingSplitDoc);
      params.delete('splitDocumentId');
    } else if (survivingSplitAtt) {
      params.set('attachmentId', survivingSplitAtt);
      params.delete('splitAttachmentId');
    }
  }

  return true;
}

// ---------------------------------------------------------------------------
// AppSidebar
// ---------------------------------------------------------------------------

/**
 * AppSidebar is the primary navigation hub of the application.
 * It manages:
 * - Project and workspace selection.
 * - Hierarchical file tree (folders, docs, attachments).
 * - Global search and keyboard shortcuts.
 * - CRUD modals for all file system entities.
 */
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session, isPending: sessionPending } = useSession();
  const {
    workspaceId,
    setWorkspaceId,
    organizations,
    loading: workspaceLoading,
  } = useWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { modKey, altKey } = usePlatformShortcuts();
  const { isCollaborative } = useWorkspaceMode();
  const activeDocumentId = useActiveDocumentStore((s) => s.activeDocumentId);
  const apolloClient = useApolloClient();

  const isSearchOpen = useUIStore((s) => s.isSearchOpen);
  const setIsSearchOpen = useUIStore((s) => s.setIsSearchOpen);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');

  const handleSearchOpenChange = useCallback(
    (nextOpen: boolean) => {
      setIsSearchOpen(nextOpen);
      if (!nextOpen) {
        setSearchInitialQuery('');
      }
    },
    [setIsSearchOpen],
  );

  const currentProjectId = searchParams.get('projectId');
  const currentDocumentId = searchParams.get('documentId');

  const [openFolderIds, setOpenFolderIds] = useState<Set<string>>(() => new Set());
  const prevProjectIdRef = useRef<string | null>(currentProjectId);

  useEffect(() => {
    if (currentProjectId !== prevProjectIdRef.current) {
      prevProjectIdRef.current = currentProjectId;
      setOpenFolderIds(new Set());
    }
  }, [currentProjectId]);

  const handleSetFolderOpen = useCallback((folderId: string, open: boolean) => {
    setOpenFolderIds((prev) => {
      const next = new Set(prev);
      if (open) {
        next.add(folderId);
      } else {
        next.delete(folderId);
      }
      return next;
    });
  }, []);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const user = {
    name: mounted ? (session?.user?.name ?? '') : '',
    email: mounted ? (session?.user?.email ?? '') : '',
    avatar:
      mounted && session?.user
        ? resolveUserAvatar(
            session.user.image,
            session.user.id || session.user.email || session.user.name,
          )
        : '',
  };
  const isUserLoading = !mounted || (sessionPending && !session?.user);

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: projectsData, loading: projectsLoading } = useQuery(
    GetMyProjectsDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId,
    },
  );

  const {
    canViewTrash,
    canManageProjects,
    canEditContent,
    canDeleteItem,
    canShareDocument,
  } = useWorkspacePermissions();

  const { data: foldersData, loading: foldersLoading } = useQuery(
    GetMyFoldersDocument,
    {
      variables: { projectId: currentProjectId ?? '' },
      skip: !currentProjectId,
    },
  );

  const { data: documentsData, loading: documentsLoading } = useQuery(
    GetMyDocumentsDocument,
    {
      variables: {
        workspaceId: workspaceId ?? '',
        projectId: currentProjectId,
      },
      skip: !currentProjectId || !workspaceId,
    },
  );

  const { data: bookmarksData, loading: bookmarksLoading } = useQuery(
    MyBookmarksDocument,
    {
      variables: { projectId: currentProjectId },
      skip: !currentProjectId,
    },
  );

  const { data: attachmentsData, refetch: refetchAttachments } = useQuery(
    ProjectAttachmentsDocument,
    {
      variables: { projectId: currentProjectId ?? '' },
      skip: !currentProjectId,
    },
  );

  const { data: kanbanTicketsData } = useQuery(GetKanbanTicketsDocument, {
    variables: { projectId: currentProjectId ?? '' },
    skip: !isSearchOpen || !currentProjectId,
    fetchPolicy: 'cache-first',
  });

  const { data: kanbanColumnsData } = useQuery(GetKanbanColumnsDocument, {
    variables: { projectId: currentProjectId ?? '' },
    skip: !isSearchOpen || !currentProjectId,
    fetchPolicy: 'cache-first',
  });

  // ── Mutations ─────────────────────────────────────────────────────────────

  const projectRefetch = [
    {
      query: GetMyProjectsDocument,
      variables: { workspaceId: workspaceId ?? '' },
    },
  ];
  const folderRefetch = [
    {
      query: GetMyFoldersDocument,
      variables: { projectId: currentProjectId ?? '' },
    },
  ];
  const documentRefetch = [
    {
      query: GetMyDocumentsDocument,
      variables: {
        workspaceId: workspaceId ?? '',
        projectId: currentProjectId ?? '',
      },
    },
    {
      query: GetMyProjectsDocument,
      variables: {
        workspaceId: workspaceId ?? '',
      },
    },
  ];

  const attachmentRefetch = [
    {
      query: ProjectAttachmentsDocument,
      variables: { projectId: currentProjectId ?? '' },
    },
  ];

  const [createProject] = useMutation(CreateProjectDocument, {
    refetchQueries: projectRefetch,
  });
  const [deleteProject] = useMutation(DeleteProjectDocument, {
    refetchQueries: projectRefetch,
  });
  const [restoreProject] = useMutation(RestoreProjectDocument, {
    refetchQueries: projectRefetch,
  });
  const [renameProject] = useMutation(RenameProjectDocument, {
    refetchQueries: projectRefetch,
  });

  const [createFolder] = useMutation(CreateFolderDocument, {
    refetchQueries: folderRefetch,
  });
  const [deleteFolder] = useMutation(DeleteFolderDocument, {
    refetchQueries: [
      ...folderRefetch,
      ...documentRefetch,
      ...attachmentRefetch,
      ...projectRefetch,
    ],
  });
  const [restoreFolder] = useMutation(RestoreFolderDocument, {
    refetchQueries: [
      ...folderRefetch,
      ...documentRefetch,
      ...attachmentRefetch,
      ...projectRefetch,
    ],
  });
  const [renameFolder] = useMutation(RenameFolderDocument, {
    refetchQueries: folderRefetch,
  });

  const [createDocument] = useMutation(CreateDocumentDocument, {
    refetchQueries: documentRefetch,
  });
  const [deleteDocument] = useMutation(DeleteDocumentDocument, {
    refetchQueries: documentRefetch,
  });
  const [restoreDocument] = useMutation(RestoreDocumentDocument, {
    refetchQueries: documentRefetch,
  });
  const [renameDocument] = useMutation(RenameDocumentDocument, {
    refetchQueries: documentRefetch,
  });

  const [toggleBookmark] = useMutation(ToggleBookmarkDocument, {
    refetchQueries: [
      {
        query: MyBookmarksDocument,
        variables: { projectId: currentProjectId ?? '' },
      },
    ],
    onCompleted: (data) => {
      toast.success(data.toggleBookmark ? 'Bookmarked' : 'Bookmark removed');
    },
  });

  const [deleteAttachment] = useMutation(DeleteUploadDocument, {
    refetchQueries: attachmentRefetch,
  });
  const [restoreUpload] = useMutation(RestoreUploadDocument, {
    refetchQueries: attachmentRefetch,
  });
  const [updateUpload] = useMutation(UpdateUploadDocument, {
    refetchQueries: attachmentRefetch,
  });

  const projectOrder = useSettingsStore((s) => s.settings.projectOrder);
  const updateSetting = useSettingsStore((s) => s.updateSetting);

  const handleReorder = async (projectIds: string[]) => {
    try {
      if (!workspaceId) {
        return;
      }

      // Optimistic update for UI
      apolloClient.writeQuery({
        query: GetMyProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
        data: {
          myProjects: projectIds.map((id, index) => {
            const existing = projects.find((p) => p.id === id)!;
            return {
              ...existing,
              position: index,
              __typename: 'Project' as const,
            };
          }),
        },
      });

      // Update universal settings instead of calling DB mutation
      const currentOrder = projectOrder || {};
      await updateSetting('projectOrder', {
        ...currentOrder,
        [workspaceId]: projectIds,
      });

      toast.success('Projects reordered');
    } catch (err) {
      console.error('Failed to reorder projects:', err);
      toast.error('Failed to reorder projects');
      // Refetch to revert optimistic update
      apolloClient.refetchQueries({ include: [GetMyProjectsDocument] });
    }
  };

  const setActiveWorkspace = useNavigationStore((s) => s.setActiveWorkspace);
  const setActiveProject = useNavigationStore((s) => s.setActiveProject);
  const setProjectContext = useNavigationStore((s) => s.setProjectContext);
  const workspaceContexts = useNavigationStore((s) => s.workspaceContexts);
  const projectContexts = useNavigationStore((s) => s.projectContexts);

  const openCreateModal = useCallback(
    (
      type: 'project' | 'folder' | 'document',
      parentId?: string,
      projectId?: string,
    ) => {
      if (projectId && projectId !== currentProjectId) {
        if (workspaceId) {
          setActiveProject(workspaceId, projectId);
        }
        const params = buildCurrentSearchParams(searchParams);
        params.set('projectId', projectId);
        params.delete('folderId');
        params.delete('documentId');
        params.delete('splitDocumentId');
        params.delete('attachmentId');
        params.delete('splitAttachmentId');
        router.push(`?${params.toString()}`);
      }
      setCreatingState({ type, parentId, projectId });
    },
    [currentProjectId, router, searchParams, setActiveProject, workspaceId],
  );

  // ── State ─────────────────────────────────────────────────────────────────

  const [editingState, setEditingState] = useState<EditingState | null>(null);
  const [deleteState, setDeleteState] =
    useState<DeleteState>(DEFAULT_DELETE_STATE);
  const [creatingState, setCreatingState] = useState<CreatingState | null>(
    null,
  );
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [isModalLoading, setIsModalLoading] = useState(false);
  const [exportState, setExportState] = useState<ExportState>({
    open: false,
    doc: null,
  });

  // ── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => {
    if (projectsData?.myProjects?.length && !currentProjectId) {
      const firstProjectId = projectsData.myProjects[0]?.id;
      if (firstProjectId) {
        const params = buildCurrentSearchParams(searchParams);
        params.set('projectId', firstProjectId);
        router.replace(`?${params.toString()}`);
      }
    }

    // Auto-save the active project into Zustand when currentProjectId changes cleanly
    if (workspaceId && currentProjectId && projectsData) {
      const { setActiveProject } = useNavigationStore.getState();
      setActiveProject(workspaceId, currentProjectId);
    }
  }, [projectsData, currentProjectId, searchParams, router, workspaceId]);

  const importInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const projectCreateInputRef = useRef<HTMLInputElement>(null);
  const projectRenameInputRef = useRef<HTMLInputElement>(null);
  const mountTimeRef = useRef<number>(0);

  useEffect(() => {
    if (creatingState?.type === 'project' && !creatingState.parentId) {
      mountTimeRef.current = Date.now();
      projectCreateInputRef.current?.focus();
    }
  }, [creatingState]);

  useEffect(() => {
    if (editingState?.type === 'project') {
      mountTimeRef.current = Date.now();
      projectRenameInputRef.current?.focus();
      projectRenameInputRef.current?.select();
    }
  }, [editingState]);

  const importTargetRef = useRef<{ parentId?: string; projectId?: string }>({});

  const handleImportMarkdown = (parentId?: string, projectId?: string) => {
    importTargetRef.current = { parentId, projectId };
    importInputRef.current?.click();
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetProjectId = importTargetRef.current.projectId ?? currentProjectId;
    const targetParentId = importTargetRef.current.parentId;
    if (!file || !targetProjectId) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const markdown = event.target?.result as string;
      if (markdown) {
        try {
          const tempEditor = BlockNoteEditor.create();
          const blocks = await tempEditor.tryParseMarkdownToBlocks(markdown);
          const name = file.name.replace(/\.md$/, '');

          await createDocument({
            variables: {
              createDocumentInput: {
                projectId: targetProjectId,
                folderId: targetParentId,
                name,
                rawContent: markdown,
                content: blocks,
              },
            },
            refetchQueries: [
              {
                query: GetMyDocumentsDocument,
                variables: {
                  workspaceId: workspaceId ?? '',
                  projectId: targetProjectId,
                },
              },
              {
                query: GetMyProjectsDocument,
                variables: { workspaceId: workspaceId ?? '' },
              },
            ],
          });
          toast.success(`Imported ${file.name}`);
        } catch (err) {
          console.error('Failed to import markdown:', err);
          toast.error('Failed to import markdown');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const hasMod = e.ctrlKey || e.metaKey;

      // Ctrl/Cmd + P or Ctrl/Cmd + K for Search
      if (hasMod && !e.shiftKey && !e.altKey && (key === 'p' || key === 'k')) {
        e.preventDefault();
        setSearchInitialQuery('');
        setIsSearchOpen(true);
        return;
      }

      // Ctrl/Cmd + Shift + P for Command Palette (commands mode)
      if (hasMod && e.shiftKey && !e.altKey && key === 'p') {
        e.preventDefault();
        setSearchInitialQuery('> ');
        setIsSearchOpen(true);
        return;
      }

      // Ctrl/Cmd + 1..9 for Workspace Switching
      if (hasMod && !e.shiftKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const targetOrg = organizations[Number(e.key) - 1];
        if (!targetOrg) return;
        e.preventDefault();
        if (targetOrg.id === workspaceId) return;

        setWorkspaceId(targetOrg.id);
        setActiveWorkspace(targetOrg.id);

        const targetProjectId = workspaceContexts[targetOrg.id]?.activeProjectId;
        const params = new URLSearchParams();
        if (targetProjectId) {
          params.set('projectId', targetProjectId);
          const projState = projectContexts[targetProjectId];
          if (projState?.activeDocumentId)
            params.set('documentId', projState.activeDocumentId);
          if (projState?.activeAttachmentId)
            params.set('attachmentId', projState.activeAttachmentId);
          if (projState?.splitDocumentId)
            params.set('splitDocumentId', projState.splitDocumentId);
          if (projState?.splitAttachmentId)
            params.set('splitAttachmentId', projState.splitAttachmentId);
        }
        const qs = params.toString();
        router.push(qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
        return;
      }

      // Ctrl/Cmd + / for Shortcuts
      if (hasMod && e.key === '/') {
        e.preventDefault();
        const { setIsShortcutsOpen, isShortcutsOpen } = useUIStore.getState();
        setIsShortcutsOpen(!isShortcutsOpen);
        return;
      }

      // Alt/Option + N for New Document (guarded outside editable targets)
      if (
        canEditContent &&
        e.altKey &&
        !hasMod &&
        (key === 'n' || e.code === 'KeyN')
      ) {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        openCreateModal('document', selectedFolderId ?? undefined);
        return;
      }

      // Ctrl/Cmd + Alt/Option + N for New Folder (guarded outside editable targets)
      if (
        canEditContent &&
        e.altKey &&
        hasMod &&
        (key === 'n' || e.code === 'KeyN')
      ) {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        openCreateModal('folder', selectedFolderId ?? undefined);
        return;
      }

      // Ctrl/Cmd + Shift + G for Backlinks (only allowed when viewing a document in Docs view)
      if (
        hasMod &&
        e.shiftKey &&
        (key === 'g' || e.code === 'KeyG')
      ) {
        const params = buildCurrentSearchParams(searchParams);
        const currentView = params.get('view');
        const hasOpenDoc = Boolean(
          params.get('documentId') ||
            params.get('splitDocumentId') ||
            activeDocumentId ||
            currentDocumentId,
        );
        const isInDocsView = !currentView || currentView === 'backlinks';

        if (!isInDocsView || !hasOpenDoc) {
          return;
        }

        e.preventDefault();
        if (currentView === 'backlinks') {
          params.delete('view');
        } else {
          params.set('view', 'backlinks');
        }

        router.push(`?${params.toString()}`);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    router,
    searchParams,
    setIsSearchOpen,
    openCreateModal,
    selectedFolderId,
    activeDocumentId,
    currentDocumentId,
    canEditContent,
    organizations,
    workspaceId,
    setWorkspaceId,
    setActiveWorkspace,
    workspaceContexts,
    projectContexts,
  ]);

  // ── Derived data ──────────────────────────────────────────────────────────

  const projects = projectsData?.myProjects ?? [];
  const treeData = buildFolderTree(
    foldersData?.myFolders ?? [],
    documentsData?.myDocuments ?? [],
    (attachmentsData?.projectAttachments ?? [])
      .filter(
        (att) =>
          !att.context || att.context === UploadContext.DocumentAttachment,
      )
      .map((att) => ({
        id: att.id,
        filename: att.filename,
        url: att.url,
        mimeType: att.mimeType,
        size: att.size,
        folderId: att.folderId,
      })),
  );

  const handleToggleView = (viewName: string) => {
    const params = buildCurrentSearchParams(searchParams);
    if (searchParams.get('view') === viewName) {
      params.delete('view');
      params.delete('token');
    } else {
      params.set('view', viewName);
    }
    const qs = params.toString();
    router.push(qs ? `?${qs}` : window.location.pathname);
  };

  const handleNavigateView = (viewName: PaletteViewId) => {
    if (viewName === 'trash' && !canViewTrash) return;
    const params = buildCurrentSearchParams(searchParams);
    params.set('view', viewName);
    const qs = params.toString();
    router.push(qs ? `?${qs}` : window.location.pathname);
  };

  const handleSelectTicket = (ticketId: string) => {
    const params = buildCurrentSearchParams(searchParams);
    if (currentProjectId) {
      params.set('projectId', currentProjectId);
    }
    params.set('view', 'kanban');
    params.set('ticketId', ticketId);
    const qs = params.toString();
    router.push(qs ? `?${qs}` : window.location.pathname);
  };

  const paletteTickets = useMemo<PaletteTicketItem[]>(() => {
    const columnsById = new Map<string, { name: string; color?: string | null }>();
    for (const col of kanbanColumnsData?.kanbanColumns ?? []) {
      columnsById.set(col.id, { name: col.name, color: col.color });
    }
    return (kanbanTicketsData?.kanbanTickets ?? []).map((ticket) => {
      const col = columnsById.get(ticket.status);
      return {
        id: ticket.id,
        title: ticket.title,
        status: ticket.status,
        columnName: col?.name,
        color: col?.color || getStatusColor(col?.name ?? ticket.status),
        priority: ticket.priority,
      };
    });
  }, [kanbanTicketsData, kanbanColumnsData]);

  const lastRecordedDocRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentProjectId || !currentDocumentId) return;
    const recordKey = `${currentProjectId}:${currentDocumentId}`;
    if (lastRecordedDocRef.current === recordKey) return;
    const matched = documentsData?.myDocuments?.find(
      (doc) => doc.id === currentDocumentId,
    );
    if (!matched) return;
    lastRecordedDocRef.current = recordKey;
    recordRecentDocument(currentProjectId, {
      id: matched.id,
      name: matched.name || 'Untitled',
    });
  }, [currentProjectId, currentDocumentId, documentsData]);

  const handleSelectProject = (id: string) => {
    // Save current state before switching is now handled instantly on selecting docs

    if (workspaceId) {
      setActiveProject(workspaceId, id);
    }

    const params = buildCurrentSearchParams(searchParams);
    params.set('projectId', id);
    params.delete('folderId');
    params.delete('documentId');
    params.delete('splitDocumentId');
    params.delete('attachmentId');
    params.delete('splitAttachmentId');

    // Restore previous state for the target project from Zustand
    const saved = projectContexts[id];
    if (saved?.activeDocumentId)
      params.set('documentId', saved.activeDocumentId);
    if (saved?.splitDocumentId)
      params.set('splitDocumentId', saved.splitDocumentId);
    if (saved?.activeAttachmentId)
      params.set('attachmentId', saved.activeAttachmentId);
    if (saved?.splitAttachmentId)
      params.set('splitAttachmentId', saved.splitAttachmentId);

    router.push(`?${params.toString()}`);
  };

  const handleSelectDocument = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    params.delete('view');
    const hasSplitDoc = params.has('splitDocumentId');
    const hasSplitAtt = params.has('splitAttachmentId');
    const hasSplit = hasSplitDoc || hasSplitAtt;

    if (hasSplit) {
      const store = useActiveDocumentStore.getState();
      const rightIsActive = store.activeSlot === 'split';

      if (rightIsActive) {
        // Replace right panel with doc
        params.delete('splitAttachmentId');
        params.set('splitDocumentId', id);
      } else {
        // Replace left panel with doc
        params.delete('attachmentId');
        params.set('documentId', id);
      }
    } else {
      // No split: replace whatever is in the left slot
      params.delete('attachmentId');
      params.set('documentId', id);
      params.delete('splitDocumentId');
      params.delete('splitAttachmentId');
    }
    router.push(`?${params.toString()}`);

    // Selection changes: clear selected folder context
    setSelectedFolderId(null);

    if (currentProjectId) {
      const matched = documentsData?.myDocuments?.find((doc) => doc.id === id);
      if (matched) {
        lastRecordedDocRef.current = `${currentProjectId}:${id}`;
        recordRecentDocument(currentProjectId, {
          id: matched.id,
          name: matched.name || 'Untitled',
        });
      }
      setProjectContext(currentProjectId, {
        activeDocumentId: params.get('documentId') || undefined,
        splitDocumentId: params.get('splitDocumentId') || undefined,
        activeAttachmentId: params.get('attachmentId') || undefined,
        splitAttachmentId: params.get('splitAttachmentId') || undefined,
      });
    }
  };

  const handleOpenSplitDocument = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    params.delete('view');
    const hasLeft = params.has('documentId') || params.has('attachmentId');
    if (hasLeft) {
      // Place in right slot, clear opposite type
      params.delete('splitAttachmentId');
      params.set('splitDocumentId', id);
    } else {
      // Nothing in left slot, put it there
      params.set('documentId', id);
    }
    router.push(`?${params.toString()}`);

    if (currentProjectId) {
      setProjectContext(currentProjectId, {
        activeDocumentId: params.get('documentId') || undefined,
        splitDocumentId: params.get('splitDocumentId') || undefined,
        activeAttachmentId: params.get('attachmentId') || undefined,
        splitAttachmentId: params.get('splitAttachmentId') || undefined,
      });
    }

    // Set right slot as active
    useActiveDocumentStore.getState().setActiveSlot('split');
  };

  const handleSelectAttachment = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    params.delete('view');
    const hasSplitDoc = params.has('splitDocumentId');
    const hasSplitAtt = params.has('splitAttachmentId');
    const hasSplit = hasSplitDoc || hasSplitAtt;

    if (hasSplit) {
      const store = useActiveDocumentStore.getState();
      const rightIsActive = store.activeSlot === 'split';

      if (rightIsActive) {
        // Replace right panel with attachment
        params.delete('splitDocumentId');
        params.set('splitAttachmentId', id);
      } else {
        // Replace left panel with attachment
        params.delete('documentId');
        params.set('attachmentId', id);
      }
    } else {
      // No split: replace whatever is in the left slot
      params.delete('documentId');
      params.set('attachmentId', id);
      params.delete('splitDocumentId');
      params.delete('splitAttachmentId');
    }
    router.push(`?${params.toString()}`);

    if (currentProjectId) {
      setProjectContext(currentProjectId, {
        activeDocumentId: params.get('documentId') || undefined,
        splitDocumentId: params.get('splitDocumentId') || undefined,
        activeAttachmentId: params.get('attachmentId') || undefined,
        splitAttachmentId: params.get('splitAttachmentId') || undefined,
      });
    }
  };

  const handleOpenSplitAttachment = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    params.delete('view');
    const hasLeft = params.has('documentId') || params.has('attachmentId');
    if (hasLeft) {
      // Place in right slot, clear opposite type
      params.delete('splitDocumentId');
      params.set('splitAttachmentId', id);
    } else {
      // Nothing in left slot, put it there
      params.set('attachmentId', id);
    }
    router.push(`?${params.toString()}`);

    if (currentProjectId) {
      setProjectContext(currentProjectId, {
        activeDocumentId: params.get('documentId') || undefined,
        splitDocumentId: params.get('splitDocumentId') || undefined,
        activeAttachmentId: params.get('attachmentId') || undefined,
        splitAttachmentId: params.get('splitAttachmentId') || undefined,
      });
    }

    // Set right slot as active
    useActiveDocumentStore.getState().setActiveSlot('split');
  };

  // ── Side Effects ──────────────────────────────────────────────────────────

  const closeModals = () => {
    setEditingState(null);
    setDeleteState((prev: DeleteState) => ({ ...prev, isOpen: false }));
    setCreatingState(null);
    setIsModalLoading(false);
  };

  // ── Mutation handlers ─────────────────────────────────────────────────────

  const handleCreate = async (name: string) => {
    if (!creatingState) return;
    const { type, parentId, projectId } = creatingState;
    const targetProjectId = projectId ?? currentProjectId;
    setIsModalLoading(true);
    try {
      if (type === 'project') {
        const { data } = await createProject({
          variables: {
            createProjectInput: { name, workspaceId: workspaceId ?? '' },
          },
        });
        if (data?.createProject) {
          router.push(`?projectId=${data.createProject.id}`);
        }
      } else if (type === 'folder' && targetProjectId) {
        await createFolder({
          variables: {
            createFolderInput: {
              name,
              projectId: targetProjectId,
              parentId: parentId || null,
            },
          },
          refetchQueries: [
            {
              query: GetMyFoldersDocument,
              variables: { projectId: targetProjectId },
            },
          ],
        });
      } else if (type === 'document' && targetProjectId) {
        const { data } = await createDocument({
          variables: {
            createDocumentInput: {
              projectId: targetProjectId,
              folderId: parentId || null,
              name,
              rawContent: DEFAULT_DOCUMENT_CONTENT,
            },
          },
          refetchQueries: [
            {
              query: GetMyDocumentsDocument,
              variables: {
                workspaceId: workspaceId ?? '',
                projectId: targetProjectId,
              },
            },
            {
              query: GetMyProjectsDocument,
              variables: { workspaceId: workspaceId ?? '' },
            },
          ],
        });
        const newDocId = data?.createDocument?.id;
        if (newDocId) {
          lastRecordedDocRef.current = `${targetProjectId}:${newDocId}`;
          recordRecentDocument(targetProjectId, {
            id: newDocId,
            name: name || 'Untitled',
          });
          const params = new URLSearchParams(window.location.search);
          params.set('projectId', targetProjectId);
          params.delete('view');
          params.delete('token');
          params.delete('attachmentId');
          params.delete('splitDocumentId');
          params.delete('splitAttachmentId');
          params.set('documentId', newDocId);
          router.push(`?${params.toString()}`);
          setProjectContext(targetProjectId, {
            activeDocumentId: newDocId,
            splitDocumentId: undefined,
            activeAttachmentId: undefined,
            splitAttachmentId: undefined,
          });
        }
      }
      toast.success(`${capitalizeFirst(type)} created successfully`);
      closeModals();
    } catch (err) {
      console.error('Error creating item:', err);
      toast.error(`Failed to create ${type}`);
      setIsModalLoading(false);
    }
  };

  const restoreDeletedItem = async (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => {
    try {
      if (type === 'project') {
        await restoreProject({ variables: { id } });
      } else if (type === 'folder') {
        await restoreFolder({ variables: { id } });
      } else if (type === 'document') {
        await restoreDocument({ variables: { id } });
      } else if (type === 'attachment') {
        await restoreUpload({ variables: { id } });
      }
      toast.success(`Restored ${type} "${name}"`);
    } catch (err) {
      console.error('Error restoring item:', err);
      toast.error(
        `Failed to restore ${type}: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    }
  };

  const executeDeleteItem = async (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => {
    try {
      const params = new URLSearchParams(window.location.search);

      if (type === 'project') {
        await deleteProject({ variables: { id } });
        if (params.get('projectId') === id) {
          router.push(window.location.pathname);
        }
      } else if (type === 'folder') {
        const subtreeFolderIds = collectSubtreeFolderIds(
          id,
          foldersData?.myFolders ?? [],
        );
        const deletedDocIds = new Set(
          (documentsData?.myDocuments ?? [])
            .filter((doc) => doc.folderId && subtreeFolderIds.has(doc.folderId))
            .map((doc) => doc.id),
        );
        const deletedAttachmentIds = new Set(
          (attachmentsData?.projectAttachments ?? [])
            .filter((att) => att.folderId && subtreeFolderIds.has(att.folderId))
            .map((att) => att.id),
        );

        await deleteFolder({ variables: { id } });

        if (
          clearDeletedIdsFromParams(params, deletedDocIds, deletedAttachmentIds)
        ) {
          const qs = params.toString();
          router.push(qs ? `?${qs}` : window.location.pathname);
        }
      } else if (type === 'document') {
        await deleteDocument({ variables: { id } });
        if (clearDeletedIdsFromParams(params, new Set([id]), new Set())) {
          const qs = params.toString();
          router.push(qs ? `?${qs}` : window.location.pathname);
        }
      } else if (type === 'attachment') {
        await deleteAttachment({ variables: { id } });
        if (clearDeletedIdsFromParams(params, new Set(), new Set([id]))) {
          const qs = params.toString();
          router.push(qs ? `?${qs}` : window.location.pathname);
        }
      }

      toast.success(`${capitalizeFirst(type)} "${name}" moved to Trash`, {
        description: 'Restorable from Trash within 7 days.',
        duration: 7000,
        action: {
          label: 'Undo',
          onClick: () => {
            void restoreDeletedItem(id, name, type);
          },
        },
      });
    } catch (err) {
      console.error('Error deleting item:', err);
      toast.error(
        `Failed to delete ${type}: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    }
  };

  const handleConfirmDelete = () => {
    const { id, type, name } = deleteState;
    closeModals();
    void executeDeleteItem(id, name, type);
  };

  const handleRename = async (newName: string) => {
    if (!editingState) return;
    const { type, id } = editingState;
    setIsModalLoading(true);
    try {
      if (type === 'project')
        await renameProject({
          variables: { renameProjectInput: { id, name: newName } },
        });
      else if (type === 'folder')
        await renameFolder({
          variables: { renameFolderInput: { id, name: newName } },
        });
      else if (type === 'document')
        await renameDocument({
          variables: { renameDocumentInput: { id, name: newName } },
        });
      else if (type === 'attachment')
        await updateUpload({
          variables: { input: { id, filename: newName } },
        });
      toast.success(`${capitalizeFirst(type)} renamed successfully`);
      closeModals();
    } catch (err) {
      console.error('Error renaming item:', err);
      toast.error(`Failed to rename ${type}`);
      setIsModalLoading(false);
    }
  };

  const openRenameModal = (
    id: string,
    currentName: string,
    type: RenameTargetType,
  ) => {
    setEditingState({ id, type });
  };

  const openDeleteModal = (
    id: string,
    name: string,
    type: 'project' | 'folder' | 'document' | 'attachment',
  ) => {
    setDeleteState({ isOpen: true, id, name, type });
  };

  const openExportDialog = (id: string, name: string) => {
    const found = documentsData?.myDocuments?.find((d) => d.id === id);
    if (!found) return;
    setExportState({
      open: true,
      doc: {
        id: found.id,
        name: found.name ?? name,
        authorId: found.authorId,
        rawContent: undefined, // Needs a full fetch via GetDocument if export is needed, though currently export-share-dialog is what uses it
        isPublic: found.isPublic,
        shareToken: found.shareToken,
      },
    });
  };

  const bookmarkedIds = useMemo(
    () => new Set(bookmarksData?.myBookmarks?.map((b) => b.document.id) ?? []),
    [bookmarksData],
  );

  const handleToggleBookmark = (documentId: string) => {
    toggleBookmark({ variables: { documentId } });
  };

  const handleDropFiles = async (files: File[]) => {
    if (!currentProjectId || files.length === 0) return;

    const validFiles = files.filter(isSupportedAttachmentFile);
    const rejectedCount = files.length - validFiles.length;
    if (validFiles.length === 0) {
      toast.error(
        `Unsupported file type. Supported: ${SUPPORTED_ATTACHMENTS_SUMMARY}.`,
      );
      return;
    }
    if (rejectedCount > 0) {
      toast.error(
        `Skipped ${rejectedCount} unsupported file(s). Supported: ${SUPPORTED_ATTACHMENTS_SUMMARY}.`,
      );
    }

    setIsModalLoading(true);
    const toastId = toast.loading('Uploading files...');

    try {
      await Promise.all(
        validFiles.map((file) =>
          uploadFile(apolloClient, file, UploadContext.DocumentAttachment, {
            projectId: currentProjectId,
            // We ignore parentId because attachments belong to the project, not a specific folder in schema
          }),
        ),
      );
      toast.success('Files uploaded successfully', { id: toastId });
      refetchAttachments();
    } catch (err) {
      console.error('Failed to upload files:', err);
      toast.error(
        err instanceof Error ? err.message : 'Failed to upload files',
        { id: toastId },
      );
    } finally {
      setIsModalLoading(false);
    }
  };

  const handleAttachmentFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;
    void handleDropFiles(fileList);
  };

  const handleAddProjectWebLink = async (url: string, title?: string) => {
    const { file } = createWebLinkFile(url, title);
    await handleDropFiles([file]);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <Sidebar
        className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
        {...props}
      >
        <SidebarHeader>
          <WorkspaceSwitcher />
        </SidebarHeader>
        <SidebarContent className="no-scrollbar">
          <ProjectsSection
            projects={projects}
            currentProjectId={currentProjectId}
            projectsLoading={projectsLoading}
            workspaceLoading={workspaceLoading}
            creatingState={creatingState}
            editingState={editingState}
            mountTime={mountTimeRef.current}
            projectCreateInputRef={projectCreateInputRef}
            projectRenameInputRef={projectRenameInputRef}
            onSelectProject={handleSelectProject}
            onOpenCreateModal={openCreateModal}
            onOpenRenameModal={openRenameModal}
            onOpenDeleteModal={openDeleteModal}
            onRename={handleRename}
            onCreate={handleCreate}
            onCancelEdit={closeModals}
            onImportMarkdown={handleImportMarkdown}
            onReorder={handleReorder}
            SidebarSkeleton={SidebarSkeleton}
            workspaceId={workspaceId ?? null}
            userId={session?.user?.id ?? null}
            canManageProjects={canManageProjects}
            canEditContent={canEditContent}
          />

          <SidebarGroup>
            <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Views
            </SidebarGroupLabel>

            <SidebarGroupContent>
              <SidebarMenu>
                {/* Graph View Toggle */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    data-testid="nav-view-graph"
                    isActive={searchParams.get('view') === 'graph'}
                    className="rounded relative"
                    onClick={() => handleToggleView('graph')}
                  >
                    <Network className="h-4 w-4 text-primary" />
                    <span className="truncate">Knowledge Graph</span>
                    {searchParams.get('view') === 'graph' && (
                      <>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                        <X className="ml-auto h-3.5 w-3.5 text-muted-foreground opacity-70" />
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Thoughts Board Link */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    data-testid="nav-view-thoughts"
                    isActive={searchParams.get('view') === 'thoughts'}
                    className="rounded relative"
                    onClick={() => handleToggleView('thoughts')}
                  >
                    <Brain className="h-4 w-4 text-primary" />
                    <span className="truncate">
                      {isCollaborative ? 'Team Thoughts' : 'Project Thoughts'}
                    </span>
                    {searchParams.get('view') === 'thoughts' && (
                      <>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                        <X className="ml-auto h-3.5 w-3.5 text-muted-foreground opacity-70" />
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Personal Thoughts Board Link */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    data-testid="nav-view-personal-thoughts"
                    isActive={searchParams.get('view') === 'personal-thoughts'}
                    className="rounded relative"
                    onClick={() => handleToggleView('personal-thoughts')}
                  >
                    <Zap className="h-4 w-4 text-primary" />
                    <span className="truncate">Personal Thoughts</span>
                    {searchParams.get('view') === 'personal-thoughts' && (
                      <>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                        <X className="ml-auto h-3.5 w-3.5 text-muted-foreground opacity-70" />
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Kanban Board Link */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    data-testid="nav-view-kanban"
                    isActive={searchParams.get('view') === 'kanban'}
                    className="rounded relative"
                    onClick={() => handleToggleView('kanban')}
                  >
                    <KanbanSquare className="h-4 w-4 text-primary" />
                    <span className="truncate">Kanban Board</span>
                    {searchParams.get('view') === 'kanban' && (
                      <>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                        <X className="ml-auto h-3.5 w-3.5 text-muted-foreground opacity-70" />
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Attachments Gallery Link */}
                {currentProjectId && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      data-testid="nav-view-attachments"
                      isActive={searchParams.get('view') === 'attachments'}
                      className="rounded relative"
                      onClick={() => handleToggleView('attachments')}
                    >
                      <Paperclip className="h-4 w-4 text-primary" />
                      <span className="truncate">Attachments</span>
                      {searchParams.get('view') === 'attachments' && (
                        <>
                          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                          <X className="ml-auto h-3.5 w-3.5 text-muted-foreground opacity-70" />
                        </>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* Trash Link */}
                {canViewTrash && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={searchParams.get('view') === 'trash'}
                      className="rounded relative"
                      onClick={() => handleToggleView('trash')}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                      <span className="truncate">Trash</span>
                      {searchParams.get('view') === 'trash' && (
                        <>
                          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                          <X className="ml-auto h-3.5 w-3.5 text-muted-foreground opacity-70" />
                        </>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {currentProjectId && (
            <SidebarGroup className="p-0">
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="bookmarks" className="border-none">
                  <AccordionTrigger className="px-4 py-2 hover:no-underline hover:bg-muted/50 transition-colors group/trigger">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground group-data-[state=open]/trigger:text-foreground transition-colors">
                      Bookmarks
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-2">
                    {bookmarksLoading ? (
                      <SidebarMenu className="gap-1 px-2">
                        <SidebarSkeleton />
                      </SidebarMenu>
                    ) : bookmarksData?.myBookmarks?.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-6 px-4 text-center space-y-1.5">
                        <LogyMascot size={56} mood="sleeping" />
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-muted-foreground">
                            No bookmarks yet
                          </p>
                          <p className="text-xs text-muted-foreground max-w-40">
                            Pin important documents here for quick access
                          </p>
                        </div>
                      </div>
                    ) : (
                      <SidebarMenu className="gap-1 px-2">
                        {bookmarksData?.myBookmarks?.map((bookmark) => (
                          <SidebarMenuItem key={bookmark.id}>
                            <SidebarMenuButton
                              isActive={
                                activeDocumentId === bookmark.document.id
                              }
                              className="rounded relative"
                              onClick={() =>
                                handleSelectDocument(bookmark.document.id)
                              }
                            >
                              <Bookmark className="h-4 w-4 text-yellow-500" />
                              <span className="truncate flex-1">
                                {bookmark.document.name}
                              </span>
                              {activeDocumentId === bookmark.document.id && (
                                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                              )}
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        ))}
                      </SidebarMenu>
                    )}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </SidebarGroup>
          )}

          {/* Files section — only shown when a project is selected */}
          {currentProjectId && (
            <SidebarGroup className="gap-2">
              <div className="flex items-center justify-between">
                <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Files
                </SidebarGroupLabel>
                {canEditContent && (
                  <div className="flex items-center gap-0.5">
                    <AddWebLinkPopover
                      variant="icon"
                      tooltip="Add Web Link"
                      disabled={isModalLoading}
                      onAddLink={handleAddProjectWebLink}
                      triggerClassName="size-7 rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon-sm"
                          variant="light"
                          aria-label="Upload Attachment"
                          disabled={isModalLoading}
                          className="size-7 p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                          onClick={() => attachmentInputRef.current?.click()}
                        >
                          <Paperclip
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Upload Attachment
                      </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon-sm"
                          variant="light"
                          aria-label="New Folder"
                          className="size-7 p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                          onClick={() => openCreateModal('folder')}
                        >
                          <FolderPlus
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        sideOffset={6}
                        className="flex items-center gap-2"
                      >
                        New Folder
                        <div className="flex items-center gap-1">
                          <Kbd>{modKey}</Kbd>
                          <Kbd>{altKey}</Kbd>
                          <Kbd>N</Kbd>
                        </div>
                      </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon-sm"
                          variant="light"
                          aria-label="Import Markdown"
                          className="size-7 p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                          onClick={() => handleImportMarkdown()}
                        >
                          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Import Markdown
                      </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon-sm"
                          variant="light"
                          aria-label="New Document"
                          className="size-7 p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                          onClick={() => openCreateModal('document')}
                        >
                          <FilePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        sideOffset={6}
                        className="flex items-center gap-2"
                      >
                        New Document
                        <div className="flex items-center gap-1">
                          <Kbd>{altKey}</Kbd>
                          <Kbd>N</Kbd>
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>

              <SidebarGroupContent>
                {(!documentsData && documentsLoading) ||
                (!foldersData && foldersLoading) ||
                (!workspaceId && workspaceLoading) ? (
                  <SidebarSkeleton />
                ) : (
                  <FileTree
                    treeData={treeData}
                    openFolderIds={openFolderIds}
                    onSetFolderOpen={handleSetFolderOpen}
                    currentDocumentId={activeDocumentId || currentDocumentId}
                    editingId={editingState?.id ?? null}
                    creatingType={creatingState?.type ?? null}
                    creatingParentId={creatingState?.parentId}
                    activeAttachmentId={searchParams.get('attachmentId')}
                    splitDocumentId={searchParams.get('splitDocumentId')}
                    splitAttachmentId={searchParams.get('splitAttachmentId')}
                    onSelectDocument={handleSelectDocument}
                    onSelectAttachment={handleSelectAttachment}
                    onSelectFolder={setSelectedFolderId}
                    selectedFolderId={selectedFolderId}
                    onOpenSplitAttachment={handleOpenSplitAttachment}
                    onOpenSplitDocument={handleOpenSplitDocument}
                    onCreateFolder={(parentId) =>
                      openCreateModal('folder', parentId)
                    }
                    onCreateDocument={(folderId) =>
                      openCreateModal('document', folderId)
                    }
                    onDeleteFolder={(id, name) => {
                      handleSetFolderOpen(id, false);
                      openDeleteModal(id, name, 'folder');
                    }}
                    onDeleteDocument={(id, name) =>
                      void executeDeleteItem(id, name, 'document')
                    }
                    onRename={openRenameModal}
                    onConfirmCreate={handleCreate}
                    onConfirmRename={handleRename}
                    onCancelEdit={closeModals}
                    onExportShare={openExportDialog}
                    bookmarkedIds={bookmarkedIds}
                    onToggleBookmark={handleToggleBookmark}
                    onDropFiles={handleDropFiles}
                    onImportMarkdown={handleImportMarkdown}
                    onDeleteAttachment={(id, name) =>
                      openDeleteModal(id, name, 'attachment')
                    }
                    onRenameAttachment={(id, name) =>
                      openRenameModal(id, name, 'attachment')
                    }
                    canEditContent={canEditContent}
                    canDeleteItem={canDeleteItem}
                  />
                )}
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarRail />

        <DeleteModal
          isOpen={deleteState.isOpen}
          itemName={deleteState.name}
          title={`Delete ${capitalizeFirst(deleteState.type)}`}
          description={
            deleteState.type === 'folder'
              ? 'This moves the folder and everything inside it to Trash (restorable within 7 days).'
              : 'This moves the item to Trash (restorable within 7 days).'
          }
          onClose={closeModals}
          onConfirm={handleConfirmDelete}
          isLoading={isModalLoading}
        />

        <SidebarFooter>
          <NavUser user={user} isLoading={isUserLoading} />
        </SidebarFooter>
      </Sidebar>

      <FileSearchDialog
        open={isSearchOpen}
        onOpenChange={handleSearchOpenChange}
        treeData={treeData}
        tickets={paletteTickets}
        initialQuery={searchInitialQuery}
        projectId={currentProjectId}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        onSelectTicket={(ticketId) => {
          handleSelectTicket(ticketId);
          handleSearchOpenChange(false);
        }}
        onSelectProject={(id) => {
          handleSelectProject(id);
          handleSearchOpenChange(false);
        }}
        onNavigateView={(view) => {
          handleNavigateView(view);
          handleSearchOpenChange(false);
        }}
        onCreateDocument={
          canEditContent
            ? () => {
                openCreateModal('document', selectedFolderId ?? undefined);
                handleSearchOpenChange(false);
              }
            : undefined
        }
        onCreateFolder={
          canEditContent
            ? () => {
                openCreateModal('folder', selectedFolderId ?? undefined);
                handleSearchOpenChange(false);
              }
            : undefined
        }
        onOpenSettings={(section) => {
          useUIStore.getState().openSettings(section);
          handleSearchOpenChange(false);
        }}
        onOpenShortcuts={() => {
          useUIStore.getState().setIsShortcutsOpen(true);
          handleSearchOpenChange(false);
        }}
        onSelectDocument={(id) => {
          handleSelectDocument(id);
          handleSearchOpenChange(false);
        }}
        onSelectAttachment={(id) => {
          handleSelectAttachment(id);
          handleSearchOpenChange(false);
        }}
      />

      {exportState.doc && (
        <ExportShareDialog
          open={exportState.open}
          onOpenChange={(open) => setExportState((prev) => ({ ...prev, open }))}
          document={exportState.doc}
          editorElementId="blocknote-editor"
          canManageShare={canShareDocument(exportState.doc.authorId)}
        />
      )}

      <input
        type="file"
        ref={importInputRef}
        style={{ display: 'none' }}
        accept=".md"
        onChange={handleFileImport}
      />
      <input
        type="file"
        ref={attachmentInputRef}
        style={{ display: 'none' }}
        accept={ATTACHMENT_ACCEPT_ATTR}
        multiple
        onChange={handleAttachmentFileSelect}
      />
    </>
  );
}

const skeletonWidths = ['75%', '60%', '85%', '70%', '80%'];

function SidebarSkeleton() {
  return (
    <SidebarMenu className="px-2 py-2">
      {Array.from({ length: 5 }).map((_, index) => (
        <SidebarMenuItem key={index}>
          <SidebarMenuSkeleton
            style={
              {
                '--skeleton-width':
                  skeletonWidths[index % skeletonWidths.length],
              } as React.CSSProperties
            }
          />
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
