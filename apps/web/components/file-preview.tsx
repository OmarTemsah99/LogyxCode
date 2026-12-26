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
import { toast } from 'sonner';
import {
  AttachmentPreviewContent,
  AttachmentTypeIcon,
} from '@/components/AttachmentPreviewContent';
import {
  formatAttachmentDisplayName,
  formatFileSize,
  getAttachmentKind,
} from '@/lib/attachment-types';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';

export { formatFileSize };

interface FilePreviewProps {
  attachmentId: string;
  projectId: string;
  onClose: () => void;
  onRename?: (id: string, name: string) => void;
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

  const kind = getAttachmentKind(mimeType, filename);
  const displayName = formatAttachmentDisplayName(filename, kind);

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-background overflow-hidden relative w-full">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-border bg-background/50 backdrop-blur-sm z-10 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="p-1.5 bg-primary/10 rounded-md shrink-0">
            <AttachmentTypeIcon kind={kind} className="size-4 text-primary" />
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
              <h2 className="text-sm font-semibold truncate">{displayName}</h2>
            )}
            <p className="text-xs text-muted-foreground tabular-nums truncate">
              {formatFileSize(size)} • {kind === 'link' ? 'Web link' : mimeType}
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
      <div className="flex-1 flex items-center justify-center p-6 overflow-auto min-h-0 bg-muted/30">
        <AttachmentPreviewContent
          url={url}
          filename={filename}
          mimeType={mimeType}
          size={size}
          onDownload={() => void handleDownload()}
          variant="pane"
        />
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
