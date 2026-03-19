'use client';

import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import {
  Bookmark,
  Brain,
  File,
  LayoutGrid,
  MoreVertical,
  Network,
  Pencil,
  Trash2,
  Zap,
  Grid2X2Plus,
  FilePlus,
  FolderPlus,
  FileDown,
} from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarHeader,
  SidebarMenuSkeleton,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
} from '@/components/ui/sidebar';
import { useSession } from '@/lib/auth-client';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  CreateDocumentDocument,
  CreateFolderDocument,
  CreateProjectDocument,
  DeleteDocumentDocument,
  DeleteFolderDocument,
  DeleteProjectDocument,
  MyBookmarksDocument,
  GetMyDocumentsDocument,
  GetMyFoldersDocument,
  GetMyProjectsDocument,
  RenameDocumentDocument,
  RenameFolderDocument,
  RenameProjectDocument,
  ToggleBookmarkDocument,
  ProjectAttachmentsDocument,
  UploadContext,
  DeleteUploadDocument,
  UpdateUploadDocument,
} from '@/src/gql/graphql';
import { BlockNoteEditor } from '@blocknote/core';
import { uploadFile } from '@/lib/upload';
import { DeleteModal } from '../delete-modal';
import { Input } from '../ui/input';
import { ExportShareDialog } from '../export-share-dialog';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { buildFolderTree, FileTree, RenameTargetType } from './fileTree';
import { NavUser } from './nav-user';
import { WorkspaceSwitcher } from './workspace-switcher';
import { FileSearchDialog } from '../file-search-dialog';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useWorkspace } from '@/components/workspace-context';
import { useNavigationStore } from '@/store/useNavigationStore';
import { useUIStore } from '@/store/useUIStore';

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
}

