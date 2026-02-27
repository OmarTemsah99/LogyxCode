'use client';

import * as React from 'react';
import {
  ChevronRight,
  File,
  LayoutGrid,
  FolderIcon,
  Plus,
  MoreVertical,
  Network,
} from 'lucide-react';
import { useQuery, useMutation } from '@apollo/client/react';
import { useRouter, useSearchParams } from 'next/navigation';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  GetMyProjectsDocument,
  GetMyFoldersDocument,
  GetMyDocumentsDocument,
  CreateProjectDocument,
  DeleteProjectDocument,
  CreateFolderDocument,
  DeleteFolderDocument,
  CreateDocumentDocument,
  DeleteDocumentDocument,
  RenameProjectDocument,
  RenameFolderDocument,
  RenameDocumentDocument,
} from '@/src/gql/graphql';
import { Button } from './ui/button';
import { RenameModal } from './rename-modal';
import { NavUser } from './sideBar/nav-user';
import { useSession } from '@/lib/auth-client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type RenameTargetType = 'project' | 'folder' | 'document';

interface DocumentNode {
  type: 'document';
  id: string;
  name?: string | null;
  rawContent?: string | null;
  folderId?: string | null;
}

interface FolderNode {
  type: 'folder';
  id: string;
  name: string;
  parentId?: string | null;
  children: FolderNode[];
  documents: DocumentNode[];
}

interface RenameState {
  isOpen: boolean;
  id: string;
  currentName: string;
  type: RenameTargetType;
}

interface TreeNodeProps {
  node: FolderNode | DocumentNode;
  currentDocumentId: string | null;
  onSelectDocument: (id: string) => void;
  onOpenSplitDocument: (id: string) => void;
  onCreateFolder: (parentId: string) => void;
  onCreateDocument: (folderId: string) => void;
  onDeleteFolder: (id: string) => void;
  onDeleteDocument: (id: string) => void;
  onRename: (id: string, name: string, type: RenameTargetType) => void;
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

function buildFolderTree(
  folders: Array<{ id: string; name: string; parentId?: string | null }>,
  documents: Array<{
    id: string;
    name?: string | null;
    rawContent?: string | null;
    folderId?: string | null;
  }>,
): (FolderNode | DocumentNode)[] {
  const rootNodes: (FolderNode | DocumentNode)[] = [];
  const folderMap = new Map<string, FolderNode>();

  // Initialise folder nodes
  for (const folder of folders) {
    folderMap.set(folder.id, {
      ...folder,
      type: 'folder',
      children: [],
      documents: [],
    });
  }

  // Assign documents to their parent folder or to the root
  for (const doc of documents) {
    const docNode: DocumentNode = { type: 'document', ...doc };
    const parentFolder = doc.folderId ? folderMap.get(doc.folderId) : undefined;
    if (parentFolder) {
      parentFolder.documents.push(docNode);
    } else {
      rootNodes.push(docNode);
    }
  }

  // Assign sub-folders to their parent folder or to the root
  for (const folder of folders) {
    const node = folderMap.get(folder.id)!;
    const parentFolder = folder.parentId
      ? folderMap.get(folder.parentId)
      : undefined;
    if (parentFolder) {
      parentFolder.children.push(node);
    } else {
      rootNodes.push(node);
    }
  }

  return rootNodes;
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

  // Derive user info from session with sensible fallbacks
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

  // Auto-select the first project when none is active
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
  const folders = foldersData?.myFolders ?? [];
  const documents = documentsData?.myDocuments ?? [];
  const treeData = buildFolderTree(folders, documents);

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
    params.delete('splitDocumentId'); // Clear split view when opening a file normally
    router.push(`?${params.toString()}`);
  };

  const handleOpenSplitDocument = (id: string) => {
    const params = buildCurrentSearchParams(searchParams);
    const existingDocumentId = params.get('documentId');
    const isDifferentDocument = existingDocumentId && existingDocumentId !== id;

    if (isDifferentDocument) {
      params.set('splitDocumentId', id);
    } else {
      params.set('documentId', id);
    }
    router.push(`?${params.toString()}`);
  };

  // ── Mutation handlers ─────────────────────────────────────────────────────

