'use client';

import * as React from 'react';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  RotateCcw,
  Trash2,
  Clock,
  Search,
  FileText,
  FolderIcon,
  LayoutGrid,
  ImageIcon,
  Film,
  FileIcon,
  UploadCloud,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { LogyMascot } from '@/components/mascot/LogyMascot';

import {
  GetDeletedDocumentsDocument,
  GetDeletedFoldersDocument,
  GetDeletedProjectsDocument,
  GetDeletedUploadsDocument,
  RestoreDocumentDocument,
  RestoreFolderDocument,
  RestoreProjectDocument,
  RestoreUploadDocument,
  GetMyProjectsDocument,
  GetMyFoldersDocument,
  GetMyDocumentsDocument,
  HardDeleteUploadDocument,
  HardDeleteDocumentDocument,
  HardDeleteFolderDocument,
  HardDeleteProjectDocument,
  EmptyAllTrashDocument,
} from '@/src/gql/graphql';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspace } from '@/components/workspace-context';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import { AccessDenied } from '@/components/errors/AccessDenied';

interface TrashItem {
  id: string;
  name?: string;
  filename?: string;
  deletedAt: Date | string | null;
  author?: {
    id: string;
    name?: string | null;
    email?: string | null;
  } | null;
  user?: {
    id: string;
    name?: string | null;
    email?: string | null;
  } | null;
  type?: string;
}

interface TrashBoardProps {
  onClose?: () => void;
}