interface ExportState {
  open: boolean;
  doc: {
    id: string;
    name: string;
    rawContent?: string | null;
    isPublic: boolean;
    shareToken?: string | null;
  } | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_DOCUMENT_CONTENT = '# New Document';

const DEFAULT_DELETE_STATE: DeleteState = {
  isOpen: false,
  id: '',
  name: '',
  type: 'project',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildCurrentSearchParams(
  searchParams: ReturnType<typeof useSearchParams>,
) {
  return new URLSearchParams(searchParams.toString());
}

function capitalizeFirst(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1);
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
  const { data: session } = useSession();
  const { workspaceId, loading: workspaceLoading } = useWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const activeDocumentId = useActiveDocumentStore((s) => s.activeDocumentId);
  const apolloClient = useApolloClient();

  const isSearchOpen = useUIStore((s) => s.isSearchOpen);
  const setIsSearchOpen = useUIStore((s) => s.setIsSearchOpen);

  const currentProjectId = searchParams.get('projectId');
  const currentDocumentId = searchParams.get('documentId');

  const user = {
    name: session?.user?.name ?? 'John Doe',
    email: session?.user?.email ?? 'john.doe@example.com',
    avatar: session?.user?.image ?? 'https://github.com/shadcn.png',
  };

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: projectsData, loading: projectsLoading } = useQuery(
    GetMyProjectsDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId,
    },
  );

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
  ];

  const [createProject] = useMutation(CreateProjectDocument, {
    refetchQueries: projectRefetch,
  });
  const [deleteProject] = useMutation(DeleteProjectDocument, {
    refetchQueries: projectRefetch,
  });
  const [renameProject] = useMutation(RenameProjectDocument, {
    refetchQueries: projectRefetch,
  });

  const [createFolder] = useMutation(CreateFolderDocument, {
    refetchQueries: folderRefetch,
  });
  const [deleteFolder] = useMutation(DeleteFolderDocument, {
    refetchQueries: folderRefetch,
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

  const attachmentRefetch = [
    {
      query: ProjectAttachmentsDocument,
      variables: { projectId: currentProjectId ?? '' },
    },
  ];
  const [deleteAttachment] = useMutation(DeleteUploadDocument, {
    refetchQueries: attachmentRefetch,
  });
  const [updateUpload] = useMutation(UpdateUploadDocument, {
    refetchQueries: attachmentRefetch,
  });

  const openCreateModal = useCallback(
    (type: 'project' | 'folder' | 'document', parentId?: string) => {
      setCreatingState({ type, parentId });
    },
    [],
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

  const [importParentId, setImportParentId] = useState<string | undefined>(
    undefined,
  );

  const handleImportMarkdown = (parentId?: string) => {
    setImportParentId(parentId);
    importInputRef.current?.click();
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentProjectId) return;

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
                projectId: currentProjectId,
                folderId: importParentId,
                name,
                rawContent: markdown,
                content: blocks,
              },
            },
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
      // Ctrl + P for Search
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        setIsSearchOpen(true);
      }

      // Alt + N for New Document
      if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openCreateModal('document', selectedFolderId ?? undefined);
      }

      // Ctrl + Alt + N for New Folder
      if (e.altKey && e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openCreateModal('folder', selectedFolderId ?? undefined);
      }

      // Ctrl + Shift + G for Backlinks (Graph view references)
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'g'
      ) {
        e.preventDefault();
        const params = buildCurrentSearchParams(searchParams);
        const currentView = params.get('view');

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
  }, [router, searchParams, setIsSearchOpen, openCreateModal, selectedFolderId]);

  // ── Derived data ──────────────────────────────────────────────────────────

  const projects = projectsData?.myProjects ?? [];
  const treeData = buildFolderTree(
    foldersData?.myFolders ?? [],
    documentsData?.myDocuments ?? [],
    (attachmentsData?.projectAttachments ?? []).map((att) => ({
      id: att.id,
      filename: att.filename,
      url: att.url,
      mimeType: att.mimeType,
      size: att.size,
      folderId: att.folderId,
    })),
  );

  const { setActiveProject, setProjectContext, projectContexts } =
    useNavigationStore();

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
    const { type, parentId } = creatingState;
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
      } else if (type === 'folder' && currentProjectId) {
        await createFolder({
          variables: {
            createFolderInput: {
              name,
              projectId: currentProjectId,
              parentId: parentId || null,
            },
          },
        });
      } else if (type === 'document' && currentProjectId) {
        await createDocument({
          variables: {
            createDocumentInput: {
              projectId: currentProjectId,
              folderId: parentId || null,
              name,
              rawContent: DEFAULT_DOCUMENT_CONTENT,
              content: { rawContent: DEFAULT_DOCUMENT_CONTENT },
            },
          },
        });
      }
      toast.success(`${capitalizeFirst(type)} created successfully`);
      closeModals();
    } catch (err) {
      console.error('Error creating item:', err);
      toast.error(`Failed to create ${type}`);
      setIsModalLoading(false);
    }
  };

  const handleConfirmDelete = () => {
    const { id, type, name } = deleteState;
    closeModals();

    let isCancelled = false;

    const toastId = toast.warning(`Deleting ${type} "${name}"...`, {
      description: 'You have 5 seconds to undo this action.',
      duration: 5000,
      action: {
        label: 'Undo',
        onClick: () => {
          isCancelled = true;
          toast.dismiss(toastId);
          toast.success(`Restored ${type} "${name}"`);
        },
      },
      onAutoClose: async () => {
        if (isCancelled) return;

        try {
          if (type === 'project') {
            await deleteProject({ variables: { id } });
            if (currentProjectId === id) router.push(window.location.pathname);
          } else if (type === 'folder') {
            await deleteFolder({ variables: { id } });
          } else if (type === 'document') {
            await deleteDocument({ variables: { id } });

            // Handle routing if the deleted document was open
            const params = buildCurrentSearchParams(searchParams);
            const docId = params.get('documentId');
            const splitId = params.get('splitDocumentId');

            let updated = false;
            if (id === docId) {
              if (splitId) {
                // Shift split document to main view
                params.set('documentId', splitId);
                params.delete('splitDocumentId');
              } else {
                params.delete('documentId');
              }
              updated = true;
            } else if (id === splitId) {
              params.delete('splitDocumentId');
              updated = true;
            }

            if (updated) {
              router.push(`?${params.toString()}`);
            }
          } else if (type === 'attachment') {
            await deleteAttachment({ variables: { id } });

            // Handle routing if the deleted attachment was being previewed
            const params = buildCurrentSearchParams(searchParams);
            const currentAttId = params.get('attachmentId');
            const splitAttId = params.get('splitAttachmentId');
            let attUpdated = false;

            if (id === currentAttId) {
              if (splitAttId) {
                params.set('attachmentId', splitAttId);
                params.delete('splitAttachmentId');
              } else {
                params.delete('attachmentId');
              }
              attUpdated = true;
            } else if (id === splitAttId) {
              params.delete('splitAttachmentId');
              attUpdated = true;
            }

            if (attUpdated) {
              router.push(`?${params.toString()}`);
            }
          }
          toast.success(`${capitalizeFirst(type)} deleted successfully`);
        } catch (err) {
          console.error('Error deleting item:', err);
          toast.error(
            `Failed to delete ${type}: ${err instanceof Error ? err.message : 'Unknown error'}`,
          );
        }
      },
    });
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
        rawContent: found.rawContent,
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
    if (!currentProjectId) return;

    setIsModalLoading(true);
    const toastId = toast.loading('Uploading files...');

    try {
      await Promise.all(
        files.map((file) =>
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
      toast.error('Failed to upload files', { id: toastId });
    } finally {
      setIsModalLoading(false);
    }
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
          {/* Projects section */}
          <SidebarGroup className="gap-2">
            <div className="flex items-center justify-between">
              <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Projects
              </SidebarGroupLabel>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="light"
                    className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCreateModal('project');
                    }}
                  >
                    <Grid2X2Plus className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>New Project</TooltipContent>
              </Tooltip>
            </div>

            <SidebarGroupContent>
              <SidebarMenu className="gap-2">
                {creatingState?.type === 'project' &&
                  !creatingState.parentId && (
                    <SidebarMenuItem>
                      <div className="flex items-center gap-2 px-2 py-1.5">
                        <LayoutGrid className="h-4 w-4 text-muted-foreground" />
                        <Input
                          ref={projectCreateInputRef}
                          placeholder="Project name..."
                          className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter')
                              handleCreate(e.currentTarget.value);
                            if (e.key === 'Escape') setCreatingState(null);
                          }}
                          onBlur={(e) => {
                            const isPremature =
                              Date.now() - mountTimeRef.current < 500;
                            if (e.target.value.trim()) {
                              handleCreate(e.target.value);
                            } else if (!isPremature) {
                              setTimeout(() => {
                                if (document.activeElement !== e.target) {
                                  setCreatingState(null);
                                }
                              }, 100);
                            }
                          }}
                        />
                      </div>
                    </SidebarMenuItem>
                  )}
                {projectsLoading || workspaceLoading ? (
                  <SidebarSkeleton />
                ) : (
                  projects.map((project) => (
                    <SidebarMenuItem key={project.id}>
                      <div className="flex items-center group/item w-full gap-2">
                        {editingState?.id === project.id ? (
                          <div className="flex items-center flex-1 gap-2 px-2 py-1.5">
                            <LayoutGrid className="h-4 w-4 text-primary" />
                            <Input
                              ref={projectRenameInputRef}
                              defaultValue={project.name}
                              className="h-7 text-sm py-0 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-primary px-1"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter')
                                  handleRename(e.currentTarget.value);
                                if (e.key === 'Escape') setEditingState(null);
                              }}
                              onBlur={(e) => {
                                const isPremature =
                                  Date.now() - mountTimeRef.current < 500;
                                if (
                                  e.target.value.trim() &&
                                  e.target.value !== project.name
                                ) {
                                  handleRename(e.target.value);
                                } else if (!isPremature) {
                                  setTimeout(() => {
                                    if (document.activeElement !== e.target) {
                                      setEditingState(null);
                                    }
                                  }, 100);
                                }
                              }}
                            />
                          </div>
                        ) : (
                          <SidebarMenuButton
                            isActive={currentProjectId === project.id}
                            className="flex-1 rounded relative group/btn"
                            onClick={() => handleSelectProject(project.id)}
                          >
                            <LayoutGrid className="h-4 w-4" />
                            <span className="truncate flex-1">
                              {project.name}
                            </span>
                            {project.documentCount > 0 && (
                              <Badge
                                variant="secondary"
                                className="h-5 px-1.5 text-[10px] font-bold bg-muted/60 text-muted-foreground group-hover/btn:bg-primary group-hover/btn:text-primary-foreground transition-colors"
                              >
                                {project.documentCount}
                              </Badge>
                            )}
                            {currentProjectId === project.id && (
                              <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                            )}
                          </SidebarMenuButton>
                        )}

                        {!editingState || editingState.id !== project.id ? (
                          <DropdownMenu>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    className="opacity-0 group-hover/item:opacity-100 rounded"
                                  >
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                              </TooltipTrigger>
                              <TooltipContent>Actions</TooltipContent>
                            </Tooltip>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() =>
                                  openRenameModal(
                                    project.id,
                                    project.name,
                                    'project',
                                  )
                                }
                              >
                                <Pencil className="h-4 w-4 mr-2" />
                                Rename
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openCreateModal('document')}
                              >
                                <FilePlus className="h-4 w-4 mr-2" />
                                Add New Doc
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openCreateModal('folder')}
                              >
                                <FolderPlus className="h-4 w-4 mr-2" />
                                Add New Folder
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleImportMarkdown()}
                              >
                                <FileDown className="h-4 w-4 mr-2" />
                                Import Markdown
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() =>
                                  openDeleteModal(
                                    project.id,
                                    project.name,
                                    'project',
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>
                    </SidebarMenuItem>
                  ))
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Views
            </SidebarGroupLabel>

            <SidebarGroupContent>
              <SidebarMenu>
                {/* Graph View Toggle */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={searchParams.get('view') === 'graph'}
                    className="rounded relative"
                    onClick={() => {
                      const params = buildCurrentSearchParams(searchParams);
                      params.set('view', 'graph');
                      router.push(`?${params.toString()}`);
                    }}
                  >
                    <Network className="h-4 w-4 text-primary" />
                    <span className="truncate">Knowledge Graph</span>
                    {searchParams.get('view') === 'graph' && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Thoughts Board Link */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={searchParams.get('view') === 'thoughts'}
                    className="rounded relative"
                    onClick={() => {
                      const params = buildCurrentSearchParams(searchParams);
                      params.set('view', 'thoughts');
                      router.push(`?${params.toString()}`);
                    }}
                  >
                    <Brain className="h-4 w-4 text-[#6155f5]" />
                    <span className="truncate">Team Thoughts</span>
                    {searchParams.get('view') === 'thoughts' && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Personal Thoughts Board Link */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={searchParams.get('view') === 'personal-thoughts'}
                    className="rounded relative"
                    onClick={() => {
                      const params = buildCurrentSearchParams(searchParams);
                      params.set('view', 'personal-thoughts');
                      router.push(`?${params.toString()}`);
                    }}
                  >
                    <Zap className="h-4 w-4 text-[#6155f5]" />
                    <span className="truncate">Personal Thoughts</span>
                    {searchParams.get('view') === 'personal-thoughts' && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* Trash Link */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname === '/admin/trash'}
                    className="rounded relative"
                    onClick={() => router.push('/admin/trash')}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                    <span className="truncate">Trash</span>
                    {pathname === '/admin/trash' && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-primary rounded-r-full" />
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {currentProjectId && (
            <SidebarGroup className="p-0">
              <Accordion
                type="single"
                collapsible
                defaultValue="bookmarks"
                className="w-full"
              >
                <AccordionItem value="bookmarks" className="border-none">
                  <AccordionTrigger className="px-4 py-2 hover:no-underline hover:bg-muted/50 transition-colors group/trigger">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground group-data-[state=open]/trigger:text-foreground transition-colors">
                      Bookmarks
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-2">
                    <SidebarMenu className="gap-1 px-2">
                      {bookmarksLoading ? (
                        <SidebarSkeleton />
                      ) : bookmarksData?.myBookmarks?.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-8 px-4 text-center space-y-2">
                          <div className="p-3 bg-muted/30 rounded-full">
                            <Bookmark className="h-6 w-6 text-muted-foreground/40" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-muted-foreground">
                              No bookmarks yet
                            </p>
                            <p className="text-xs text-muted-foreground/60 max-w-[160px]">
                              Pin important documents here for quick access
                            </p>
                          </div>
                        </div>
                      ) : (
                        bookmarksData?.myBookmarks?.map((bookmark) => (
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
                        ))
                      )}
                    </SidebarMenu>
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
                <div className="flex gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon-sm"
                        variant="light"
                        title="New Folder"
                        className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                        onClick={() => openCreateModal('folder')}
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>New Folder</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon-sm"
                        variant="light"
                        title="Import Markdown"
                        className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                        onClick={() => handleImportMarkdown()}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Import Markdown</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon-sm"
                        variant="light"
                        title="New Document"
                        className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                        onClick={() => openCreateModal('document')}
                      >
                        <FilePlus className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>New Document</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              <SidebarGroupContent>
                {documentsLoading || foldersLoading || workspaceLoading ? (
                  <SidebarSkeleton />
                ) : (
                  <FileTree
                    treeData={treeData}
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
                    onDeleteFolder={(id, name) =>
                      openDeleteModal(id, name, 'folder')
                    }
                    onDeleteDocument={(id, name) =>
                      openDeleteModal(id, name, 'document')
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
          onClose={closeModals}
          onConfirm={handleConfirmDelete}
          isLoading={isModalLoading}
        />

        <SidebarFooter>
          <NavUser user={user} />
        </SidebarFooter>
      </Sidebar>

      <FileSearchDialog
        open={isSearchOpen}
        onOpenChange={setIsSearchOpen}
        treeData={treeData}
        onSelectDocument={(id) => {
          handleSelectDocument(id);
          setIsSearchOpen(false);
        }}
        onSelectAttachment={(id) => {
          handleSelectAttachment(id);
          setIsSearchOpen(false);
        }}
      />

      {exportState.doc && (
        <ExportShareDialog
          open={exportState.open}
          onOpenChange={(open) => setExportState((prev) => ({ ...prev, open }))}
          document={exportState.doc}
          editorElementId="blocknote-editor"
        />
      )}

      <input
        type="file"
        ref={importInputRef}
        style={{ display: 'none' }}
        accept=".md"
        onChange={handleFileImport}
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
