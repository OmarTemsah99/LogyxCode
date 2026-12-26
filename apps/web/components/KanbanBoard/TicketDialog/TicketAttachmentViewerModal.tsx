'use client';

import * as React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import {
  AttachmentPreviewContent,
  AttachmentTypeIcon,
} from '@/components/AttachmentPreviewContent';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  formatAttachmentDisplayName,
  formatFileSize,
  getAttachmentKind,
} from '@/lib/attachment-types';
import { DesktopAssetImage } from '@/components/DesktopAssetImage';
import { isExternalHttpUrl } from '@/lib/blob-url';
import {
  downloadAttachmentFile,
  openAttachmentExternal,
} from '@/lib/download-file';
import { cn } from '@/lib/utils';
import { isImageMime } from './ticket-dialog.types';

export interface ViewerAttachmentItem {
  readonly id: string;
  readonly upload: {
    readonly id: string;
    readonly url: string;
    readonly filename: string;
    readonly mimeType: string;
    readonly size: number;
  };
}

export interface TicketAttachmentViewerModalProps {
  readonly attachments: readonly ViewerAttachmentItem[];
  readonly activeAttachmentId: string | null;
  readonly onSelectAttachment: (uploadId: string) => void;
  readonly onClose: () => void;
  readonly canDelete?: boolean;
  readonly onRequestRemove?: (uploadId: string, filename: string) => void;
}

export function TicketAttachmentViewerModal({
  attachments,
  activeAttachmentId,
  onSelectAttachment,
  onClose,
  canDelete = false,
  onRequestRemove,
}: TicketAttachmentViewerModalProps): React.ReactElement {
  const activeIndex = React.useMemo(() => {
    if (!activeAttachmentId) return -1;
    return attachments.findIndex((att) => att.upload.id === activeAttachmentId);
  }, [attachments, activeAttachmentId]);

  const activeItem = activeIndex >= 0 ? attachments[activeIndex] : null;
  const activeUpload = activeItem?.upload ?? null;
  const hasGallery = attachments.length > 1;
  const isOpen = Boolean(activeUpload);

  const goToRelative = React.useCallback(
    (delta: number) => {
      if (attachments.length <= 1 || activeIndex < 0) return;
      const nextIndex =
        (activeIndex + delta + attachments.length) % attachments.length;
      const nextUploadId = attachments[nextIndex]?.upload.id;
      if (nextUploadId) {
        onSelectAttachment(nextUploadId);
      }
    },
    [activeIndex, attachments, onSelectAttachment],
  );

  React.useEffect(() => {
    if (!isOpen || !hasGallery) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToRelative(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToRelative(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToRelative, hasGallery, isOpen]);

  const activeKind = activeUpload
    ? getAttachmentKind(activeUpload.mimeType, activeUpload.filename)
    : 'other';
  const displayName = activeUpload
    ? formatAttachmentDisplayName(activeUpload.filename, activeKind)
    : 'Attachment Preview';
  const showExternalOpen = activeUpload
    ? isExternalHttpUrl(activeUpload.url)
    : false;

  const handleDownload = React.useCallback(() => {
    if (!activeUpload) return;
    void downloadAttachmentFile({
      url: activeUpload.url,
      filename: activeUpload.filename,
      mimeType: activeUpload.mimeType,
    });
  }, [activeUpload]);

  const handleOpenExternal = React.useCallback(() => {
    if (!activeUpload) return;
    void openAttachmentExternal(activeUpload.url);
  }, [activeUpload]);

  return (
    <Dialog open={isOpen} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-border bg-background p-0 sm:max-w-5xl">
        <DialogHeader className="flex flex-row items-center justify-between gap-3 border-b border-border bg-card/60 px-4 py-3 pr-12">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10">
              <AttachmentTypeIcon
                kind={activeKind}
                className="size-4 text-primary"
              />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-sm font-semibold text-foreground">
                {displayName}
              </DialogTitle>
              {activeUpload && (
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                  <span>
                    {activeKind === 'link'
                      ? 'Web link'
                      : formatFileSize(activeUpload.size)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="truncate font-mono text-[10px]">
                    {activeUpload.mimeType}
                  </span>
                  {hasGallery && (
                    <>
                      <span aria-hidden="true">•</span>
                      <Badge
                        variant="secondary"
                        className="h-4 px-1.5 text-[10px] font-medium tabular-nums"
                      >
                        {activeIndex + 1} / {attachments.length}
                      </Badge>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {activeUpload && (
            <div className="flex shrink-0 items-center gap-1">
              <div role="group" aria-label="Attachment navigation and actions" className="flex items-center gap-1">
                {hasGallery && (
                  <>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Previous attachment"
                          onClick={() => goToRelative(-1)}
                        >
                          <ChevronLeft className="size-4" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Previous (←)
                      </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Next attachment"
                          onClick={() => goToRelative(1)}
                        >
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        Next (→)
                      </TooltipContent>
                    </Tooltip>
                    <Separator
                      orientation="vertical"
                      decorative={false}
                      className="mx-1 h-4"
                    />
                  </>
                )}

                {showExternalOpen && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs"
                    onClick={handleOpenExternal}
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    Open
                  </Button>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  onClick={handleDownload}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Download
                </Button>

                {canDelete && onRequestRemove && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove attachment"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          onRequestRemove(activeUpload.id, displayName)
                        }
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      Remove attachment
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          )}
        </DialogHeader>

        <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-auto bg-background p-4">
          {activeUpload && (
            <AttachmentPreviewContent
              url={activeUpload.url}
              filename={activeUpload.filename}
              mimeType={activeUpload.mimeType}
              size={activeUpload.size}
              variant="dialog"
              onDownload={handleDownload}
              onOpenExternal={showExternalOpen ? handleOpenExternal : undefined}
            />
          )}
        </div>

        {hasGallery && (
          <div
            className="flex shrink-0 items-center gap-2 overflow-x-auto border-t border-border bg-card/40 px-4 py-2.5"
            role="tablist"
            aria-label="Ticket attachments"
          >
            {attachments.map((att) => {
              const isSelected = att.upload.id === activeUpload?.id;
              const kind = getAttachmentKind(
                att.upload.mimeType,
                att.upload.filename,
              );
              const label = formatAttachmentDisplayName(
                att.upload.filename,
                kind,
              );
              return (
                <button
                  key={att.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectAttachment(att.upload.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-md border px-2 py-1 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  {isImageMime(att.upload.mimeType) ? (
                    <DesktopAssetImage
                      src={att.upload.url}
                      mimeType={att.upload.mimeType}
                      alt={label}
                      className="size-6 rounded object-cover"
                    />
                  ) : (
                    <AttachmentTypeIcon
                      kind={kind}
                      className="size-3.5 shrink-0 text-primary"
                    />
                  )}
                  <span className="max-w-32 truncate font-medium">{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