export function TrashBoard({ onClose }: TrashBoardProps) {
  const [search, setSearch] = React.useState('');
  const [activeTab, setActiveTab] = React.useState('documents');
  const { workspaceId, loading: workspaceLoading } = useWorkspace();
  const {
    canViewTrash,
    canPurgeTrash,
    loading: permissionsLoading,
  } = useWorkspacePermissions();
  const [emptyTrashOpen, setEmptyTrashOpen] = React.useState(false);
  const [itemToDelete, setItemToDelete] = React.useState<{
    id: string;
    name: string;
    type: 'document' | 'folder' | 'project' | 'upload';
  } | null>(null);

  // Trash Queries
  const { data: docsData, loading: docsLoading } = useQuery(
    GetDeletedDocumentsDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId || !canViewTrash,
    },
  );
  const { data: foldersData, loading: foldersLoading } = useQuery(
    GetDeletedFoldersDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId || !canViewTrash,
    },
  );
  const { data: projectsData, loading: projectsLoading } = useQuery(
    GetDeletedProjectsDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId || !canViewTrash,
    },
  );
  const { data: uploadsData, loading: uploadsLoading } = useQuery(
    GetDeletedUploadsDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId || !canViewTrash,
    },
  );

  // Mutations
  const [restoreDoc] = useMutation(RestoreDocumentDocument, {
    refetchQueries: [
      {
        query: GetDeletedDocumentsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetMyDocumentsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetMyProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });
  const [restoreFolder] = useMutation(RestoreFolderDocument, {
    refetchQueries: [
      {
        query: GetDeletedFoldersDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetMyFoldersDocument,
        variables: { workspaceId: workspaceId ?? '', projectId: '' },
      },
    ],
  });
  const [restoreProject] = useMutation(RestoreProjectDocument, {
    refetchQueries: [
      {
        query: GetDeletedProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetMyProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });
  const [restoreUploadDoc] = useMutation(RestoreUploadDocument, {
    refetchQueries: [
      {
        query: GetDeletedUploadsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });

  const [hardDeleteUpload] = useMutation(HardDeleteUploadDocument, {
    refetchQueries: [
      {
        query: GetDeletedUploadsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });

  const [hardDeleteDocument] = useMutation(HardDeleteDocumentDocument, {
    refetchQueries: [GetDeletedDocumentsDocument],
  });

  const [hardDeleteFolder] = useMutation(HardDeleteFolderDocument, {
    refetchQueries: [GetDeletedFoldersDocument],
  });

  const [hardDeleteProject] = useMutation(HardDeleteProjectDocument, {
    refetchQueries: [GetDeletedProjectsDocument],
  });

  const [emptyAllTrash] = useMutation(EmptyAllTrashDocument, {
    refetchQueries: [
      {
        query: GetDeletedDocumentsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetDeletedFoldersDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetDeletedProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      {
        query: GetDeletedUploadsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });

  const handleRestore = async (
    id: string,
    name: string,
    type: 'document' | 'folder' | 'project' | 'upload',
  ) => {
    try {
      if (type === 'document') await restoreDoc({ variables: { id } });
      else if (type === 'folder') await restoreFolder({ variables: { id } });
      else if (type === 'project') await restoreProject({ variables: { id } });
      else if (type === 'upload') await restoreUploadDoc({ variables: { id } });

      toast.success(`${type} "${name}" restored successfully`);
    } catch (err) {
      console.error('Error restoring item:', err);
      toast.error(`Failed to restore ${type}`);
    }
  };

  const confirmHardDelete = async () => {
    if (!itemToDelete) return;
    const { id, name, type } = itemToDelete;
    try {
      if (type === 'document') await hardDeleteDocument({ variables: { id } });
      else if (type === 'folder') await hardDeleteFolder({ variables: { id } });
      else if (type === 'project')
        await hardDeleteProject({ variables: { id } });
      else if (type === 'upload') await hardDeleteUpload({ variables: { id } });

      toast.success(`"${name}" deleted permanently`);
    } catch (err) {
      console.error('Error hard deleting item:', err);
      toast.error('Failed to delete item permanently');
    } finally {
      setItemToDelete(null);
    }
  };

  const confirmEmptyTrash = async () => {
    setEmptyTrashOpen(false);
    const toastId = toast.loading('Emptying trash...');
    try {
      const { data } = await emptyAllTrash({
        variables: { workspaceId: workspaceId || '' },
      });
      toast.success(
        `Trash emptied successfully. Removed ${data?.emptyAllTrash || 0} items.`,
        { id: toastId },
      );
    } catch (err) {
      console.error('Error emptying trash:', err);
      toast.error('Failed to empty trash', { id: toastId });
    }
  };

  const docs = (docsData?.deletedDocuments ?? []) as TrashItem[];
  const folders = (foldersData?.deletedFolders ?? []) as TrashItem[];
  const projects = (projectsData?.deletedProjects ?? []) as TrashItem[];
  const uploadsItems = (uploadsData?.deletedUploads ?? []) as TrashItem[];

  const filterItems = (items: TrashItem[]) =>
    items.filter((item) =>
      (item.name || item.filename || '')
        ?.toLowerCase()
        .includes(search.toLowerCase()),
    );

  const renderTable = (
    items: TrashItem[],
    type: 'document' | 'folder' | 'project' | 'upload',
    isLoading: boolean,
  ) => {
    if (isLoading) {
      return (
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      );
    }

    const filtered = filterItems(items);

    if (filtered.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground border-2 border-dashed rounded-lg bg-muted/20">
          <LogyMascot mood="happy" size={76} className="mb-3" />
          <p className="text-lg font-medium text-foreground">Trash is empty</p>
          <p className="text-sm">
            Items you delete will show up here. Documents, folders, and projects
            for 7 days, and uploads for 3 days.
          </p>
        </div>
      );
    }

    return (
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[40%]">Name</TableHead>
              <TableHead>Deleted By</TableHead>
              <TableHead>Deleted Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((item) => (
              <TableRow key={item.id} className="group transition-colors">
                <TableCell className="font-medium">
                  <div className="flex items-center gap-3">
                    {type === 'document' && (
                      <FileText className="h-4 w-4 text-blue-500" />
                    )}
                    {type === 'folder' && (
                      <FolderIcon className="h-4 w-4 text-yellow-500" />
                    )}
                    {type === 'project' && (
                      <LayoutGrid className="h-4 w-4 text-purple-500" />
                    )}
                    {type === 'upload' &&
                      (item.type === 'IMAGE' ? (
                        <ImageIcon className="h-4 w-4 text-pink-500" />
                      ) : item.type === 'VIDEO' ? (
                        <Film className="h-4 w-4 text-red-500" />
                      ) : (
                        <FileIcon className="h-4 w-4 text-gray-500" />
                      ))}
                    <span className="truncate max-w-50 sm:max-w-md">
                      {item.name || item.filename}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="text-sm">
                      {item.author?.name || item.user?.name || 'Unknown'}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.author?.email || item.user?.email}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {item.deletedAt
                        ? formatDistanceToNow(new Date(item.deletedAt), {
                            addSuffix: true,
                          })
                        : 'N/A'}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          tabIndex={canPurgeTrash ? undefined : 0}
                          className={
                            canPurgeTrash ? '' : 'cursor-not-allowed inline-flex'
                          }
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!canPurgeTrash}
                            className={`text-destructive hover:bg-destructive/10 hover:text-destructive transition-colors ${
                              canPurgeTrash ? '' : 'pointer-events-none opacity-40'
                            }`}
                            onClick={() =>
                              setItemToDelete({
                                id: item.id,
                                name: item.name || item.filename || 'Item',
                                type,
                              })
                            }
                            aria-label={`Permanently delete ${item.name || item.filename || 'item'}`}
                            title={
                              canPurgeTrash
                                ? 'Permanently delete'
                                : 'Only workspace owners can permanently delete items'
                            }
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </span>
                      </TooltipTrigger>
                      {!canPurgeTrash && (
                        <TooltipContent>
                          <p>
                            Only workspace owners can permanently purge items
                            from Trash.
                          </p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="hover:bg-primary/10 hover:text-primary transition-colors gap-2"
                      onClick={() =>
                        handleRestore(
                          item.id,
                          item.name || item.filename || 'Item',
                          type,
                        )
                      }
                      aria-label={`Restore ${item.name || item.filename || 'item'}`}
                      title="Restore"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Restore</span>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  if (workspaceLoading || permissionsLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    );
  }

  if (!canViewTrash) {
    return <AccessDenied section="Trash Bin" onReturn={onClose} />;
  }

  return (
    <div className="flex-1 space-y-6 p-8 pt-6 max-w-7xl mx-auto overflow-y-auto w-full h-full relative">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Trash Bin</h2>
          <p className="text-muted-foreground">
            Manage recently deleted docs, folders, projects, and uploads. Items
            are permanently purged after their retention period.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="px-3 py-1 font-medium bg-muted/50"
          >
            Retention: {activeTab === 'uploads' ? '3 Days' : '7 Days'}
          </Badge>
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={canPurgeTrash ? undefined : 0}
                className={canPurgeTrash ? '' : 'cursor-not-allowed inline-flex'}
              >
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setEmptyTrashOpen(true)}
                  disabled={
                    !canPurgeTrash ||
                    (docs.length === 0 &&
                      folders.length === 0 &&
                      projects.length === 0 &&
                      uploadsItems.length === 0)
                  }
                  className={`gap-2 ${canPurgeTrash ? '' : 'pointer-events-none'}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Empty Trash
                </Button>
              </span>
            </TooltipTrigger>
            {!canPurgeTrash && (
              <TooltipContent>
                <p>Only workspace owners can empty the Trash Bin.</p>
              </TooltipContent>
            )}
          </Tooltip>
        </div>
      </div>

      <div className="flex items-center gap-4 py-2">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            placeholder="Search trash..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-10 ring-offset-background transition-colors focus-visible:ring-primary"
            aria-label="Search trash"
          />
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="bg-muted p-1 rounded-lg">
          <TabsTrigger
            value="documents"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <FileText className="h-4 w-4" />
            Documents
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-5 px-1 hover:bg-transparent"
            >
              {docs.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="folders"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <FolderIcon className="h-4 w-4" />
            Folders
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-5 px-1 hover:bg-transparent"
            >
              {folders.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="projects"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <LayoutGrid className="h-4 w-4" />
            Projects
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-5 px-1 hover:bg-transparent"
            >
              {projects.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="uploads"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <UploadCloud className="h-4 w-4" />
            Uploads
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-5 px-1 hover:bg-transparent"
            >
              {uploadsItems.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="documents"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(docs, 'document', docsLoading || permissionsLoading)}
        </TabsContent>
        <TabsContent
          value="folders"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(folders, 'folder', foldersLoading || permissionsLoading)}
        </TabsContent>
        <TabsContent
          value="projects"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(
            projects,
            'project',
            projectsLoading || permissionsLoading,
          )}
        </TabsContent>
        <TabsContent
          value="uploads"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(
            uploadsItems,
            'upload',
            uploadsLoading || permissionsLoading,
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={emptyTrashOpen} onOpenChange={setEmptyTrashOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty Trash Bin?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to empty the entire trash bin? This will
              permanently delete all items and cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmEmptyTrash}
              variant="destructive"
            >
              Empty Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!itemToDelete}
        onOpenChange={(open) => {
          if (!open) setItemToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete item?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete the{' '}
              {itemToDelete?.type} &ldquo;{itemToDelete?.name}&rdquo;? This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmHardDelete}
              variant="destructive"
            >
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
