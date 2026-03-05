'use client';

import React, { useRef, useState } from 'react';
import { useQuery, useMutation, useApolloClient } from '@apollo/client/react';
import { ApolloClient } from '@apollo/client';
import Image from 'next/image';
import {
  DocumentAttachmentsDocument,
  DeleteUploadDocument,
  UploadContext,
} from '@/src/gql/graphql';
import { uploadFile } from '@/lib/upload';
import { Button } from './ui/button';
import {
  FileIcon,
  ImageIcon,
  VideoIcon,
  Trash2Icon,
  PaperclipIcon,
  Loader2Icon,
  DownloadIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface AttachmentsPanelProps {
  documentId: string;
  projectId?: string;
  className?: string;
}

function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export const AttachmentsPanel: React.FC<AttachmentsPanelProps> = ({
  documentId,
  projectId,
  className,
}) => {
  const apolloClient = useApolloClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const { data, loading, refetch } = useQuery(DocumentAttachmentsDocument, {
    variables: { documentId },
    skip: !documentId,
  });

  const [deleteUpload] = useMutation(DeleteUploadDocument);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      await uploadFile(
        apolloClient as ApolloClient,
        file,
        UploadContext.DocumentAttachment,
        { documentId, projectId },
      );
      toast.success('File attached');
      refetch();
    } catch (error) {
      console.error('Upload failed:', error);
      toast.error((error as Error).message || 'Upload failed');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteUpload({ variables: { id } });
      toast.success('Attachment removed');
      refetch();
    } catch (error) {
      console.error('Delete failed:', error);
      toast.error('Failed to delete attachment');
    }
  };

  const attachments = data?.documentAttachments || [];

  return (
    <div className={cn('flex flex-col gap-4 p-4', className)}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <PaperclipIcon className="h-4 w-4" />
          Attachments
        </h3>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="h-8 gap-2 px-3 text-xs"
        >
          {isUploading ? (
            <Loader2Icon className="h-3 w-3 animate-spin" />
          ) : (
            <PaperclipIcon className="h-3 w-3" />
          )}
          Attach file
        </Button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>

      <div className="space-y-2">
        {loading && attachments.length === 0 && (
          <div className="py-4 text-center text-xs text-slate-500 italic">
            Loading attachments...
          </div>
        )}
        {!loading && attachments.length === 0 && (
          <div className="py-4 text-center text-xs text-slate-500 italic">
            No attachments yet
          </div>
        )}

        {attachments.map((attachment) => (
          <div
            key={attachment.id}
            className="group flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 overflow-hidden">
                <div className="mt-1 shrink-0">
                  {attachment.type === 'IMAGE' ? (
                    <ImageIcon className="h-4 w-4 text-blue-500" />
                  ) : attachment.type === 'VIDEO' ? (
                    <VideoIcon className="h-4 w-4 text-purple-500" />
                  ) : (
                    <FileIcon className="h-4 w-4 text-slate-500" />
                  )}
                </div>
                <div className="overflow-hidden">
                  <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {attachment.filename}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {formatBytes(attachment.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                  <a
                    href={attachment.url}
                    download={attachment.filename}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <DownloadIcon className="h-3 w-3" />
                  </a>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                  onClick={() => handleDelete(attachment.id)}
                >
                  <Trash2Icon className="h-3 w-3" />
                </Button>
              </div>
            </div>

            {/* Previews */}
            {attachment.type === 'IMAGE' && (
              <div className="relative mt-1 overflow-hidden rounded border border-slate-100 dark:border-slate-800">
                <Image
                  src={attachment.url}
                  alt={attachment.filename}
                  width={400}
                  height={128}
                  className="max-h-32 w-full object-cover"
                />
              </div>
            )}
            {attachment.type === 'VIDEO' && (
              <div className="mt-1 overflow-hidden rounded border border-slate-100 dark:border-slate-800">
                <video
                  src={attachment.url}
                  className="max-h-32 w-full object-cover"
                  controls
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
