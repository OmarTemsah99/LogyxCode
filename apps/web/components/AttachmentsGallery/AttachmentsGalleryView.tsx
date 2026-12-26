'use client';

import * as React from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { formatDistanceToNow } from 'date-fns';
import {
  Download,
  ExternalLink,
  Grid2x2,
  List,
  Loader2,
  Paperclip,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { AddWebLinkPopover } from '@/components/AddWebLinkPopover';
import { AttachmentTypeIcon } from '@/components/AttachmentPreviewContent';
import { DesktopAssetImage } from '@/components/DesktopAssetImage';
import {
  TicketAttachmentViewerModal,
  type ViewerAttachmentItem,
} from '@/components/KanbanBoard/TicketDialog/TicketAttachmentViewerModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import {
  ATTACHMENT_ACCEPT_ATTR,
  SUPPORTED_ATTACHMENTS_SUMMARY,
  createWebLinkFile,
  formatAttachmentDisplayName,
  formatFileSize,
  getAttachmentKind,
  isSupportedAttachmentFile,
} from '@/lib/attachment-types';
import { isExternalHttpUrl } from '@/lib/blob-url';
import {
  downloadAttachmentFile,
  openAttachmentExternal,
} from '@/lib/download-file';
import { uploadFile } from '@/lib/upload';
import { cn } from '@/lib/utils';
import {
  DeleteUploadDocument,
  ProjectAttachmentsDocument,
  RestoreUploadDocument,
  UploadContext,
} from '@/src/gql/graphql';

export interface AttachmentsGalleryViewProps {
  readonly projectId: string;
  readonly onClose?: () => void;
}

type SourceFilter = 'all' | 'files' | 'tickets' | 'documents' | 'board';
type TypeFilter = 'all' | 'image' | 'video' | 'pdf' | 'audio' | 'docs';
type ViewMode = 'grid' | 'list';

interface UploadSourceMeta {
  readonly label: string;
  readonly filter: Exclude<SourceFilter, 'all'>;
}

function getUploadSourceMeta(context: string | null | undefined): UploadSourceMeta {
  switch (context) {
    case UploadContext.TicketAttachment:
      return { label: 'Ticket', filter: 'tickets' };
    case UploadContext.EditorInline:
      return { label: 'Document', filter: 'documents' };
    case UploadContext.BoardImage:
      return { label: 'Board', filter: 'board' };
    default:
      return { label: 'File', filter: 'files' };
  }
}

function matchesTypeFilter(
  kind: ReturnType<typeof getAttachmentKind>,
  filter: TypeFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'docs') {
    return kind === 'html' || kind === 'text' || kind === 'link' || kind === 'other';
  }
  return kind === filter;
}

