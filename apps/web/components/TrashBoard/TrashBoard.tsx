'use client';

import * as React from 'react';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  RotateCcw,
  Trash2,
  Clock,
  Eye,
  Search,
  FileText,
  FolderIcon,
  LayoutGrid,
  ImageIcon,
  Film,
  FileIcon,
  UploadCloud,
  Loader2,
  X,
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
  HardDeleteUploadDocument,
  HardDeleteDocumentDocument,
  HardDeleteFolderDocument,
  HardDeleteProjectDocument,
  EmptyAllTrashDocument,
  UploadContext,
} from '@/src/gql/graphql';
import {
  TicketAttachmentViewerModal,
  type ViewerAttachmentItem,
} from '@/components/KanbanBoard/TicketDialog/TicketAttachmentViewerModal';
import { formatFileSize } from '@/lib/attachment-types';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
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

type TrashItemType = 'document' | 'folder' | 'project' | 'upload';
type UploadLocationFilter = 'all' | 'files' | 'tickets' | 'documents' | 'board';

const ITEM_TYPE_LABELS: Record<TrashItemType, string> = {
  document: 'Document',
  folder: 'Folder',
  project: 'Project',
  upload: 'Upload',
};

function getTrashUploadLocationMeta(context: string | null | undefined): {
  label: string;
  filter: Exclude<UploadLocationFilter, 'all'> | 'avatar';
} {
  switch (context) {
    case UploadContext.TicketAttachment:
      return { label: 'Ticket', filter: 'tickets' };
    case UploadContext.EditorInline:
      return { label: 'Document', filter: 'documents' };
    case UploadContext.BoardImage:
      return { label: 'Board', filter: 'board' };
    case UploadContext.UserAvatar:
      return { label: 'Avatar', filter: 'avatar' };
    default:
      return { label: 'File', filter: 'files' };
  }
}

interface TrashItem {
  id: string;
  name?: string;
  filename?: string;
  url?: string | null;
  mimeType?: string | null;
  size?: number | null;
  context?: string | null;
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
  itemType?: TrashItemType;
}

interface TrashBoardProps {
  onClose?: () => void;
}

