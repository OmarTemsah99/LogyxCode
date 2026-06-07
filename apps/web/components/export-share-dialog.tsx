'use client';

import * as React from 'react';
import { useMutation, useLazyQuery } from '@apollo/client/react';
import { Check, Copy, Link, Loader2, Share2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  GenerateShareLinkDocument,
  GetMyDocumentsDocument,
  RevokeShareLinkDocument,
  GetDocumentDocument,
} from '@/src/gql/graphql';
import { exportAsMarkdown } from '@/lib/export';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DocumentProps {
  id: string;
  name: string;
  rawContent?: string | null;
  isPublic: boolean;
  shareToken?: string | null;
}

interface ExportShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: DocumentProps;
  editorElementId: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ExportShareDialog({
  open,
  onOpenChange,
  document,
}: ExportShareDialogProps) {
  const [shareUrl, setShareUrl] = React.useState<string | null>(
    document.isPublic && document.shareToken
      ? `${window.location.origin}/share/${document.shareToken}`
      : null,
  );
  const [copied, setCopied] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  // Reset share URL when the dialog opens with a different document
  React.useEffect(() => {
    if (open) {
      setShareUrl(
        document.isPublic && document.shareToken
          ? `${window.location.origin}/share/${document.shareToken}`
          : null,
      );
      setCopied(false);
    }
  }, [open, document.id, document.isPublic, document.shareToken]);

  const refetchQueries = [{ query: GetMyDocumentsDocument }];

  const [generateShareLink, { loading: generating }] = useMutation(
    GenerateShareLinkDocument,
    {
      refetchQueries,
      onCompleted: (data) => {
        const url = data.generateShareLink;
        setShareUrl(url);
        toast.success('Share link generated');
      },
      onError: (err) => {
        toast.error(`Failed to generate link: ${err.message}`);
      },
    },
  );

  const [revokeShareLink, { loading: revoking }] = useMutation(
    RevokeShareLinkDocument,
    {
      refetchQueries,
      onCompleted: () => {
        setShareUrl(null);
        toast.success('Share link revoked');
      },
      onError: (err) => {
        toast.error(`Failed to revoke link: ${err.message}`);
      },
    },
  );

  const handleGenerate = () => {
    generateShareLink({ variables: { id: document.id } });
  };

  const handleRevoke = () => {
    revokeShareLink({ variables: { id: document.id } });
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const [fetchDoc] = useLazyQuery(GetDocumentDocument);

  const handleExportMarkdown = async () => {
    try {
      setIsExporting(true);
      const { data } = await fetchDoc({ variables: { id: document.id } });
      const rawContent = data?.document?.rawContent ?? '';
      exportAsMarkdown(document.name, rawContent);
      toast.success('Document exported successfully');
      onOpenChange(false);
    } catch {
      toast.error('Failed to export document');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-4 w-4" />
            Share &amp; Export
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* Export section */}
          <div className="space-y-3">
            <p className="text-sm font-medium">Export</p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={handleExportMarkdown}
                disabled={isExporting}
              >
                {isExporting && (
                  <Loader2
                    className="mr-2 h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span aria-hidden="true">
                  {isExporting ? 'Exporting...' : 'Markdown (.md)'}
                </span>
                <span className="sr-only">
                  {isExporting ? 'Exporting document...' : 'Export Markdown'}
                </span>
              </Button>
            </div>
          </div>

          <div className="border-t" />

          {/* Share Link section */}
          <div className="space-y-3">
            <p className="text-sm font-medium">Share Link</p>

            {shareUrl ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={shareUrl}
                    className="flex-1 text-xs text-muted-foreground"
                    aria-label="Share Link URL"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleCopy}
                    title={copied ? 'Link copied' : 'Copy link'}
                    aria-label={copied ? 'Link copied' : 'Copy link'}
                  >
                    {copied ? (
                      <Check
                        className="h-4 w-4 text-green-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  disabled={revoking}
                  onClick={handleRevoke}
                >
                  {revoking ? (
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                  )}
                  <span aria-hidden="true">
                    {revoking ? 'Revoking...' : 'Revoke Link'}
                  </span>
                  <span className="sr-only">
                    {revoking ? 'Revoking link...' : 'Revoke Link'}
                  </span>
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Generate a public link so anyone with it can view this
                  document without signing in.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={generating}
                  onClick={handleGenerate}
                >
                  {generating ? (
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Link className="mr-2 h-4 w-4" aria-hidden="true" />
                  )}
                  <span aria-hidden="true">
                    {generating ? 'Generating...' : 'Generate Share Link'}
                  </span>
                  <span className="sr-only">
                    {generating ? 'Generating link...' : 'Generate Share Link'}
                  </span>
                </Button>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
