'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  CreateDocumentDocument,
  GetMyDocumentsDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery } from '@apollo/client/react';
import { Check, FilePlus2, FileText, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'sonner';

export interface LinkCanvasDocumentDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly elementLabel: string;
  readonly linkedDocumentIds: readonly string[];
  readonly onToggleDocumentLink: (documentId: string, docName: string) => void;
}

export function LinkCanvasDocumentDialog(
  props: LinkCanvasDocumentDialogProps,
): React.ReactElement {
  const {
    open,
    onOpenChange,
    workspaceId,
    projectId,
    elementLabel,
    linkedDocumentIds,
    onToggleDocumentLink,
  } = props;

  const [creatingRfc, setCreatingRfc] = useState(false);

  const { data, loading, refetch } = useQuery(GetMyDocumentsDocument, {
    variables: { workspaceId, projectId },
    skip: !open || !workspaceId || !projectId,
    fetchPolicy: 'cache-and-network',
  });

  const [createDocument] = useMutation(CreateDocumentDocument);

  const documents = data?.myDocuments ?? [];
  const linkedSet = new Set(linkedDocumentIds);

  const handleCreateAndLinkRfc = async (): Promise<void> => {
    if (!projectId) return;
    setCreatingRfc(true);
    try {
      const rfcName = elementLabel
        ? `RFC: ${elementLabel}`
        : 'New Linked Canvas RFC';
      const res = await createDocument({
        variables: {
          createDocumentInput: {
            projectId,
            name: rfcName,
            rawContent: `# ${rfcName}\n\nLinked directly from Thoughts Board canvas node **${elementLabel || 'Canvas Node'}**.`,
          },
        },
      });
      const created = res.data?.createDocument;
      if (created?.id) {
        onToggleDocumentLink(created.id, created.name);
        await refetch();
        toast.success(`Created & linked "${created.name}"`);
      }
    } catch {
      toast.error('Failed to create linked RFC document');
    } finally {
      setCreatingRfc(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-500" />
            Link to Project Document (RFC)
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="min-w-0 space-y-3 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              Select documents to link with{' '}
              <strong className="break-words text-foreground">
                {elementLabel || 'selected canvas item'}
              </strong>
              . Linked nodes appear in the 2D Knowledge Graph.
            </span>
          </div>

          <Button
            type="button"
            variant="bordered"
            className="w-full min-w-0 justify-start gap-2 text-xs"
            disabled={creatingRfc}
            onClick={() => void handleCreateAndLinkRfc()}
          >
            {creatingRfc ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <FilePlus2 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            )}
            <span className="min-w-0 flex-1 truncate text-left">
              Create &amp; Link New RFC from &ldquo;{elementLabel || 'Selection'}&rdquo;
            </span>
          </Button>

          <ScrollArea className="h-[220px] w-full rounded-md border">
            {loading ? (
              <div className="p-2 py-4 text-center text-xs text-muted-foreground">
                Loading documents...
              </div>
            ) : documents.length === 0 ? (
              <div className="p-2 py-4 text-center text-xs text-muted-foreground">
                No documents found in this project yet.
              </div>
            ) : (
              <div className="space-y-1 p-2 pr-3">
                {documents.map((doc) => {
                  const isLinked = linkedSet.has(doc.id);
                  return (
                    <Button
                      key={doc.id}
                      type="button"
                      variant="ghost"
                      className="w-full min-w-0 justify-between gap-2 px-2.5 text-left"
                      onClick={() => onToggleDocumentLink(doc.id, doc.name)}
                    >
                      <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                      {isLinked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                          <Check className="h-3 w-3 shrink-0" />
                          Linked
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] uppercase text-muted-foreground">
                          Link
                        </span>
                      )}
                    </Button>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </DialogBody>

        <DialogFooter>
          <Button variant="bordered" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