export function TrashBoard({ onClose }: TrashBoardProps) {
  const [search, setSearch] = React.useState('');
  const [activeTab, setActiveTab] = React.useState('all');
  const [uploadLocationFilter, setUploadLocationFilter] =
    React.useState<UploadLocationFilter>('all');
  const [previewUpload, setPreviewUpload] =
    React.useState<ViewerAttachmentItem | null>(null);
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

  // Mutations — pass operation names for sidebar queries because TrashBoard
  // does not hold each restored item's projectId, while Apollo refetches all
  // active GetMyDocuments / GetMyFolders / GetMyProjects / ProjectAttachments
  // queries with their live variables.
  const [restoreDoc] = useMutation(RestoreDocumentDocument, {
    refetchQueries: [
      {
        query: GetDeletedDocumentsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      'GetMyDocuments',
      'GetMyProjects',
    ],
  });
  const [restoreFolder] = useMutation(RestoreFolderDocument, {
    refetchQueries: [
      {
        query: GetDeletedFoldersDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      'GetMyFolders',
      'GetMyDocuments',
      'GetMyProjects',
    ],
  });
  const [restoreProject] = useMutation(RestoreProjectDocument, {
    refetchQueries: [
      {
        query: GetDeletedProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      'GetMyProjects',
    ],
  });
  const [restoreUploadDoc] = useMutation(RestoreUploadDocument, {
    refetchQueries: [
      {
        query: GetDeletedUploadsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
      'ProjectAttachments',
      'GetKanbanTickets',
      'GetKanbanTicket',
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
    refetchQueries: [
      {
        query: GetDeletedDocumentsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });

  const [hardDeleteFolder] = useMutation(HardDeleteFolderDocument, {
    refetchQueries: [
      {
        query: GetDeletedFoldersDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
  });

  const [hardDeleteProject] = useMutation(HardDeleteProjectDocument, {
    refetchQueries: [
      {
        query: GetDeletedProjectsDocument,
        variables: { workspaceId: workspaceId ?? '' },
      },
    ],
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

      toast.success(
        `${ITEM_TYPE_LABELS[type]} "${name}" restored successfully`,
      );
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

  const docs = React.useMemo(
    () => (docsData?.deletedDocuments ?? []) as TrashItem[],
    [docsData?.deletedDocuments],
  );
  const folders = React.useMemo(
    () => (foldersData?.deletedFolders ?? []) as TrashItem[],
    [foldersData?.deletedFolders],
  );
  const projects = React.useMemo(
    () => (projectsData?.deletedProjects ?? []) as TrashItem[],
    [projectsData?.deletedProjects],
  );
  const uploadsItems = React.useMemo(
    () => (uploadsData?.deletedUploads ?? []) as TrashItem[],
    [uploadsData?.deletedUploads],
  );

  const filteredUploadsByLocation = React.useMemo(() => {
    if (uploadLocationFilter === 'all') return uploadsItems;
    return uploadsItems.filter(
      (item) =>
        getTrashUploadLocationMeta(item.context).filter === uploadLocationFilter,
    );
  }, [uploadLocationFilter, uploadsItems]);

  const allItems: TrashItem[] = React.useMemo(() => {
    const merged: TrashItem[] = [
      ...docs.map((item) => ({ ...item, itemType: 'document' as const })),
      ...folders.map((item) => ({ ...item, itemType: 'folder' as const })),
      ...projects.map((item) => ({ ...item, itemType: 'project' as const })),
      ...uploadsItems.map((item) => ({ ...item, itemType: 'upload' as const })),
    ];
    return merged.sort((a, b) => {
      const timeA = a.deletedAt ? new Date(a.deletedAt).getTime() : 0;
      const timeB = b.deletedAt ? new Date(b.deletedAt).getTime() : 0;
      return timeB - timeA;
    });
  }, [docs, folders, projects, uploadsItems]);

  const filterItems = (items: TrashItem[]) => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      (item.name || item.filename || '').toLowerCase().includes(query),
    );
  };

  const renderTable = (
    items: TrashItem[],
    type: TrashItemType | 'all',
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

    if (items.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 px-4 text-center text-muted-foreground border-2 border-dashed rounded-lg bg-muted/20">
          <LogyMascot mood="happy" size={76} className="mb-3" />
          <p className="text-lg font-medium text-foreground">Trash is empty</p>
          <p className="text-sm max-w-md">
            Items you delete will show up here. Documents, folders, and projects
            for 7 days, and uploads for 3 days.
          </p>
        </div>
      );
    }

    const filtered = filterItems(items);

    if (filtered.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center text-muted-foreground border-2 border-dashed rounded-lg bg-muted/20">
          <Search className="h-8 w-8 text-muted-foreground/70" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-lg font-medium text-foreground">
              No matching items
            </p>
            <p className="text-sm wrap-anywhere">
              No items in Trash match &ldquo;{search.trim()}&rdquo;.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSearch('')}
          >
            Clear search
          </Button>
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
            {filtered.map((item) => {
              const rowType: TrashItemType =
                type === 'all' ? (item.itemType ?? 'document') : type;
              const displayName = item.name || item.filename || 'Item';

              return (
                <TableRow
                  key={`${rowType}-${item.id}`}
                  className="group transition-colors"
                >
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-3 min-w-0">
                      {rowType === 'document' && (
                        <FileText
                          className="h-4 w-4 text-blue-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {rowType === 'folder' && (
                        <FolderIcon
                          className="h-4 w-4 text-yellow-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {rowType === 'project' && (
                        <LayoutGrid
                          className="h-4 w-4 text-purple-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {rowType === 'upload' &&
                        (item.type === 'IMAGE' ? (
                          <ImageIcon
                            className="h-4 w-4 text-pink-500 shrink-0"
                            aria-hidden="true"
                          />
                        ) : item.type === 'VIDEO' ? (
                          <Film
                            className="h-4 w-4 text-red-500 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <FileIcon
                            className="h-4 w-4 text-muted-foreground shrink-0"
                            aria-hidden="true"
                          />
                        ))}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="truncate max-w-50 sm:max-w-md">
                            {displayName}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent
                          side="bottom"
                          sideOffset={6}
                          className="max-w-sm wrap-anywhere"
                        >
                          {displayName}
                        </TooltipContent>
                      </Tooltip>
                      {rowType === 'upload' && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-medium">
                            {getTrashUploadLocationMeta(item.context).label}
                          </Badge>
                          {typeof item.size === 'number' && (
                            <span className="hidden text-[11px] text-muted-foreground tabular-nums sm:inline">
                              {formatFileSize(item.size)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="text-sm">
                        {item.author?.name || item.user?.name || 'Unknown'}
                      </span>
                      <span className="text-xs text-muted-foreground wrap-anywhere">
                        {item.author?.email || item.user?.email}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums whitespace-nowrap">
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
                      {rowType === 'upload' && item.url && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Preview ${displayName}`}
                              className="hover:bg-primary/10 hover:text-primary transition-colors"
                              onClick={() =>
                                setPreviewUpload({
                                  id: item.id,
                                  upload: {
                                    id: item.id,
                                    url: item.url!,
                                    filename: item.filename || displayName,
                                    mimeType:
                                      item.mimeType ||
                                      'application/octet-stream',
                                    size: item.size ?? 0,
                                  },
                                })
                              }
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" sideOffset={6}>
                            <p>Preview</p>
                          </TooltipContent>
                        </Tooltip>
                      )}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            tabIndex={canPurgeTrash ? undefined : 0}
                            className={
                              canPurgeTrash
                                ? 'inline-flex'
                                : 'cursor-not-allowed inline-flex'
                            }
                          >
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={!canPurgeTrash}
                              className={`text-destructive hover:bg-destructive/10 hover:text-destructive transition-colors ${
                                canPurgeTrash ? '' : 'pointer-events-none'
                              }`}
                              onClick={() =>
                                setItemToDelete({
                                  id: item.id,
                                  name: displayName,
                                  type: rowType,
                                })
                              }
                              aria-label={`Permanently delete ${displayName}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          <p>
                            {canPurgeTrash
                              ? 'Permanently delete'
                              : 'Only workspace owners can permanently purge items from Trash.'}
                          </p>
                        </TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="hover:bg-primary/10 hover:text-primary transition-colors gap-2"
                            onClick={() =>
                              handleRestore(item.id, displayName, rowType)
                            }
                            aria-label={`Restore ${displayName}`}
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            <span className="hidden sm:inline">Restore</span>
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          <p>Restore</p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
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
    <div className="@container flex-1 w-full h-full overflow-y-auto relative">
      <div className="w-full max-w-7xl mx-auto space-y-6 p-4 sm:p-6 lg:p-8 lg:pt-6">
        <div className="flex flex-col gap-4 @4xl:flex-row @4xl:items-start @4xl:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-3xl font-bold tracking-tight">Trash Bin</h2>
            <p className="max-w-2xl text-muted-foreground">
              Manage recently deleted docs, folders, projects, and uploads. Items
              are permanently purged after their retention period.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 @4xl:shrink-0">
            <div
              role="group"
              aria-label="Trash actions"
              className="flex flex-wrap items-center gap-2"
            >
              <Badge
                variant="outline"
                className="px-3 py-1 font-medium bg-muted/50 tabular-nums whitespace-nowrap"
              >
                Retention:{' '}
                {activeTab === 'uploads'
                  ? '3 Days'
                  : activeTab === 'all'
                    ? '7 Days (3 Days uploads)'
                    : '7 Days'}
              </Badge>
              <div className="flex items-center gap-2 shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={canPurgeTrash ? undefined : 0}
                      className={
                        canPurgeTrash ? '' : 'cursor-not-allowed inline-flex'
                      }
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
                    <TooltipContent side="bottom" sideOffset={6}>
                      <p>Only workspace owners can empty the Trash Bin.</p>
                    </TooltipContent>
                  )}
                </Tooltip>
                {onClose && (
                  <>
                    <Separator
                      orientation="vertical"
                      decorative={false}
                      className="mx-1 h-4"
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={onClose}
                          aria-label="Close Trash Bin"
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Close Trash Bin
                      </TooltipContent>
                    </Tooltip>
                  </>
                )}
              </div>
            </div>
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
        <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
          <TabsTrigger
            value="all"
            className="flex-none items-center gap-1.5 px-3 py-1.5 whitespace-nowrap"
          >
            All
            <Badge
              variant="secondary"
              className={`ml-1 h-5 min-w-5 px-1 tabular-nums hover:bg-transparent ${
                allItems.length === 0 ? 'text-muted-foreground/60 bg-muted/60' : ''
              }`}
            >
              {allItems.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="documents"
            className="flex-none items-center gap-1.5 px-3 py-1.5 whitespace-nowrap"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Documents
            <Badge
              variant="secondary"
              className={`ml-1 h-5 min-w-5 px-1 tabular-nums hover:bg-transparent ${
                docs.length === 0 ? 'text-muted-foreground/60 bg-muted/60' : ''
              }`}
            >
              {docs.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="folders"
            className="flex-none items-center gap-1.5 px-3 py-1.5 whitespace-nowrap"
          >
            <FolderIcon className="h-4 w-4" aria-hidden="true" />
            Folders
            <Badge
              variant="secondary"
              className={`ml-1 h-5 min-w-5 px-1 tabular-nums hover:bg-transparent ${
                folders.length === 0 ? 'text-muted-foreground/60 bg-muted/60' : ''
              }`}
            >
              {folders.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="projects"
            className="flex-none items-center gap-1.5 px-3 py-1.5 whitespace-nowrap"
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            Projects
            <Badge
              variant="secondary"
              className={`ml-1 h-5 min-w-5 px-1 tabular-nums hover:bg-transparent ${
                projects.length === 0 ? 'text-muted-foreground/60 bg-muted/60' : ''
              }`}
            >
              {projects.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="uploads"
            className="flex-none items-center gap-1.5 px-3 py-1.5 whitespace-nowrap"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            Uploads
            <Badge
              variant="secondary"
              className={`ml-1 h-5 min-w-5 px-1 tabular-nums hover:bg-transparent ${
                uploadsItems.length === 0
                  ? 'text-muted-foreground/60 bg-muted/60'
                  : ''
              }`}
            >
              {uploadsItems.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="all"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(
            allItems,
            'all',
            docsLoading ||
              foldersLoading ||
              projectsLoading ||
              uploadsLoading ||
              permissionsLoading,
          )}
        </TabsContent>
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
          className="mt-0 space-y-4 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {uploadsItems.length > 0 && (
            <div
              role="group"
              aria-label="Filter trashed uploads by location"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  ['all', 'All'],
                  ['files', 'Files'],
                  ['tickets', 'Tickets'],
                  ['documents', 'Documents'],
                  ['board', 'Board'],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={uploadLocationFilter === id ? 'secondary' : 'ghost'}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setUploadLocationFilter(id)}
                >
                  {label}
                </Button>
              ))}
            </div>
          )}
          {renderTable(
            filteredUploadsByLocation,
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
            <AlertDialogDescription className="wrap-anywhere">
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
      <TicketAttachmentViewerModal
        attachments={previewUpload ? [previewUpload] : []}
        activeAttachmentId={previewUpload?.upload.id ?? null}
        onSelectAttachment={() => undefined}
        onClose={() => setPreviewUpload(null)}
        canDelete={canPurgeTrash}
        onRequestRemove={(uploadId, filename) => {
          setPreviewUpload(null);
          setItemToDelete({ id: uploadId, name: filename, type: 'upload' });
        }}
      />
      </div>
    </div>
  );
}
