'use client';

import React, { useEffect } from 'react';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  ProjectAttachmentsDocument,
  DeleteUploadDocument,
} from '@/src/gql/graphql';
import {
  Download,
  File,
  ImageIcon,
  Video,
  X,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Image from 'next/image';
import { toast } from 'sonner';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';

interface FilePreviewProps {
  attachmentId: string;
  projectId: string;
  onClose: () => void;
  onRename?: (id: string, name: string) => void;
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

  const [deleteUpload] = useMutation(DeleteUploadDocument, {
    refetchQueries: [
      { query: ProjectAttachmentsDocument, variables: { projectId } },
    ],
  });

  const attachment = data?.projectAttachments?.find(
    (a) => a.id === attachmentId,
  );

  const setActiveAttachmentId = useActiveDocumentStore(
    (s) => s.setActiveAttachmentId,
  );

  useEffect(() => {
    setActiveAttachmentId(attachmentId);
    return () => setActiveAttachmentId(null);
  }, [attachmentId, setActiveAttachmentId]);

  if (loading || (!attachment && projectId)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 h-full min-h-0 bg-background text-muted-foreground w-full">
        Loading preview...
      </div>
    );
  }

  if (!attachment) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 h-full min-h-0 bg-background text-muted-foreground w-full">
        Attachment not found.
      </div>
    );
  }

  const { filename, url, mimeType, size } = attachment;

  const handleDownload = () => {
    window.open(url, '_blank');
  };

  const handleDelete = async () => {
    try {
      await deleteUpload({ variables: { id: attachmentId } });
      toast.success('Attachment deleted');
      onClose();
    } catch (err) {
      console.error('Failed to delete attachment:', err);
      toast.error('Failed to delete attachment');
    }
  };

  const handleRename = () => {
    if (onRename) {
      onRename(attachmentId, filename);
    }
  };

  const isImage = mimeType.startsWith('image/');
  const isVideo = mimeType.startsWith('video/');

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-background overflow-hidden relative w-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-background/50 backdrop-blur-sm z-10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 bg-primary/10 rounded-md shrink-0">
            {isImage ? (
              <ImageIcon size={16} className="text-primary" />
            ) : isVideo ? (
              <Video size={16} className="text-primary" />
            ) : (
              <File size={16} className="text-primary" />
            )}
          </div>
          <div className="flex flex-col min-w-0">
            <h2 className="text-sm font-semibold truncate" title={filename}>
              {filename}
            </h2>
            <p className="text-xs text-muted-foreground">
              {(size / 1024 / 1024).toFixed(2)} MB • {mimeType}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            onClick={handleDownload}
            variant="ghost"
            size="icon-sm"
            title="Download"
            aria-label="Download"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Actions"
                aria-label="Actions"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleRename}>
                <Pencil className="h-4 w-4 mr-2" aria-hidden="true" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownload}>
                <Download className="h-4 w-4 mr-2" aria-hidden="true" />
                Download
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={handleDelete}>
                <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            onClick={onClose}
            variant="ghost"
            size="icon-sm"
            title="Close preview"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Preview Area */}
      <div className="flex-1 flex items-center justify-center p-8 overflow-auto min-h-0 bg-muted/30">
        {isImage ? (
          <div className="relative max-w-full max-h-full rounded-lg overflow-hidden border border-border bg-background shadow-lg group">
            <Image
              src={url}
              alt={filename}
              width={1200}
              height={800}
              className="object-contain w-auto h-auto max-h-[80vh] max-w-full transition-transform duration-300 group-hover:scale-[1.02]"
              unoptimized
            />
          </div>
        ) : isVideo ? (
          <div className="relative max-w-full max-h-full rounded-lg overflow-hidden shadow-lg border border-border bg-black">
            <video
              src={url}
              controls
              className="max-h-[80vh] max-w-full outline-none"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center max-w-sm w-full p-12 rounded-2xl bg-background border border-border shadow-lg text-center gap-6">
            <div className="p-6 bg-primary/5 rounded-full">
              <File size={64} className="text-primary opacity-80" />
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-lg text-foreground">
                File Preview Unavailable
              </h3>
              <p className="text-sm text-muted-foreground px-4">
                This file type cannot be previewed. Download it to view.
              </p>
            </div>
            <Button onClick={handleDownload} className="w-full">
              Download File
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
