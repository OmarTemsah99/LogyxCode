'use client';

import * as React from 'react';
import {
  ChevronRight,
  File,
  Folder as FolderIcon,
  LayoutGrid,
  Plus,
  Trash2,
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
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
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
} from '@/src/gql/graphql';
import { Button } from './ui/button';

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

  return (
    <Sidebar
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarContent>
        <SidebarGroup className="gap-2">
          <div className="flex items-center justify-between pr-2">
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
                  <div className="flex items-center group/item w-full gap-4">
                    <SidebarMenuButton
                      isActive={currentProjectId === project.id}
                      onClick={() => handleSelectProject(project.id)}
                      className="flex-1"
                    >
                      <LayoutGrid className="h-4 w-4" />
                      <span className="truncate">{project.name}</span>
                    </SidebarMenuButton>
                    <Button
                      size={'icon-sm'}
                      variant={'destructive'}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteProject(project.id, project.name);
                      }}
                      className="opacity-0 group-hover/item:opacity-100"
                      title="Delete Project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {currentProjectId && (
          <SidebarGroup>
            <div className="flex items-center justify-between pr-2">
              <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Files
              </SidebarGroupLabel>
              <div className="flex gap-1">
                <button
                  onClick={() => handleCreateFolder()}
                  title="New Folder"
                  className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                >
                  <FolderIcon className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => handleCreateDocument()}
                  title="New Document"
                  className="p-1 hover:bg-muted rounded text-muted-foreground transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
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
                    />
                  ))
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}

function TreeNode({
  node,
  onDeleteFolder,
  onDeleteDocument,
  onCreateFolder,
  onCreateDocument,
  onSelectDocument,
  currentDocumentId,
}: {
  node: FolderNode | DocumentNode;
  onDeleteFolder: (id: string) => void;
  onDeleteDocument: (id: string) => void;
  onCreateFolder: (parentId: string) => void;
  onCreateDocument: (folderId: string) => void;
  onSelectDocument: (id: string) => void;
  currentDocumentId: string | null;
}) {
  if (node.type === 'document') {
    return (
      <SidebarMenuItem>
        <div className="flex items-center group/item w-full pr-2">
          <SidebarMenuButton
            className="flex-1"
            isActive={node.id === currentDocumentId}
            onClick={() => onSelectDocument(node.id)}
          >
            <File className="h-4 w-4" />
            <span className="truncate">
              {node.type === 'document' ? node.name || 'Untitled' : ''}
            </span>
          </SidebarMenuButton>
          <button
            onClick={() =>
              window.confirm('Delete document?') && onDeleteDocument(node.id)
            }
            className="opacity-0 group-hover/item:opacity-100 p-1 hover:text-destructive transition-opacity"
            title="Delete Document"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <Collapsible className="group/collapsible [&[data-state=open]>button>svg:first-child]:rotate-90">
        <div className="flex items-center group/item w-full pr-2">
          <CollapsibleTrigger asChild>
            <SidebarMenuButton className="flex-1">
              <ChevronRight className="transition-transform h-4 w-4" />
              <FolderIcon className="h-4 w-4" />
              <span className="truncate">{node.name}</span>
            </SidebarMenuButton>
          </CollapsibleTrigger>

          <div className="opacity-0 group-hover/item:opacity-100 flex items-center transition-opacity">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="p-1 hover:bg-muted rounded" title="Add">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onCreateDocument(node.id)}>
                  <File className="h-4 w-4 mr-2" />
                  New Document
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onCreateFolder(node.id)}>
                  <FolderIcon className="h-4 w-4 mr-2" />
                  New Folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              onClick={() =>
                window.confirm('Delete folder and contents?') &&
                onDeleteFolder(node.id)
              }
              className="p-1 hover:text-destructive"
              title="Delete Folder"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <CollapsibleContent>
          <SidebarMenuSub>
            {node.type === 'folder' &&
              node.children?.map((child, index) => (
                <TreeNode
                  key={`child-${child.id}-${index}`}
                  node={child}
                  onDeleteFolder={onDeleteFolder}
                  onDeleteDocument={onDeleteDocument}
                  onCreateFolder={onCreateFolder}
                  onCreateDocument={onCreateDocument}
                  currentDocumentId={currentDocumentId}
                  onSelectDocument={onSelectDocument}
                />
              ))}
            {node.type === 'folder' &&
              node.documents?.map((doc, index) => (
                <TreeNode
                  key={`doc-${doc.id}-${index}`}
                  node={doc}
                  onDeleteFolder={onDeleteFolder}
                  onDeleteDocument={onDeleteDocument}
                  onCreateFolder={onCreateFolder}
                  onCreateDocument={onCreateDocument}
                  currentDocumentId={currentDocumentId}
                  onSelectDocument={onSelectDocument}
                />
              ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}
