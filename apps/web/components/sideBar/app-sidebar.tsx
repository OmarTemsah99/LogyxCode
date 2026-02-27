'use client';

import { useMutation, useQuery } from '@apollo/client/react';
import {
  FolderIcon,
  LayoutGrid,
  MoreVertical,
  Network,
  Plus,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';
import { useSession } from '@/lib/auth-client';
import {
  CreateDocumentDocument,
  CreateFolderDocument,
  CreateProjectDocument,
  DeleteDocumentDocument,
  DeleteFolderDocument,
  DeleteProjectDocument,
  GetMyDocumentsDocument,
  GetMyFoldersDocument,
  GetMyProjectsDocument,
  RenameDocumentDocument,
  RenameFolderDocument,
  RenameProjectDocument,
} from '@/src/gql/graphql';
import { RenameModal } from '../rename-modal';
import { Button } from '../ui/button';
import { buildFolderTree, FileTree, RenameTargetType } from './fileTree';
import { NavUser } from './nav-user';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RenameState {
  isOpen: boolean;
  id: string;
  currentName: string;
  type: RenameTargetType;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_DOCUMENT_NAME = 'New Document';
const DEFAULT_DOCUMENT_CONTENT = '# New Document';

const DEFAULT_RENAME_STATE: RenameState = {
  isOpen: false,
  id: '',
  currentName: '',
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

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentProjectId = searchParams.get('projectId');
  const currentDocumentId = searchParams.get('documentId');

  const user = {
    name: session?.user?.name ?? 'John Doe',
    email: session?.user?.email ?? 'john.doe@example.com',
    avatar: session?.user?.image ?? 'https://github.com/shadcn.png',
  };

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: projectsData } = useQuery(GetMyProjectsDocument);

  const { data: foldersData } = useQuery(GetMyFoldersDocument, {
    variables: { projectId: currentProjectId ?? '' },
    skip: !currentProjectId,
  });

  const { data: documentsData } = useQuery(GetMyDocumentsDocument, {
    variables: { projectId: currentProjectId },
    skip: !currentProjectId,
  });

  // ── Mutations ─────────────────────────────────────────────────────────────

  const projectRefetch = [{ query: GetMyProjectsDocument }];
  const folderRefetch = [
    {
      query: GetMyFoldersDocument,
      variables: { projectId: currentProjectId ?? '' },
    },
  ];
  const documentRefetch = [
    {
      query: GetMyDocumentsDocument,
      variables: { projectId: currentProjectId ?? '' },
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

  // ── State ─────────────────────────────────────────────────────────────────

  const [renameState, setRenameState] =
    React.useState<RenameState>(DEFAULT_RENAME_STATE);

  // ── Effects ───────────────────────────────────────────────────────────────

  React.useEffect(() => {
    if (projectsData?.myProjects?.length && !currentProjectId) {
      const firstProjectId = projectsData.myProjects[0]?.id;
      if (firstProjectId) {
        const params = buildCurrentSearchParams(searchParams);
        params.set('projectId', firstProjectId);
        router.replace(`?${params.toString()}`);
      }
    }
  }, [projectsData, currentProjectId, searchParams, router]);

  // ── Derived data ──────────────────────────────────────────────────────────

  const projects = projectsData?.myProjects ?? [];
  const treeData = buildFolderTree(
    foldersData?.myFolders ?? [],
    documentsData?.myDocuments ?? [],
  );

  // ── Navigation handlers ───────────────────────────────────────────────────

  const handleSelectProject = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    params.set('projectId', id);
    params.delete('folderId');
    params.delete('documentId');
    router.push(`?${params.toString()}`);
  };

  const handleSelectDocument = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    params.set('documentId', id);
    params.delete('splitDocumentId');
    router.push(`?${params.toString()}`);
  };

  const handleOpenSplitDocument = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    const existingDocumentId = params.get('documentId');
    if (existingDocumentId && existingDocumentId !== id) {
      params.set('splitDocumentId', id);
    } else {
      params.set('documentId', id);
    }
    router.push(`?${params.toString()}`);
  };

  // ── Mutation handlers ─────────────────────────────────────────────────────

  const handleCreateProject = async () => {
    const name = window.prompt('Project name:');
    if (name)
      await createProject({ variables: { createProjectInput: { name } } });
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (!window.confirm(`Delete project "${name}" and all its contents?`))
      return;
    await deleteProject({ variables: { id } });
    if (currentProjectId === id) router.push(window.location.pathname);
  };

  const handleCreateFolder = async (parentId?: string) => {
    const name = window.prompt('Folder name:');
    if (name && currentProjectId) {
      await createFolder({
        variables: {
          createFolderInput: { name, projectId: currentProjectId, parentId },
        },
      });
    }
  };

  const handleCreateDocument = async (folderId?: string) => {
    if (!currentProjectId) return;
    await createDocument({
      variables: {
        createDocumentInput: {
          projectId: currentProjectId,
          folderId,
          name: DEFAULT_DOCUMENT_NAME,
          rawContent: DEFAULT_DOCUMENT_CONTENT,
          content: { rawContent: DEFAULT_DOCUMENT_CONTENT },
        },
      },
    });
  };

  const handleRename = async (newName: string) => {
    const { type, id } = renameState;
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
    } catch (err) {
      console.error('Error renaming item:', err);
    }
  };

  const openRenameModal = (
    id: string,
    currentName: string,
    type: RenameTargetType,
  ) => {
    setRenameState({ isOpen: true, id, currentName, type });
  };

  const closeRenameModal = () => {
    setRenameState((prev) => ({ ...prev, isOpen: false }));
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <Sidebar
        className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
        {...props}
      >
        <SidebarContent>
          {/* Projects section */}
          <SidebarGroup className="gap-2">
            <div className="flex items-center justify-between">
              <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Projects
              </SidebarGroupLabel>
              <Button
                size="icon-sm"
                variant="light"
                title="New Project"
                className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCreateProject();
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>

            <SidebarGroupContent>
              <SidebarMenu className="gap-2">
                {projects.map((project) => (
                  <SidebarMenuItem key={project.id}>
                    <div className="flex items-center group/item w-full gap-2">
                      <SidebarMenuButton
                        isActive={currentProjectId === project.id}
                        className="flex-1 rounded"
                        onClick={() => handleSelectProject(project.id)}
                      >
                        <LayoutGrid className="h-4 w-4" />
                        <span className="truncate">{project.name}</span>
                      </SidebarMenuButton>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="opacity-0 group-hover/item:opacity-100 rounded"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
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
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleCreateDocument()}
                          >
                            Add New Doc
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleCreateFolder()}
                          >
                            Add New Folder
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() =>
                              handleDeleteProject(project.id, project.name)
                            }
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </SidebarMenuItem>
                ))}

                {/* Graph View Toggle */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={searchParams.get('view') === 'graph'}
                    className="rounded"
                    onClick={() => {
                      const params = buildCurrentSearchParams(searchParams);
                      params.set('view', 'graph');
                      router.push(`?${params.toString()}`);
                    }}
                  >
                    <Network className="h-4 w-4 text-primary" />
                    <span className="truncate">Knowledge Graph</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* Files section — only shown when a project is selected */}
          {currentProjectId && (
            <SidebarGroup className="gap-2">
              <div className="flex items-center justify-between">
                <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Files
                </SidebarGroupLabel>
                <div className="flex gap-1">
                  <Button
                    size="icon-sm"
                    variant="light"
                    title="New Folder"
                    className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                    onClick={() => handleCreateFolder()}
                  >
                    <FolderIcon className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="light"
                    title="New Document"
                    className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                    onClick={() => handleCreateDocument()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <SidebarGroupContent>
                <FileTree
                  treeData={treeData}
                  currentDocumentId={currentDocumentId}
                  onSelectDocument={handleSelectDocument}
                  onOpenSplitDocument={handleOpenSplitDocument}
                  onCreateFolder={(parentId) => handleCreateFolder(parentId)}
                  onCreateDocument={(folderId) =>
                    handleCreateDocument(folderId)
                  }
                  onDeleteFolder={(id) => deleteFolder({ variables: { id } })}
                  onDeleteDocument={(id) =>
                    deleteDocument({ variables: { id } })
                  }
                  onRename={openRenameModal}
                />
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarRail />

        <RenameModal
          isOpen={renameState.isOpen}
          currentName={renameState.currentName}
          title={`Rename ${capitalizeFirst(renameState.type)}`}
          onClose={closeRenameModal}
          onConfirm={handleRename}
        />

        <SidebarFooter>
          <NavUser user={user} />
        </SidebarFooter>
      </Sidebar>
    </>
  );
}
