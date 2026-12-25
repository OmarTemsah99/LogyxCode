'use client';

import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import {
  DocumentBacklinksDocument,
  DocumentOutgoingLinksDocument,
} from '@/src/gql/graphql';
import { useQuery } from '@apollo/client/react';
import { ArrowLeftCircle, ArrowRightCircle, Network, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
/**
 * @function BacklinksPanel
 * @description A project-level panel that displays references related to the active document.
 * It shows two sections:
 * 1. Linking To (Outbound): Documents that the current document specifically links to via mentions.
 * 2. Linked From (Backlinks): Documents that contain mentions pointing to the current document.
 *
 * The panel is context-aware via `useActiveDocument` and updates automatically when
 * the user switches focus between documents.
 */
export default function BacklinksPanel() {
  const { activeDocumentId, activeDocumentName } = useActiveDocumentStore(
    useShallow((s) => ({
      activeDocumentId: s.activeDocumentId,
      activeDocumentName: s.activeDocumentName,
    })),
  );
  const router = useRouter();
  const searchParams = useSearchParams();
  const { modKey, shiftKey, formatShortcut } = usePlatformShortcuts();
  const toggleShortcutLabel = formatShortcut([modKey, shiftKey, 'G']);

  // Fetch inbound links (backlinks)
  const { data: inboundData, loading: inboundLoading } = useQuery(
    DocumentBacklinksDocument,
    {
      variables: { documentId: activeDocumentId || '' },
      skip: !activeDocumentId,
      fetchPolicy: 'network-only',
    },
  );

  // Fetch outbound links
  const { data: outboundData, loading: outboundLoading } = useQuery(
    DocumentOutgoingLinksDocument,
    {
      variables: { documentId: activeDocumentId || '' },
      skip: !activeDocumentId,
      fetchPolicy: 'network-only',
    },
  );

  const navigateToDocument = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    const store = useActiveDocumentStore.getState();
    const slotToUse =
      store.activeSlot === 'split' ? 'splitDocumentId' : 'documentId';
    params.set(slotToUse, id);
    router.push(`?${params.toString()}`);
  };

  return (
    <div className="flex flex-col w-full bg-background h-full overflow-hidden shrink-0">
      <div className="p-4 border-b border-border flex items-center justify-between bg-muted/20">
        <div className="flex items-center gap-2">
          <Network size={16} className="text-primary" />
          <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
            References
          </h3>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              onClick={() => {
                const params = new URLSearchParams(searchParams.toString());
                params.delete('view');
                router.push(`?${params.toString()}`);
              }}
              variant="ghost"
              size="icon-sm"
              aria-label="Close references panel"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Close references ({toggleShortcutLabel})
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Document Header Name */}
        <div className="mx-3 mt-3 p-2 text-[8px] font-mono bg-indigo-50 dark:bg-indigo-950/30 rounded border border-indigo-200/50 dark:border-indigo-800/50 overflow-hidden text-ellipsis whitespace-nowrap opacity-70">
          Document Name: {activeDocumentName || 'none'}
        </div>

        {/* Section: Linking To (Outbound) */}
        <div className="p-3">
          <div className="flex items-center gap-2 mb-2 px-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
            <ArrowRightCircle size={12} className="text-emerald-500" />
            Linking To
          </div>
          <div className="space-y-1">
            {!activeDocumentId ? (
              <p className="px-1 text-xs text-muted-foreground italic">
                No document selected
              </p>
            ) : outboundLoading ? (
              <p className="px-1 text-xs text-muted-foreground animate-pulse">
                Scanning links...
              </p>
            ) : outboundData?.documentOutgoingLinks?.length === 0 ? (
              <p className="px-1 text-xs text-muted-foreground italic opacity-50">
                No outgoing links found
              </p>
            ) : (
              outboundData?.documentOutgoingLinks?.map((doc) => (
                <Button
                  key={doc.id}
                  variant={'ghost'}
                  onClick={() => navigateToDocument(doc.id)}
                  className="w-full justify-start"
                >
                  <span className="truncate">{doc.name || 'Untitled'}</span>
                </Button>
              ))
            )}
          </div>
        </div>

        <div className="mx-4 border-t border-border/50" />

        {/* Section: Linked From (Inbound/Backlinks) */}
        <div className="p-3">
          <div className="flex items-center gap-2 mb-2 px-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
            <ArrowLeftCircle size={12} className="text-primary" />
            Linked From
          </div>
          <div className="space-y-1">
            {!activeDocumentId ? (
              <p className="px-1 text-xs text-muted-foreground italic">
                No document selected
              </p>
            ) : inboundLoading ? (
              <p className="px-1 text-xs text-muted-foreground animate-pulse">
                Fetching backlinks...
              </p>
            ) : inboundData?.documentBacklinks?.length === 0 ? (
              <p className="px-1 text-xs text-muted-foreground italic opacity-50">
                No documents link here yet
              </p>
            ) : (
              inboundData?.documentBacklinks?.map((doc) => (
                <Button
                  key={doc.id}
                  variant={'ghost'}
                  onClick={() => navigateToDocument(doc.id)}
                  className="w-full justify-start"
                >
                  <span className="truncate">{doc.name || 'Untitled'}</span>
                </Button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="p-3 text-[10px] text-muted-foreground text-center border-t border-border bg-muted/30">
        <div className="opacity-60">Links sync on document save</div>
        <div className="mt-0.5 opacity-40 italic">
          {modKey} + {shiftKey} + G to toggle
        </div>
      </div>
    </div>
  );
}
