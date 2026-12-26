'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  ProjectAttachmentsDocument,
  DeleteUploadDocument,
  UpdateUploadDocument,
} from '@/src/gql/graphql';
import {
  AlertCircle,
  Check,
  Download,
  File,
  ImageIcon,
  ImageOff,
  Video,
  VideoOff,
  X,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import Image from 'next/image';
import { toast } from 'sonner';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';

interface FilePreviewProps {
  attachmentId: string;
  projectId: string;
  onClose: () => void;
  onRename?: (id: string, name: string) => void;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return `0\u00A0B`;
  if (bytes < 1024) return `${Math.round(bytes)}\u00A0B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1)}\u00A0KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)}\u00A0MB`;
  return `${(mb / 1024).toFixed(2)}\u00A0GB`;
}

function getStemEndIndex(filename: string): number {
  const dotIndex = filename.lastIndexOf('.');
  return dotIndex > 0 ? dotIndex : filename.length;
}

export const FilePreview: React.FC<FilePreviewProps> = ({
  attachmentId,
  projectId,
  onClose,
  onRename,
}) => {
  const { data, loading } = useQuery(ProjectAttachmentsDocument, {
    variables: { projectId },
    skip: !projectId,
  });

  const [deleteUpload, { loading: isDeleting }] = useMutation(
    DeleteUploadDocument,
    {
      refetchQueries: [
        { query: ProjectAttachmentsDocument, variables: { projectId } },
      ],
    },
  );

  const [updateUpload, { loading: isRenamingSaving }] = useMutation(
    UpdateUploadDocument,
    {
      refetchQueries: [
        { query: ProjectAttachmentsDocument, variables: { projectId } },
      ],
    },
  );

  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const pendingInlineRenameRef = useRef(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const initialRenameValueRef = useRef('');

  const attachment = data?.projectAttachments?.find(
    (a) => a.id === attachmentId,
  );
  const attachmentUrl = attachment?.url;

  const setActiveAttachmentId = useActiveDocumentStore(
    (s) => s.setActiveAttachmentId,
  );

  useEffect(() => {
    setActiveAttachmentId(attachmentId);
    return () => setActiveAttachmentId(null);
  }, [attachmentId, setActiveAttachmentId]);

  useEffect(() => {
    setIsRenaming(false);
    setConfirmDeleteOpen(false);
    setMediaError(false);
  }, [attachmentId, attachmentUrl]);

  useEffect(() => {
    if (!isRenaming) return;
    const input = renameInputRef.current;
    if (!input) return;
    input.focus();
    const initial = initialRenameValueRef.current;
    input.setSelectionRange(0, getStemEndIndex(initial));
  }, [isRenaming]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 h-full min-h-0 bg-background text-muted-foreground w-full">
        Loading preview…
      </div>
    );
  }

  if (!attachment) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 h-full min-h-0 bg-background text-center w-full">
        <div className="p-4 rounded-full bg-muted">
          <AlertCircle className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Attachment not found
          </h2>
          <p className="text-sm text-muted-foreground">
            This file may have been deleted or moved.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    );
  }

  const { filename, url, mimeType, size } = attachment;

  const handleDownload = async () => {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Download failed with status ${response.status}`);
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  const handleConfirmDelete = async () => {
    try {
      await deleteUpload({ variables: { id: attachmentId } });
      setConfirmDeleteOpen(false);
      toast.success('Attachment deleted');
      onClose();
    } catch (err) {
      console.error('Failed to delete attachment:', err);
      toast.error('Failed to delete attachment');
    }
  };

  const handleStartRename = () => {
    if (onRename) {
      onRename(attachmentId, filename);
      return;
    }
    initialRenameValueRef.current = filename;
    setDraftName(filename);
    pendingInlineRenameRef.current = true;
    setIsRenaming(true);
  };

  const handleCancelRename = () => {
    setDraftName(filename);
    setIsRenaming(false);
  };

  const handleSubmitRename = async () => {
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === filename) {
      handleCancelRename();
      return;
    }
    try {
      await updateUpload({
        variables: { input: { id: attachmentId, filename: trimmed } },
      });
      setIsRenaming(false);
      toast.success('Attachment renamed');
    } catch (err) {
      console.error('Failed to rename attachment:', err);
      toast.error('Failed to rename attachment');
    }
  };

  const isImage = mimeType.startsWith('image/');
  const isVideo = mimeType.startsWith('video/');

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-background overflow-hidden relative w-full">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-border bg-background/50 backdrop-blur-sm z-10 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="p-1.5 bg-primary/10 rounded-md shrink-0">
            {isImage ? (
              <ImageIcon size={16} className="text-primary" aria-hidden="true" />
            ) : isVideo ? (
              <Video size={16} className="text-primary" aria-hidden="true" />
            ) : (
              <File size={16} className="text-primary" aria-hidden="true" />
            )}
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            {isRenaming ? (
              <div className="flex items-center gap-1 min-w-0">
                <Input
                  ref={renameInputRef}
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSubmitRename();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      handleCancelRename();
                    }
                  }}
                  disabled={isRenamingSaving}
                  aria-label="Rename attachment"
                  autoComplete="off"
                  className="h-7 text-sm font-semibold max-w-xs"
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isRenamingSaving}
                      onClick={() => void handleSubmitRename()}
                      aria-label="Save name"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Save name
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isRenamingSaving}
                      onClick={handleCancelRename}
                      aria-label="Cancel rename"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Cancel rename
                  </TooltipContent>
                </Tooltip>
              </div>
            ) : (
              <h2 className="text-sm font-semibold truncate">{filename}</h2>
            )}
            <p className="text-xs text-muted-foreground tabular-nums truncate">
              {formatFileSize(size)} • {mimeType}
            </p>
          </div>
        </div>

        <div
          role="toolbar"
          aria-label="File actions"
          className="flex items-center gap-1 shrink-0"
        >
          <div
            role="group"
            aria-label="Attachment actions"
            className="flex items-center gap-1"
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  onClick={() => void handleDownload()}
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Download"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Download
              </TooltipContent>
            </Tooltip>

            <DropdownMenu>
              <Tooltip>
                <DropdownMenuTrigger asChild>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="More actions"
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                </DropdownMenuTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  More actions
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent
                align="end"
                className="w-44"
                onCloseAutoFocus={(e) => {
                  if (pendingInlineRenameRef.current) {
                    e.preventDefault();
                    pendingInlineRenameRef.current = false;
                    renameInputRef.current?.focus();
                  }
                }}
              >
                <DropdownMenuItem onSelect={handleStartRename}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <Separator
            orientation="vertical"
            decorative={false}
            className="mx-1 h-4"
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                onClick={onClose}
                variant="ghost"
                size="icon-sm"
                aria-label="Close preview"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Close preview
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Preview Area */}
      <div className="flex-1 flex items-center justify-center p-8 overflow-auto min-h-0 bg-muted/30">
        {isImage && !mediaError ? (
          <div className="relative max-w-full max-h-full rounded-lg overflow-hidden border border-border bg-background shadow-lg">
            <Image
              src={url}
              alt={filename}
              width={1200}
              height={800}
              className="object-contain w-auto h-auto max-h-[80vh] max-w-full"
              unoptimized
              onError={() => setMediaError(true)}
            />
          </div>
        ) : isVideo && !mediaError ? (
          <div className="relative max-w-full max-h-full rounded-lg overflow-hidden shadow-lg border border-border bg-obsidian">
            <video
              src={url}
              controls
              className="max-h-[80vh] max-w-full outline-none"
              onError={() => setMediaError(true)}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center max-w-sm w-full p-12 rounded-2xl bg-background border border-border shadow-lg text-center gap-6">
            <div className="p-6 bg-primary/5 rounded-full">
              {mediaError && isImage ? (
                <ImageOff size={64} className="text-primary opacity-80" aria-hidden="true" />
              ) : mediaError && isVideo ? (
                <VideoOff size={64} className="text-primary opacity-80" aria-hidden="true" />
              ) : (
                <File size={64} className="text-primary opacity-80" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-lg text-foreground">
                File Preview Unavailable
              </h3>
              <p className="text-sm text-muted-foreground px-4">
                {mediaError
                  ? 'This preview failed to load or its link expired. Download it to view.'
                  : 'This file type cannot be previewed. Download it to view.'}
              </p>
            </div>
            <Button
              type="button"
              onClick={() => void handleDownload()}
              className="w-full"
            >
              Download File
            </Button>
          </div>
        )}
      </div>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete attachment?</AlertDialogTitle>
            <AlertDialogDescription className="wrap-anywhere">
              Move “{filename}” to the Trash Bin? You can restore it before
              retention expires.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
