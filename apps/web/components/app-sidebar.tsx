'use client';

import * as React from 'react';
import {
  ChevronRight,
  File,
  LayoutGrid,
  FolderIcon,
  Plus,
  MoreVertical,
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

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession();

  const user = {
    name: session?.user?.name ?? 'John Doe',
    email: session?.user?.email ?? 'john.doe@example.com',
    avatar: session?.user?.image ?? 'https://github.com/shadcn.png',
  };

  const router = useRouter();
  const searchParams = useSearchParams();

  const currentProjectId = searchParams.get('projectId');
  const currentDocumentId = searchParams.get('documentId');

  const { data: projectsData } = useQuery(GetMyProjectsDocument);

  const { data: foldersData } = useQuery(GetMyFoldersDocument, {
    variables: { projectId: currentProjectId ?? '' },
    skip: !currentProjectId,
  });

  const { data: documentsData } = useQuery(GetMyDocumentsDocument, {
    variables: { projectId: currentProjectId },
    skip: !currentProjectId,
  });

  const [createProject] = useMutation(CreateProjectDocument, {
    refetchQueries: [{ query: GetMyProjectsDocument }],
  });

  const [deleteProject] = useMutation(DeleteProjectDocument, {
    refetchQueries: [{ query: GetMyProjectsDocument }],
  });

  const [createFolder] = useMutation(CreateFolderDocument, {
    refetchQueries: [
      {
        query: GetMyFoldersDocument,
        variables: { projectId: currentProjectId || '' },
      },
    ],
  });

  const [deleteFolder] = useMutation(DeleteFolderDocument, {
    refetchQueries: [
      {
        query: GetMyFoldersDocument,
        variables: { projectId: currentProjectId || '' },
      },
    ],
  });

  const [createDocument] = useMutation(CreateDocumentDocument, {
    refetchQueries: [
      {
        query: GetMyDocumentsDocument,
        variables: { projectId: currentProjectId || '' },
      },
    ],
  });

  const [deleteDocument] = useMutation(DeleteDocumentDocument, {
    refetchQueries: [
      {
        query: GetMyDocumentsDocument,
        variables: { projectId: currentProjectId || '' },
      },
    ],
  });

  const [renameProject] = useMutation(RenameProjectDocument, {
    refetchQueries: [{ query: GetMyProjectsDocument }],
  });

  const [renameFolder] = useMutation(RenameFolderDocument, {
    refetchQueries: [
      {
        query: GetMyFoldersDocument,
        variables: { projectId: currentProjectId || '' },
      },
    ],
  });

  const [renameDocument] = useMutation(RenameDocumentDocument, {
    refetchQueries: [
      {
        query: GetMyDocumentsDocument,
        variables: { projectId: currentProjectId || '' },
      },
    ],
  });

  const [renameState, setRenameState] = React.useState<{
    isOpen: boolean;
    id: string;
    currentName: string;
    type: 'project' | 'folder' | 'document';
  }>({
    isOpen: false,
    id: '',
    currentName: '',
    type: 'project',
  });

  React.useEffect(() => {
    if (projectsData?.myProjects?.length && !currentProjectId) {
      const firstProjectId = projectsData.myProjects[0]?.id;
      if (firstProjectId) {
        const params = new URLSearchParams(searchParams.toString());
        params.set('projectId', firstProjectId);
        router.replace(`?${params.toString()}`);
      }
    }
  }, [projectsData, currentProjectId, searchParams, router]);

  const projects = projectsData?.myProjects || [];
  const folders = foldersData?.myFolders || [];
  const documents = documentsData?.myDocuments || [];

  const buildTree = () => {
    const rootNodes: (FolderNode | DocumentNode)[] = [];
    const folderMap = new Map<string, FolderNode>();

    folders.forEach((folder) => {
      folderMap.set(folder.id, {
        ...folder,
        type: 'folder',
        children: [],
        documents: [],
      });
    });

    documents.forEach((doc) => {
      const docNode: DocumentNode = { type: 'document', ...doc };
      if (doc.folderId && folderMap.has(doc.folderId)) {
        folderMap.get(doc.folderId)!.documents.push(docNode);
      } else {
        rootNodes.push(docNode);
      }
    });

    folders.forEach((folder) => {
      const node = folderMap.get(folder.id)!;
      if (folder.parentId && folderMap.has(folder.parentId)) {
        folderMap.get(folder.parentId)!.children.push(node);
      } else {
        rootNodes.push(node);
      }
    });

    return rootNodes;
  };

  const treeData = buildTree();

  const handleSelectProject = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('projectId', id);
    params.delete('folderId');
    params.delete('documentId');
    router.push(`?${params.toString()}`);
  };

  const handleSelectDocument = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('documentId', id);
    params.delete('splitDocumentId'); // Unset split view if normally opening a file
    router.push(`?${params.toString()}`);
  };

  const handleOpenSplitDocument = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (params.get('documentId') && params.get('documentId') !== id) {
      params.set('splitDocumentId', id);
    } else {
      params.set('documentId', id);
    }
    router.push(`?${params.toString()}`);
  };

  const handleCreateProject = async () => {
    const name = window.prompt('Project name:');
    if (name) {
      await createProject({ variables: { createProjectInput: { name } } });
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (window.confirm(`Delete project "${name}" and all its contents?`)) {
      await deleteProject({ variables: { id } });
      if (currentProjectId === id) {
        router.push(window.location.pathname);
      }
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
    if (currentProjectId) {
      await createDocument({
        variables: {
          createDocumentInput: {
            projectId: currentProjectId,
            folderId,
            name: 'New Document',
            rawContent: '# New Document',
            content: { rawContent: '# New Document' },
          },
        },
      });
    }
  };

  const handleRename = async (newName: string) => {
    try {
      if (renameState.type === 'project') {
        await renameProject({
          variables: {
            renameProjectInput: { id: renameState.id, name: newName },
          },
        });
      } else if (renameState.type === 'folder') {
        await renameFolder({
          variables: {
            renameFolderInput: { id: renameState.id, name: newName },
          },
        });
      } else if (renameState.type === 'document') {
        await renameDocument({
          variables: {
            renameDocumentInput: { id: renameState.id, name: newName },
          },
        });
      }
    } catch (err) {
      console.error('Error renaming item:', err);
    }
  };

  return (
    <>
      <Sidebar
        className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
        {...props}
      >
        <SidebarContent>
          <SidebarGroup className="gap-2">
            <div className="flex items-center justify-between">
              <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Projects
              </SidebarGroupLabel>
              <Button
                size={'icon-sm'}
                variant={'light'}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCreateProject();
                }}
                className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                title="New Project"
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
                        onClick={() => handleSelectProject(project.id)}
                        className="flex-1 rounded"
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
                              setRenameState({
                                isOpen: true,
                                id: project.id,
                                currentName: project.name,
                                type: 'project',
                              })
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
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {currentProjectId && (
            <SidebarGroup>
              <div className="flex items-center justify-between">
                <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Files
                </SidebarGroupLabel>
                <div className="flex gap-1">
                  <Button
                    size={'icon-sm'}
                    variant={'light'}
                    onClick={() => handleCreateFolder()}
                    title="New Folder"
                    className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                  >
                    <FolderIcon className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size={'icon-sm'}
                    variant={'light'}
                    onClick={() => handleCreateDocument()}
                    title="New Document"
                    className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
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
                        onDeleteFolder={(id) =>
                          deleteFolder({ variables: { id } })
                        }
                        onDeleteDocument={(id) =>
                          deleteDocument({ variables: { id } })
                        }
                        onCreateFolder={(parentId) =>
                          handleCreateFolder(parentId)
                        }
                        onCreateDocument={(folderId) =>
                          handleCreateDocument(folderId)
                        }
                        currentDocumentId={currentDocumentId}
                        onSelectDocument={(id) => handleSelectDocument(id)}
                        onOpenSplitDocument={(id) =>
                          handleOpenSplitDocument(id)
                        }
                        onRename={(id, name, type) =>
                          setRenameState({
                            isOpen: true,
                            id,
                            currentName: name,
                            type,
                          })
                        }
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
          onClose={() => setRenameState((s) => ({ ...s, isOpen: false }))}
          onConfirm={handleRename}
          currentName={renameState.currentName}
          title={`Rename ${renameState.type.charAt(0).toUpperCase() + renameState.type.slice(1)}`}
        />
        <SidebarFooter>
          <NavUser user={user} />
        </SidebarFooter>
      </Sidebar>
    </>
  );
}

function TreeNode({
  node,
  onDeleteFolder,
  onDeleteDocument,
  onCreateFolder,
  onCreateDocument,
  onSelectDocument,
  onOpenSplitDocument,
  currentDocumentId,
  onRename,
}: {
  node: FolderNode | DocumentNode;
  onDeleteFolder: (id: string) => void;
  onDeleteDocument: (id: string) => void;
  onCreateFolder: (parentId: string) => void;
  onCreateDocument: (folderId: string) => void;
  onSelectDocument: (id: string) => void;
  onOpenSplitDocument: (id: string) => void;
  currentDocumentId: string | null;
  onRename: (id: string, name: string, type: 'folder' | 'document') => void;
}) {
  if (node.type === 'document') {
    return (
      <SidebarMenuItem>
        <div className="flex items-center group/item w-full gap-1">
          <SidebarMenuButton
            className="flex-1 min-w-0 rounded"
            isActive={node.id === currentDocumentId}
            onClick={() => onSelectDocument(node.id)}
          >
            <File className="h-4 w-4" />
            <span className="truncate">
              {node.type === 'document' ? node.name || 'Untitled' : ''}
            </span>
          </SidebarMenuButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="opacity-0 group-hover/item:opacity-100 p-1 hover:bg-muted rounded text-muted-foreground transition-opacity"
                title="Actions"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() =>
                  onRename(node.id, node.name || 'Untitled', 'document')
                }
              >
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onOpenSplitDocument(node.id)}>
                Open in Split View
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() =>
                  window.confirm('Delete document?') &&
                  onDeleteDocument(node.id)
                }
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarMenuItem>
    );
  }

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
                  className="p-1 hover:bg-muted rounded text-muted-foreground"
                  title="Actions"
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
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() =>
                    window.confirm('Delete folder and contents?') &&
                    onDeleteFolder(node.id)
                  }
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <CollapsibleContent>
          <div className="mt-1 ml-3 pl-2 border-l border-border">
            <SidebarMenu>
              {node.type === 'folder' &&
                node.children?.map((child) => (
                  <TreeNode
                    key={child.id}
                    node={child}
                    onDeleteFolder={onDeleteFolder}
                    onDeleteDocument={onDeleteDocument}
                    onCreateFolder={onCreateFolder}
                    onCreateDocument={onCreateDocument}
                    currentDocumentId={currentDocumentId}
                    onSelectDocument={onSelectDocument}
                    onOpenSplitDocument={onOpenSplitDocument}
                    onRename={onRename}
                  />
                ))}
              {node.type === 'folder' &&
                node.documents?.map((doc) => (
                  <TreeNode
                    key={doc.id}
                    node={doc}
                    onDeleteFolder={onDeleteFolder}
                    onDeleteDocument={onDeleteDocument}
                    onCreateFolder={onCreateFolder}
                    onCreateDocument={onCreateDocument}
                    currentDocumentId={currentDocumentId}
                    onSelectDocument={onSelectDocument}
                    onOpenSplitDocument={onOpenSplitDocument}
                    onRename={onRename}
                  />
                ))}
            </SidebarMenu>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}