export function AttachmentsGalleryView({
  projectId,
  onClose,
}: AttachmentsGalleryViewProps): React.ReactElement {
  const apolloClient = useApolloClient();
  const { canEditContent } = useWorkspacePermissions();
  const uploadInputRef = React.useRef<HTMLInputElement>(null);

  const [search, setSearch] = React.useState('');
  const [sourceFilter, setSourceFilter] = React.useState<SourceFilter>('all');
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>('all');
  const [viewMode, setViewMode] = React.useState<ViewMode>('grid');
  const [isUploading, setIsUploading] = React.useState(false);
  const [viewingUploadId, setViewingUploadId] = React.useState<string | null>(
    null,
  );

  const { data, loading, refetch } = useQuery(ProjectAttachmentsDocument, {
    variables: { projectId },
    skip: !projectId,
    fetchPolicy: 'cache-and-network',
  });

  const [deleteUpload] = useMutation(DeleteUploadDocument, {
    refetchQueries: [
      'ProjectAttachments',
      'GetKanbanTickets',
      'GetKanbanTicket',
      'GetDeletedUploads',
    ],
  });

  const [restoreUpload] = useMutation(RestoreUploadDocument, {
    refetchQueries: [
      'ProjectAttachments',
      'GetKanbanTickets',
      'GetKanbanTicket',
      'GetDeletedUploads',
    ],
  });

  const attachments = React.useMemo(
    () =>
      (data?.projectAttachments ?? []).filter(
        (item) => item.context !== UploadContext.UserAvatar,
      ),
    [data?.projectAttachments],
  );

  const sourceCounts = React.useMemo(() => {
    const counts = { all: attachments.length, files: 0, tickets: 0, documents: 0, board: 0 };
    for (const item of attachments) {
      const meta = getUploadSourceMeta(item.context);
      counts[meta.filter] += 1;
    }
    return counts;
  }, [attachments]);

  const totalBytes = React.useMemo(
    () => attachments.reduce((sum, item) => sum + (item.size ?? 0), 0),
    [attachments],
  );

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return attachments.filter((item) => {
      const sourceMeta = getUploadSourceMeta(item.context);
      if (sourceFilter !== 'all' && sourceMeta.filter !== sourceFilter) {
        return false;
      }
      const kind = getAttachmentKind(item.mimeType, item.filename);
      if (!matchesTypeFilter(kind, typeFilter)) {
        return false;
      }
      if (!query) return true;
      const displayName = formatAttachmentDisplayName(item.filename, kind).toLowerCase();
      return (
        displayName.includes(query) ||
        item.filename.toLowerCase().includes(query) ||
        item.mimeType.toLowerCase().includes(query) ||
        sourceMeta.label.toLowerCase().includes(query)
      );
    });
  }, [attachments, search, sourceFilter, typeFilter]);

  const viewerItems = React.useMemo<ViewerAttachmentItem[]>(
    () =>
      filtered.map((item) => ({
        id: item.id,
        upload: {
          id: item.id,
          url: item.url,
          filename: item.filename,
          mimeType: item.mimeType,
          size: item.size,
        },
      })),
    [filtered],
  );

  const handleMoveToTrash = React.useCallback(
    async (uploadId: string, displayName: string) => {
      try {
        await deleteUpload({ variables: { id: uploadId } });
        if (viewingUploadId === uploadId) {
          setViewingUploadId(null);
        }
        toast.success(`"${displayName}" moved to Trash`, {
          action: {
            label: 'Undo',
            onClick: () => {
              void restoreUpload({ variables: { id: uploadId } }).catch(() => {
                toast.error('Failed to restore attachment');
              });
            },
          },
        });
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Failed to move attachment to Trash',
        );
      }
    },
    [deleteUpload, restoreUpload, viewingUploadId],
  );

  const handleUploadFiles = async (files: File[]) => {
    if (!projectId || files.length === 0) return;
    const validFiles = files.filter(isSupportedAttachmentFile);
    if (validFiles.length === 0) {
      toast.error(
        `Unsupported file type. Supported: ${SUPPORTED_ATTACHMENTS_SUMMARY}.`,
      );
      return;
    }
    setIsUploading(true);
    const toastId = toast.loading('Uploading attachments…');
    try {
      await Promise.all(
        validFiles.map((file) =>
          uploadFile(apolloClient, file, UploadContext.DocumentAttachment, {
            projectId,
          }),
        ),
      );
      await refetch();
      toast.success(`Uploaded ${validFiles.length} file(s)`, { id: toastId });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to upload files',
        { id: toastId },
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddWebLink = async (url: string, title?: string) => {
    const { file } = createWebLinkFile(url, title);
    await handleUploadFiles([file]);
  };

  return (
    <div className="@container flex-1 w-full h-full overflow-y-auto relative bg-background">
      <div className="w-full max-w-7xl mx-auto space-y-6 p-4 sm:p-6 lg:p-8 lg:pt-6">
        <div className="flex flex-col gap-4 @3xl:flex-row @3xl:items-start @3xl:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-3xl font-bold tracking-tight text-foreground">
                Attachments
              </h2>
              <Badge
                variant="secondary"
                className="font-mono text-xs tabular-nums"
              >
                {attachments.length} · {formatFileSize(totalBytes)}
              </Badge>
            </div>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Browse files, ticket uploads, document images, and board assets for
              this project without cluttering the sidebar file tree.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 @3xl:shrink-0">
            <div
              role="group"
              aria-label="Attachment gallery actions"
              className="flex flex-wrap items-center gap-1.5"
            >
              {canEditContent && (
                <>
                  <input
                    ref={uploadInputRef}
                    type="file"
                    multiple
                    accept={ATTACHMENT_ACCEPT_ATTR}
                    className="hidden"
                    onChange={(e) => {
                      const files = e.target.files ? Array.from(e.target.files) : [];
                      e.target.value = '';
                      void handleUploadFiles(files);
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="solid"
                    disabled={isUploading}
                    onClick={() => uploadInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    {isUploading ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="size-3.5" aria-hidden="true" />
                    )}
                    <span>Upload File</span>
                  </Button>
                  <AddWebLinkPopover
                    variant="icon"
                    tooltip="Add Web Link"
                    disabled={isUploading}
                    onAddLink={handleAddWebLink}
                    triggerClassName="size-8 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground"
                  />
                  <Separator
                    orientation="vertical"
                    decorative={false}
                    className="mx-1 h-4"
                  />
                </>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    onClick={() => setViewMode('grid')}
                  >
                    <Grid2x2 className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Grid view
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                  >
                    <List className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  List view
                </TooltipContent>
              </Tooltip>
            </div>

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
                      aria-label="Close Attachments"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Close Attachments
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={sourceFilter}
            onValueChange={(next) => setSourceFilter(next as SourceFilter)}
          >
            <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
              {(
                [
                  ['all', 'All', sourceCounts.all],
                  ['files', 'Files', sourceCounts.files],
                  ['tickets', 'Tickets', sourceCounts.tickets],
                  ['documents', 'Documents', sourceCounts.documents],
                  ['board', 'Board', sourceCounts.board],
                ] as const
              ).map(([id, label, count]) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="flex-none items-center gap-1.5 px-3 py-1.5 whitespace-nowrap"
                >
                  <span>{label}</span>
                  <Badge
                    variant="secondary"
                    className={cn(
                      'h-5 min-w-5 px-1 tabular-nums',
                      count === 0 && 'text-muted-foreground/60 bg-muted/60',
                    )}
                  >
                    {count}
                  </Badge>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1 sm:flex-none">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                placeholder="Search attachments..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search attachments"
                className="h-9 pl-9"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by file type"
              className="flex flex-wrap items-center gap-1"
            >
              {(
                [
                  ['all', 'All Types'],
                  ['image', 'Images'],
                  ['video', 'Videos'],
                  ['pdf', 'PDFs'],
                  ['audio', 'Audio'],
                  ['docs', 'Docs & Links'],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={typeFilter === id ? 'secondary' : 'ghost'}
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setTypeFilter(id)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" aria-hidden="true" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-muted/20 px-6 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-3.5">
              <Paperclip className="size-6 text-primary" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                {attachments.length === 0
                  ? 'No attachments yet'
                  : 'No matching attachments'}
              </h3>
              <p className="max-w-md text-sm text-muted-foreground">
                {attachments.length === 0
                  ? 'Files uploaded to the project, Kanban tickets, documents, or Thoughts Board will appear here.'
                  : 'Try adjusting your search or source/type filters.'}
              </p>
            </div>
            {attachments.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setSourceFilter('all');
                  setTypeFilter('all');
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((item) => {
              const kind = getAttachmentKind(item.mimeType, item.filename);
              const displayName = formatAttachmentDisplayName(item.filename, kind);
              const sourceMeta = getUploadSourceMeta(item.context);
              const showExternal = isExternalHttpUrl(item.url);

              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/40"
                >
                  <button
                    type="button"
                    aria-label={`Preview ${displayName}`}
                    onClick={() => setViewingUploadId(item.id)}
                    className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-border bg-muted/30 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring cursor-pointer"
                  >
                    {kind === 'image' ? (
                      <DesktopAssetImage
                        src={item.url}
                        mimeType={item.mimeType}
                        alt={displayName}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        fallback={
                          <AttachmentTypeIcon
                            kind={kind}
                            className="size-8 text-muted-foreground"
                          />
                        }
                      />
                    ) : (
                      <AttachmentTypeIcon
                        kind={kind}
                        className="size-10 text-primary/80"
                      />
                    )}
                    <Badge
                      variant="secondary"
                      className="absolute top-2 left-2 bg-background/85 text-[10px] font-medium backdrop-blur-sm"
                    >
                      {sourceMeta.label}
                    </Badge>
                  </button>

                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {displayName}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                        <span>
                          {kind === 'link'
                            ? 'Web link'
                            : formatFileSize(item.size)}
                        </span>
                        {item.createdAt && (
                          <>
                            <span aria-hidden="true">•</span>
                            <span className="truncate">
                              {formatDistanceToNow(new Date(item.createdAt), {
                                addSuffix: true,
                              })}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="mt-auto flex items-center justify-end gap-1 pt-1">
                      {showExternal && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Open ${displayName}`}
                              onClick={() => void openAttachmentExternal(item.url)}
                            >
                              <ExternalLink className="size-3.5" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" sideOffset={6}>
                            Open external
                          </TooltipContent>
                        </Tooltip>
                      )}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Download ${displayName}`}
                            onClick={() =>
                              void downloadAttachmentFile({
                                url: item.url,
                                filename: item.filename,
                                mimeType: item.mimeType,
                              })
                            }
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          Download
                        </TooltipContent>
                      </Tooltip>
                      {canEditContent && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Move ${displayName} to Trash`}
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                void handleMoveToTrash(item.id, displayName)
                              }
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" sideOffset={6}>
                            Move to Trash
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {filtered.map((item) => {
              const kind = getAttachmentKind(item.mimeType, item.filename);
              const displayName = formatAttachmentDisplayName(item.filename, kind);
              const sourceMeta = getUploadSourceMeta(item.context);
              const showExternal = isExternalHttpUrl(item.url);

              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/30"
                >
                  <button
                    type="button"
                    onClick={() => setViewingUploadId(item.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md cursor-pointer"
                  >
                    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30">
                      {kind === 'image' ? (
                        <DesktopAssetImage
                          src={item.url}
                          mimeType={item.mimeType}
                          alt={displayName}
                          className="h-full w-full object-cover"
                          fallback={
                            <AttachmentTypeIcon
                              kind={kind}
                              className="size-4 text-primary"
                            />
                          }
                        />
                      ) : (
                        <AttachmentTypeIcon
                          kind={kind}
                          className="size-4 text-primary"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {displayName}
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {item.mimeType}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {sourceMeta.label}
                    </Badge>
                    <span className="hidden w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums sm:inline">
                      {kind === 'link' ? 'Link' : formatFileSize(item.size)}
                    </span>
                    {item.createdAt && (
                      <span className="hidden w-28 shrink-0 text-right text-xs text-muted-foreground tabular-nums md:inline">
                        {formatDistanceToNow(new Date(item.createdAt), {
                          addSuffix: true,
                        })}
                      </span>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {showExternal && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Open ${displayName}`}
                            onClick={() => void openAttachmentExternal(item.url)}
                          >
                            <ExternalLink className="size-3.5" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          Open external
                        </TooltipContent>
                      </Tooltip>
                    )}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Download ${displayName}`}
                          onClick={() =>
                            void downloadAttachmentFile({
                              url: item.url,
                              filename: item.filename,
                              mimeType: item.mimeType,
                            })
                          }
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Download
                      </TooltipContent>
                    </Tooltip>
                    {canEditContent && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${displayName} to Trash`}
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              void handleMoveToTrash(item.id, displayName)
                            }
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={6}>
                          Move to Trash
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <TicketAttachmentViewerModal
        attachments={viewerItems}
        activeAttachmentId={viewingUploadId}
        onSelectAttachment={setViewingUploadId}
        onClose={() => setViewingUploadId(null)}
        canDelete={canEditContent}
        onRequestRemove={(uploadId, filename) => {
          void handleMoveToTrash(uploadId, filename);
        }}
      />
    </div>
  );
}
