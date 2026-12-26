'use client';

import * as React from 'react';
import { useMutation, useLazyQuery } from '@apollo/client/react';
import { Check, Copy, Link, Loader2, Lock, Share2, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  GenerateShareLinkDocument,
  GetMyDocumentsDocument,
  RevokeShareLinkDocument,
  GetDocumentDocument,
  UpdateDocumentDocument,
} from '@/src/gql/graphql';
import {
  exportAsHtml,
  exportAsMarkdown,
  exportAsPdfPrint,
} from '@/lib/export';
import { isDualSlotVaultEnvelope } from '@/lib/client-e2ee';
import { VaultLockDialog } from '@/components/Security/VaultLockDialog';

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
  canManageShare?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ExportShareDialog({
  open,
  onOpenChange,
  document,
  canManageShare = true,
}: ExportShareDialogProps) {
  const [shareUrl, setShareUrl] = React.useState<string | null>(
    document.isPublic && document.shareToken
      ? `${window.location.origin}/share/${document.shareToken}`
      : null,
  );
  const [copied, setCopied] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const [vaultOpen, setVaultOpen] = React.useState(false);
  const [docContentPayload, setDocContentPayload] = React.useState<unknown>(null);
  const [updateDocument] = useMutation(UpdateDocumentDocument);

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

  const handleExportHtml = async () => {
    try {
      setIsExporting(true);
      const { data } = await fetchDoc({ variables: { id: document.id } });
      const rawContent = data?.document?.rawContent ?? '';
      exportAsHtml(document.name, rawContent);
      toast.success('Exported document as HTML');
      onOpenChange(false);
    } catch {
      toast.error('Failed to export HTML');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    try {
      setIsExporting(true);
      const { data } = await fetchDoc({ variables: { id: document.id } });
      const rawContent = data?.document?.rawContent ?? '';
      exportAsPdfPrint(document.name, rawContent);
      onOpenChange(false);
    } catch {
      toast.error('Failed to prepare PDF print');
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

        <DialogBody className="space-y-6 py-2">
          {/* Export section */}
          <div className="space-y-3">
            <p className="text-sm font-medium">Export</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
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
                {isExporting ? 'Exporting...' : (
                  <>
                    <span className="sr-only">Export </span>
                    Markdown (.md)
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={handleExportHtml}
                disabled={isExporting}
              >
                HTML (.html)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={handleExportPdf}
                disabled={isExporting}
              >
                PDF / Print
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
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={handleCopy}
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
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      {copied ? 'Link copied' : 'Copy link'}
                    </TooltipContent>
                  </Tooltip>
                </div>
                {canManageShare && (
                  <Button
                    type="button"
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
                    {revoking ? 'Revoking...' : 'Revoke Link'}
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {canManageShare
                    ? 'Generate a public link so anyone with it can view this document without signing in.'
                    : 'Only the document author or workspace admins can generate or revoke public share links.'}
                </p>
                {canManageShare && (
                  <Button
                    type="button"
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
                    {generating ? 'Generating...' : 'Generate Share Link'}
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="border-t" />

          {/* Zero-Knowledge Client Vault section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Zero-Knowledge E2EE Vault
              </p>
              <span className="font-mono text-[10px] text-emerald-400">
                AES-256-GCM
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Add an extra browser-side passphrase &amp; 256-bit recovery key lock on
              top of workspace encryption.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={async () => {
                const { data } = await fetchDoc({ variables: { id: document.id } });
                setDocContentPayload(data?.document?.content ?? null);
                setVaultOpen(true);
              }}
            >
              <Lock className="mr-2 h-4 w-4 text-primary" />
              Configure Zero-Knowledge Vault Lock
            </Button>
          </div>
        </DialogBody>

        <VaultLockDialog
          open={vaultOpen}
          onOpenChange={setVaultOpen}
          isLocked={isDualSlotVaultEnvelope(docContentPayload)}
          lockedEnvelope={
            isDualSlotVaultEnvelope(docContentPayload) ? docContentPayload : null
          }
          currentPayload={docContentPayload}
          entityLabel="Document"
          onApplyEncryptedEnvelope={async (envelope) => {
            await updateDocument({
              variables: {
                updateDocumentInput: {
                  id: document.id,
                  content: envelope,
                },
              },
            });
            setDocContentPayload(envelope);
          }}
          onApplyUnlockedPayload={async (unlocked) => {
            await updateDocument({
              variables: {
                updateDocumentInput: {
                  id: document.id,
                  content: unlocked,
                },
              },
            });
            setDocContentPayload(unlocked);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
