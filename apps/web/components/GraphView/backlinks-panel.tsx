'use client';

import { useMemo } from 'react';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspace } from '@/components/workspace-context';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import {
  DocumentBacklinksDocument,
  DocumentGraphDocument,
  DocumentOutgoingLinksDocument,
} from '@/src/gql/graphql';
import { useQuery } from '@apollo/client/react';
import {
  ArrowLeftCircle,
  ArrowRightCircle,
  KanbanSquare,
  ListTree,
  Network,
  X,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * @function BacklinksPanel
 * @description Slide-over panel showing References (outbound links, inbound backlinks,
 * linked Kanban tickets) and an interactive heading Outline for the active document.
 */
export default function BacklinksPanel() {
  const {
    activeDocumentId,
    activeDocumentName,
    activeDocumentProjectId,
    activeDocumentHeadings,
  } = useActiveDocumentStore(
    useShallow((s) => ({
      activeDocumentId: s.activeDocumentId,
      activeDocumentName: s.activeDocumentName,
      activeDocumentProjectId: s.activeDocumentProjectId,
      activeDocumentHeadings: s.activeDocumentHeadings,
    })),
  );
  const { workspaceId } = useWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { modKey, shiftKey, formatShortcut } = usePlatformShortcuts();
  const toggleShortcutLabel = formatShortcut([modKey, shiftKey, 'G']);

  const effectiveProjectId =
    activeDocumentProjectId || searchParams.get('projectId') || '';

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

  // Fetch project graph to derive Kanban tickets linked to the active document
  const { data: graphData, loading: graphLoading } = useQuery(
    DocumentGraphDocument,
    {
      variables: {
        workspaceId: workspaceId ?? '',
        projectId: effectiveProjectId,
      },
      skip: !activeDocumentId || !workspaceId || !effectiveProjectId,
      fetchPolicy: 'cache-and-network',
    },
  );

  const linkedTickets = useMemo(() => {
    const nodes = graphData?.documentGraph?.nodes ?? [];
    const edges = graphData?.documentGraph?.edges ?? [];
    if (!activeDocumentId || nodes.length === 0 || edges.length === 0) {
      return [];
    }

    const ticketNodes = new Map<string, { id: string; name: string }>();
    for (const node of nodes) {
      if (node.kind === 'TICKET') {
        ticketNodes.set(node.id, {
          id: node.id,
          name: node.name || 'Ticket',
        });
      }
    }

    const connected = new Map<string, { id: string; name: string }>();
    for (const edge of edges) {
      if (edge.sourceId === activeDocumentId) {
        const target = ticketNodes.get(edge.targetId);
        if (target) connected.set(target.id, target);
      } else if (edge.targetId === activeDocumentId) {
        const source = ticketNodes.get(edge.sourceId);
        if (source) connected.set(source.id, source);
      }
    }
    return Array.from(connected.values());
  }, [graphData, activeDocumentId]);

  const navigateToDocument = (id: string): void => {
    const params = new URLSearchParams(searchParams.toString());
    const store = useActiveDocumentStore.getState();
    const slotToUse =
      store.activeSlot === 'split' ? 'splitDocumentId' : 'documentId';
    params.set(slotToUse, id);
    router.push(`?${params.toString()}`);
  };

  const navigateToTicket = (ticketId: string): void => {
    const params = new URLSearchParams(searchParams.toString());
    if (effectiveProjectId) {
      params.set('projectId', effectiveProjectId);
    }
    params.set('view', 'kanban');
    params.set('ticketId', ticketId);
    params.delete('elementId');
    router.push(`?${params.toString()}`);
  };

  const scrollToHeading = (blockId: string): void => {
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(blockId)
        : blockId.replace(/"/g, '\\"');
    const target = document.querySelector(`[data-id="${escapedId}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const outboundCount = outboundData?.documentOutgoingLinks?.length ?? 0;
  const inboundCount = inboundData?.documentBacklinks?.length ?? 0;
  const ticketCount = linkedTickets.length;

  return (
    <div className="flex flex-col w-full bg-background h-full overflow-hidden shrink-0">
      <div className="p-4 border-b border-border flex items-center justify-between bg-muted/20">
        <div className="flex items-center gap-2">
          <Network size={16} className="text-primary" aria-hidden="true" />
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
          <TooltipContent side="bottom" sideOffset={6}>
            Close references ({toggleShortcutLabel})
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Document Header Name */}
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            tabIndex={0}
            className="mx-3 mt-3 shrink-0 truncate rounded-md border border-primary/25 bg-primary/5 px-2.5 py-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {activeDocumentName || 'No document selected'}
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {activeDocumentName || 'No document selected'}
        </TooltipContent>
      </Tooltip>

      <Tabs
        defaultValue="references"
        className="flex flex-1 min-h-0 flex-col gap-0"
      >
        <div className="px-3 pt-3 shrink-0">
          <TabsList className="w-full">
            <TabsTrigger value="references" className="text-xs">
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>References</span>
            </TabsTrigger>
            <TabsTrigger value="outline" className="text-xs">
              <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Outline</span>
              {activeDocumentHeadings.length > 0 && (
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                  {activeDocumentHeadings.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="references"
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar mt-1"
        >
          {/* Section: Linking To (Outbound) */}
          <div className="p-3">
            <div className="flex items-center justify-between gap-2 mb-2 px-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
              <div className="flex items-center gap-2">
                <ArrowRightCircle
                  size={12}
                  className="text-emerald-500"
                  aria-hidden="true"
                />
                <span>Linking To</span>
              </div>
              {activeDocumentId && !outboundLoading && (
                <span className="font-mono tabular-nums">{outboundCount}</span>
              )}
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
              ) : outboundCount === 0 ? (
                <p className="px-1 text-xs text-muted-foreground italic">
                  No outgoing links found
                </p>
              ) : (
                outboundData?.documentOutgoingLinks?.map((doc) => (
                  <Button
                    key={doc.id}
                    variant="ghost"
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
            <div className="flex items-center justify-between gap-2 mb-2 px-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
              <div className="flex items-center gap-2">
                <ArrowLeftCircle
                  size={12}
                  className="text-primary"
                  aria-hidden="true"
                />
                <span>Linked From</span>
              </div>
              {activeDocumentId && !inboundLoading && (
                <span className="font-mono tabular-nums">{inboundCount}</span>
              )}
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
              ) : inboundCount === 0 ? (
                <p className="px-1 text-xs text-muted-foreground italic">
                  No documents link here yet
                </p>
              ) : (
                inboundData?.documentBacklinks?.map((doc) => (
                  <Button
                    key={doc.id}
                    variant="ghost"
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

          {/* Section: Linked Kanban Tickets */}
          <div className="p-3">
            <div className="flex items-center justify-between gap-2 mb-2 px-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
              <div className="flex items-center gap-2">
                <KanbanSquare
                  size={12}
                  className="text-amber-500"
                  aria-hidden="true"
                />
                <span>Linked Kanban Tickets</span>
              </div>
              {activeDocumentId && !graphLoading && (
                <span className="font-mono tabular-nums">{ticketCount}</span>
              )}
            </div>
            <div className="space-y-1">
              {!activeDocumentId ? (
                <p className="px-1 text-xs text-muted-foreground italic">
                  No document selected
                </p>
              ) : graphLoading ? (
                <p className="px-1 text-xs text-muted-foreground animate-pulse">
                  Loading linked tickets...
                </p>
              ) : ticketCount === 0 ? (
                <p className="px-1 text-xs text-muted-foreground italic">
                  No linked Kanban tickets yet
                </p>
              ) : (
                linkedTickets.map((ticket) => (
                  <Button
                    key={ticket.id}
                    variant="ghost"
                    onClick={() => navigateToTicket(ticket.id)}
                    className="w-full justify-start"
                  >
                    <KanbanSquare
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="truncate">{ticket.name}</span>
                  </Button>
                ))
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent
          value="outline"
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar mt-1 p-3"
        >
          {!activeDocumentId ? (
            <p className="px-1 text-xs text-muted-foreground italic">
              No document selected
            </p>
          ) : activeDocumentHeadings.length === 0 ? (
            <p className="px-1 py-4 text-center text-xs text-muted-foreground italic">
              No headings yet
            </p>
          ) : (
            <nav aria-label="Document outline" className="space-y-0.5">
              {activeDocumentHeadings.map((heading) => {
                const levelClassName =
                  heading.level === 1
                    ? 'pl-2 font-semibold text-foreground'
                    : heading.level === 2
                      ? 'pl-5 font-medium text-foreground/90'
                      : 'pl-8 font-normal text-muted-foreground';
                return (
                  <Button
                    key={heading.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => scrollToHeading(heading.id)}
                    className={`w-full justify-start h-auto py-1.5 text-left text-xs ${levelClassName}`}
                  >
                    <span className="truncate">{heading.text}</span>
                  </Button>
                );
              })}
            </nav>
          )}
        </TabsContent>
      </Tabs>

      <div className="p-3 text-[10px] text-muted-foreground text-center border-t border-border bg-muted/30 shrink-0">
        <div>Links sync on document save</div>
        <div className="mt-0.5 italic">{toggleShortcutLabel} to toggle</div>
      </div>
    </div>
  );
}