  const handleCreateProject = async () => {
    const name = window.prompt('Project name:');
    if (name) {
      await createProject({ variables: { createProjectInput: { name } } });
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    const confirmed = window.confirm(
      `Delete project "${name}" and all its contents?`,
    );
    if (!confirmed) return;

    await deleteProject({ variables: { id } });

    if (currentProjectId === id) {
      router.push(window.location.pathname);
    }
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
      if (type === 'project') {
        await renameProject({
          variables: { renameProjectInput: { id, name: newName } },
        });
      } else if (type === 'folder') {
        await renameFolder({
          variables: { renameFolderInput: { id, name: newName } },
        });
      } else if (type === 'document') {
        await renameDocument({
          variables: { renameDocumentInput: { id, name: newName } },
        });
      }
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
                      // No longer deleting document IDs here to preserve context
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
            <SidebarGroup>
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
                <SidebarMenu>
                  {treeData.length === 0 ? (
                    <div className="px-4 py-2 text-xs text-muted-foreground italic">
                      No files in this project
                    </div>
                  ) : (
                    treeData.map((node, index) => (
                      <TreeNode
                        key={`${node.id}-${index}`}
                        node={node}
                        currentDocumentId={currentDocumentId}
                        onSelectDocument={handleSelectDocument}
                        onOpenSplitDocument={handleOpenSplitDocument}
                        onCreateFolder={handleCreateFolder}
                        onCreateDocument={handleCreateDocument}
                        onDeleteFolder={(id) =>
                          deleteFolder({ variables: { id } })
                        }
                        onDeleteDocument={(id) =>
                          deleteDocument({ variables: { id } })
                        }
                        onRename={openRenameModal}
                      />
                    ))
                  )}
                </SidebarMenu>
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

// ---------------------------------------------------------------------------
// TreeNode
// ---------------------------------------------------------------------------

function TreeNode({
  node,
  currentDocumentId,
  onSelectDocument,
  onOpenSplitDocument,
  onCreateFolder,
  onCreateDocument,
  onDeleteFolder,
  onDeleteDocument,
  onRename,
}: TreeNodeProps) {
  if (node.type === 'document') {
    return (
      <DocumentTreeNode
        node={node}
        currentDocumentId={currentDocumentId}
        onSelectDocument={onSelectDocument}
        onOpenSplitDocument={onOpenSplitDocument}
        onDeleteDocument={onDeleteDocument}
        onRename={onRename}
      />
    );
  }

  return (
    <FolderTreeNode
      node={node}
      currentDocumentId={currentDocumentId}
      onSelectDocument={onSelectDocument}
      onOpenSplitDocument={onOpenSplitDocument}
      onCreateFolder={onCreateFolder}
      onCreateDocument={onCreateDocument}
      onDeleteFolder={onDeleteFolder}
      onDeleteDocument={onDeleteDocument}
      onRename={onRename}
    />
  );
}

// ---------------------------------------------------------------------------
// DocumentTreeNode
// ---------------------------------------------------------------------------

interface DocumentTreeNodeProps {
  node: DocumentNode;
  currentDocumentId: string | null;
  onSelectDocument: (id: string) => void;
  onOpenSplitDocument: (id: string) => void;
  onDeleteDocument: (id: string) => void;
  onRename: (id: string, name: string, type: RenameTargetType) => void;
}

function DocumentTreeNode({
  node,
  currentDocumentId,
  onSelectDocument,
  onOpenSplitDocument,
  onDeleteDocument,
  onRename,
}: DocumentTreeNodeProps) {
  const displayName = node.name || 'Untitled';

  const handleDelete = () => {
    if (window.confirm('Delete document?')) {
      onDeleteDocument(node.id);
    }
  };

  return (
    <SidebarMenuItem>
      <div className="flex items-center group/item w-full gap-1">
        <SidebarMenuButton
          className="flex-1 min-w-0 rounded"
          isActive={node.id === currentDocumentId}
          onClick={() => onSelectDocument(node.id)}
        >
          <File className="h-4 w-4" />
          <span className="truncate">{displayName}</span>
        </SidebarMenuButton>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Actions"
              className="opacity-0 group-hover/item:opacity-100 p-1 hover:bg-muted rounded text-muted-foreground transition-opacity"
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => onRename(node.id, displayName, 'document')}
            >
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onOpenSplitDocument(node.id)}>
              Split View
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={handleDelete}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </SidebarMenuItem>
  );
}

// ---------------------------------------------------------------------------
// FolderTreeNode
// ---------------------------------------------------------------------------

function FolderTreeNode({
  node,
  currentDocumentId,
  onSelectDocument,
  onOpenSplitDocument,
  onCreateFolder,
  onCreateDocument,
  onDeleteFolder,
  onDeleteDocument,
  onRename,
}: Omit<TreeNodeProps, 'node'> & { node: FolderNode }) {
  // Shared props forwarded to every recursive TreeNode child
  const sharedChildProps = {
    currentDocumentId,
    onSelectDocument,
    onOpenSplitDocument,
    onCreateFolder,
    onCreateDocument,
    onDeleteFolder,
    onDeleteDocument,
    onRename,
  };

  const handleDelete = () => {
    if (window.confirm('Delete folder and contents?')) {
      onDeleteFolder(node.id);
    }
  };

  return (
    <SidebarMenuItem>
      <Collapsible className="group/collapsible [&[data-state=open]>button>svg:first-child]:rotate-90 w-full">
        <div className="flex items-center group/item w-full gap-1">
          <CollapsibleTrigger asChild>
            <SidebarMenuButton className="flex-1 min-w-0 rounded">
              <ChevronRight className="transition-transform h-4 w-4" />
              <FolderIcon className="h-4 w-4" />
              <span className="truncate">{node.name}</span>
            </SidebarMenuButton>
          </CollapsibleTrigger>

          <div className="opacity-0 group-hover/item:opacity-100 flex items-center transition-opacity">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Actions"
                  className="p-1 hover:bg-muted rounded text-muted-foreground"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => onRename(node.id, node.name, 'folder')}
                >
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onCreateDocument(node.id)}>
                  <File className="h-4 w-4 mr-2" />
                  New Document
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onCreateFolder(node.id)}>
                  <FolderIcon className="h-4 w-4 mr-2" />
                  New Folder
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={handleDelete}>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <CollapsibleContent>
          <div className="mt-1 ml-3 pl-2 border-l border-border">
            <SidebarMenu>
              {node.children.map((child) => (
                <TreeNode key={child.id} node={child} {...sharedChildProps} />
              ))}
              {node.documents.map((doc) => (
                <TreeNode key={doc.id} node={doc} {...sharedChildProps} />
              ))}
            </SidebarMenu>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}
