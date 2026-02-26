'use client';

import { useQuery } from '@apollo/client/react';
import {
  DocumentBacklinksDocument,
  DocumentOutgoingLinksDocument,
} from '@/src/gql/graphql';
import { Network, ArrowRightCircle, ArrowLeftCircle } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useActiveDocument } from './active-document-context';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from './ui/button';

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
  const [isOpen, setIsOpen] = useState(false);
  const { activeDocumentId } = useActiveDocument();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Fetch inbound links (backlinks)
  const { data: inboundData, loading: inboundLoading } = useQuery(
    DocumentBacklinksDocument,
    {
      variables: { documentId: activeDocumentId || '' },
      skip: !activeDocumentId || !isOpen,
      fetchPolicy: 'network-only',
    },
  );

  // Fetch outbound links
  const { data: outboundData, loading: outboundLoading } = useQuery(
    DocumentOutgoingLinksDocument,
    {
      variables: { documentId: activeDocumentId || '' },
      skip: !activeDocumentId || !isOpen,
      fetchPolicy: 'network-only',
    },
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!isOpen) return null;

  const navigateToDocument = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('documentId', id);
    router.push(`?${params.toString()}`);
  };

  return (
    <div className="flex flex-col w-64 border-l border-border bg-background h-full overflow-hidden shrink-0 shadow-xl transition-all duration-300">
      <div className="p-4 border-b border-border flex items-center justify-between bg-muted/20">
        <div className="flex items-center gap-2">
          <Network size={16} className="text-indigo-500" />
          <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
            References
          </h3>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted transition-colors"
          title="Close Panel (Ctrl+Shift+G)"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Debug ID */}
        {process.env.NODE_ENV === 'development' && (
          <div className="mx-3 mt-3 p-2 text-[8px] font-mono bg-indigo-50 dark:bg-indigo-950/30 rounded border border-indigo-200/50 dark:border-indigo-800/50 overflow-hidden text-ellipsis whitespace-nowrap opacity-70">
            Current ID: {activeDocumentId || 'none'}
          </div>
        )}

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
                  onClick={() => navigateToDocument(doc.id)}
                  className="w-full text-left px-3 py-2 text-sm rounded-md bg-transparent hover:bg-accent hover:text-accent-foreground transition-all group border border-transparent hover:border-border flex items-center gap-2"
                >
                  <span className="opacity-50 group-hover:opacity-100 text-base">
                    📄
                  </span>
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
            <ArrowLeftCircle size={12} className="text-indigo-500" />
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
                <button
                  key={doc.id}
                  onClick={() => navigateToDocument(doc.id)}
                  className="w-full text-left px-3 py-2 text-sm rounded-md bg-transparent hover:bg-accent hover:text-accent-foreground transition-all group border border-transparent hover:border-border flex items-center gap-2"
                >
                  <span className="opacity-50 group-hover:opacity-100 text-base">
                    📄
                  </span>
                  <span className="truncate">{doc.name || 'Untitled'}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="p-3 text-[10px] text-muted-foreground text-center border-t border-border bg-muted/30">
        <div className="opacity-60">Links sync on document save</div>
        <div className="mt-0.5 opacity-40 italic">
          Ctrl + Shift + G to toggle
        </div>
      </div>
    </div>
  );
}
