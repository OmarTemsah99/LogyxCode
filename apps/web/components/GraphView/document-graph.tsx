'use client';

import { useQuery } from '@apollo/client/react';
import { DocumentGraphDocument } from '@/src/gql/graphql';
import { ForceGraphMethods } from 'react-force-graph-2d';
import dynamic from 'next/dynamic';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useTheme } from 'next-themes';
import { useWorkspace } from '@/components/workspace-context';
import LogyxLoader from '@/components/Loaders/LogyxLoader';
import { LogyMascot } from '@/components/mascot/LogyMascot';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
});

export type GraphEntityKind = 'DOCUMENT' | 'FOKERA' | 'BUBBLE' | 'TICKET';
export type GraphDepthMode = 'all' | 1 | 2;

export function computeNeighborhood(
  edges: ReadonlyArray<{ sourceId: string; targetId: string }>,
  rootId: string,
  depth: 1 | 2,
): Set<string> {
  const adjacency = new Map<string, Set<string>>();
  for (const edge of edges) {
    let sourceNeighbors = adjacency.get(edge.sourceId);
    if (!sourceNeighbors) {
      sourceNeighbors = new Set();
      adjacency.set(edge.sourceId, sourceNeighbors);
    }
    sourceNeighbors.add(edge.targetId);

    let targetNeighbors = adjacency.get(edge.targetId);
    if (!targetNeighbors) {
      targetNeighbors = new Set();
      adjacency.set(edge.targetId, targetNeighbors);
    }
    targetNeighbors.add(edge.sourceId);
  }

  const visited = new Set<string>([rootId]);
  let frontier: string[] = [rootId];

  for (let hop = 0; hop < depth; hop += 1) {
    const nextFrontier: string[] = [];
    for (const current of frontier) {
      const neighbors = adjacency.get(current);
      if (!neighbors) continue;
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          nextFrontier.push(neighbor);
        }
      }
    }
    if (nextFrontier.length === 0) break;
    frontier = nextFrontier;
  }

  return visited;
}

function traceEntityShape(
  ctx: CanvasRenderingContext2D,
  kind: GraphEntityKind,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.beginPath();
  if (kind === 'DOCUMENT') {
    ctx.arc(x, y, radius, 0, 2 * Math.PI, false);
    return;
  }
  if (kind === 'TICKET') {
    const half = radius * 0.96;
    const corner = Math.min(half * 0.36, 4);
    const left = x - half;
    const right = x + half;
    const top = y - half;
    const bottom = y + half;
    ctx.moveTo(left + corner, top);
    ctx.lineTo(right - corner, top);
    ctx.quadraticCurveTo(right, top, right, top + corner);
    ctx.lineTo(right, bottom - corner);
    ctx.quadraticCurveTo(right, bottom, right - corner, bottom);
    ctx.lineTo(left + corner, bottom);
    ctx.quadraticCurveTo(left, bottom, left, bottom - corner);
    ctx.lineTo(left, top + corner);
    ctx.quadraticCurveTo(left, top, left + corner, top);
    ctx.closePath();
    return;
  }
  if (kind === 'FOKERA') {
    const dist = radius * 1.18;
    ctx.moveTo(x, y - dist);
    ctx.lineTo(x + dist, y);
    ctx.lineTo(x, y + dist);
    ctx.lineTo(x - dist, y);
    ctx.closePath();
    return;
  }
  // BUBBLE: hexagon
  const hexRadius = radius * 1.12;
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = x + Math.cos(angle) * hexRadius;
    const py = y + Math.sin(angle) * hexRadius;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

function getLinkEndpointId(endpoint: unknown): string {
  if (endpoint && typeof endpoint === 'object' && 'id' in endpoint) {
    return String((endpoint as Record<string, unknown>).id);
  }
  return String(endpoint ?? '');
}

function EntityShapeIcon({
  kind,
  color,
}: {
  kind: GraphEntityKind;
  color: string;
}) {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="shrink-0 stroke-obsidian/20 dark:stroke-porcelain/25"
      style={{ fill: color, strokeWidth: 1 }}
    >
      {kind === 'DOCUMENT' && <circle cx="6" cy="6" r="4.5" />}
      {kind === 'TICKET' && (
        <rect x="1.75" y="1.75" width="8.5" height="8.5" rx="2.2" />
      )}
      {kind === 'FOKERA' && <polygon points="6,1 11,6 6,11 1,6" />}
      {kind === 'BUBBLE' && (
        <polygon points="6,1 10.6,3.5 10.6,8.5 6,11 1.4,8.5 1.4,3.5" />
      )}
    </svg>
  );
}

const DEPTH_OPTIONS: ReadonlyArray<{ value: GraphDepthMode; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 1, label: '1-hop' },
  { value: 2, label: '2-hop' },
];

interface DocumentGraphViewProps {
  projectId?: string;
  onSelectDocument: (id: string) => void;
  onSelectCanvasNode?: (elementId: string) => void;
  onSelectTicket?: (ticketId: string) => void;
}

const KIND_META: Record<
  GraphEntityKind,
  {
    readonly label: string;
    readonly shortTag: string;
    readonly color: string;
    readonly glowDark: string;
    readonly glowLight: string;
  }
> = {
  DOCUMENT: {
    label: 'Documents',
    shortTag: 'DOC',
    color: '#6155f5',
    glowDark: 'rgba(97, 85, 245, 0.34)',
    glowLight: 'rgba(97, 85, 245, 0.18)',
  },
  FOKERA: {
    label: 'Fokeras',
    shortTag: 'FOKERA',
    color: '#38bdf8',
    glowDark: 'rgba(56, 189, 248, 0.34)',
    glowLight: 'rgba(56, 189, 248, 0.18)',
  },
  BUBBLE: {
    label: 'Thought Bubbles',
    shortTag: 'BUBBLE',
    color: '#a855f7',
    glowDark: 'rgba(168, 85, 247, 0.34)',
    glowLight: 'rgba(168, 85, 247, 0.18)',
  },
  TICKET: {
    label: 'Kanban Tickets',
    shortTag: 'TICKET',
    color: '#10b981',
    glowDark: 'rgba(16, 185, 129, 0.34)',
    glowLight: 'rgba(16, 185, 129, 0.18)',
  },
};

function normalizeKind(raw: unknown): GraphEntityKind {
  if (raw === 'FOKERA' || raw === 'BUBBLE' || raw === 'TICKET') {
    return raw;
  }
  return 'DOCUMENT';
}

export default function DocumentGraphView({
  projectId,
  onSelectDocument,
  onSelectCanvasNode,
  onSelectTicket,
}: DocumentGraphViewProps) {
  const { workspaceId } = useWorkspace();
  const { data, loading, error, refetch } = useQuery(DocumentGraphDocument, {
    variables: { workspaceId: workspaceId ?? '', projectId: projectId || '' },
    skip: !projectId || !workspaceId,
    fetchPolicy: 'cache-and-network',
  });

  const { theme, resolvedTheme } = useTheme();
  const currentTheme = resolvedTheme || theme;
  const isDark = currentTheme === 'dark';

  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [depthMode, setDepthMode] = useState<GraphDepthMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [enabledKinds, setEnabledKinds] = useState<Record<GraphEntityKind, boolean>>({
    DOCUMENT: true,
    FOKERA: true,
    BUBBLE: true,
    TICKET: true,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods>(null!);
  const graphNodesRef = useRef<Array<{ id: string; x?: number; y?: number }>>([]);
  const focusedNodeIdRef = useRef<string | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const hasInitialFitRef = useRef(false);
  const hasSettledFitRef = useRef(false);

  focusedNodeIdRef.current = focusedNodeId;

  const linkColor = isDark
    ? 'rgba(165, 180, 252, 0.52)'
    : 'rgba(97, 85, 245, 0.35)';
  const activeLinkColor = isDark
    ? 'rgba(199, 210, 254, 0.92)'
    : 'rgba(79, 70, 229, 0.85)';
  const dimmedLinkColor = isDark
    ? 'rgba(165, 180, 252, 0.08)'
    : 'rgba(97, 85, 245, 0.07)';

  const measureContainer = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      if (containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current;
        if (clientWidth > 0 && clientHeight > 0) {
          setDimensions((prev) =>
            prev.width === clientWidth && prev.height === clientHeight
              ? prev
              : { width: clientWidth, height: clientHeight },
          );
        }
      }
    });
  }, []);

  useEffect(() => {
    measureContainer();
    const resizeObserver = new ResizeObserver(() => {
      measureContainer();
    });
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    return () => {
      resizeObserver.disconnect();
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [measureContainer]);

  const kindCounts = useMemo(() => {
    const counts: Record<GraphEntityKind, number> = {
      DOCUMENT: 0,
      FOKERA: 0,
      BUBBLE: 0,
      TICKET: 0,
    };
    for (const n of data?.documentGraph?.nodes ?? []) {
      const k = normalizeKind((n as Record<string, unknown>).kind);
      counts[k] += 1;
    }
    return counts;
  }, [data?.documentGraph?.nodes]);

  const kindFiltered = useMemo(() => {
    if (!data?.documentGraph) return null;
    const nodes = data.documentGraph.nodes.filter((n) => {
      const k = normalizeKind((n as Record<string, unknown>).kind);
      return enabledKinds[k];
    });
    const allowedIds = new Set(nodes.map((n) => n.id));
    const edges = data.documentGraph.edges.filter(
      (e) => allowedIds.has(e.sourceId) && allowedIds.has(e.targetId),
    );
    return { nodes, edges, allowedIds };
  }, [data?.documentGraph, enabledKinds]);

  useEffect(() => {
    if (focusedNodeId && kindFiltered && !kindFiltered.allowedIds.has(focusedNodeId)) {
      setFocusedNodeId(null);
    }
  }, [focusedNodeId, kindFiltered]);

  const searchMatches = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query || !kindFiltered) return [];
    return kindFiltered.nodes
      .filter((n) => String(n.name ?? '').toLowerCase().includes(query))
      .slice(0, 8)
      .map((n) => ({
        id: n.id,
        name: String(n.name ?? ''),
        kind: normalizeKind((n as Record<string, unknown>).kind),
      }));
  }, [searchQuery, kindFiltered]);

  const activeFocusId =
    focusedNodeId && kindFiltered?.allowedIds.has(focusedNodeId)
      ? focusedNodeId
      : hoveredNodeId;

  const highlightedNodeIds = useMemo(() => {
    if (!activeFocusId || !kindFiltered) return null;
    const hopDepth: 1 | 2 = depthMode === 2 ? 2 : 1;
    return computeNeighborhood(kindFiltered.edges, activeFocusId, hopDepth);
  }, [activeFocusId, kindFiltered, depthMode]);

  const graphData = useMemo(() => {
    if (!kindFiltered) return null;
    const scopedIds =
      depthMode !== 'all' &&
      focusedNodeId &&
      kindFiltered.allowedIds.has(focusedNodeId)
        ? computeNeighborhood(kindFiltered.edges, focusedNodeId, depthMode)
        : null;

    const filteredNodes = scopedIds
      ? kindFiltered.nodes.filter((n) => scopedIds.has(n.id))
      : kindFiltered.nodes;
    const allowedIds = new Set(filteredNodes.map((n) => n.id));
    const total = filteredNodes.length;

    let hubIndex = 0;
    let maxLinks = -1;
    filteredNodes.forEach((n, idx) => {
      if ((n.linkCount ?? 0) > maxLinks) {
        maxLinks = n.linkCount ?? 0;
        hubIndex = idx;
      }
    });

    let ringIdx = 0;
    const ringCount = Math.max(1, total - 1);
    const radius = 155;

    const nodes = filteredNodes.map((n, idx) => {
      const kind = normalizeKind((n as Record<string, unknown>).kind);
      if (idx === hubIndex) {
        return { ...n, kind, x: 0, y: 0 };
      }
      const angle = (2 * Math.PI * ringIdx) / ringCount - Math.PI / 4;
      ringIdx += 1;
      return {
        ...n,
        kind,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      };
    });

    const links = kindFiltered.edges
      .filter((e) => allowedIds.has(e.sourceId) && allowedIds.has(e.targetId))
      .map((e) => ({
        source: e.sourceId,
        target: e.targetId,
        relation: (e as Record<string, unknown>).relation ?? 'DOC_TO_DOC',
      }));

    return { nodes, links };
  }, [kindFiltered, depthMode, focusedNodeId]);

  graphNodesRef.current = graphData?.nodes ?? [];

  const centerAndZoomNode = useCallback((nodeId: string) => {
    const fg = fgRef.current as
      | (ForceGraphMethods & {
          centerAt?: (x: number, y: number, ms?: number) => void;
          zoom?: (k: number, ms?: number) => void;
        })
      | null;
    if (!fg) return;
    const target = graphNodesRef.current.find((n) => n.id === nodeId);
    if (!target) return;
    if (typeof target.x === 'number' && typeof target.y === 'number') {
      fg.centerAt?.(target.x, target.y, 450);
      fg.zoom?.(2.2, 450);
    }
  }, []);

  const focusNode = useCallback(
    (node: { id: string; name: string }) => {
      setFocusedNodeId(node.id);
      setSearchQuery(node.name);
      setIsSearchOpen(false);
      window.requestAnimationFrame(() => {
        centerAndZoomNode(node.id);
      });
    },
    [centerAndZoomNode],
  );

  const clearFocusAndSearch = useCallback(() => {
    setSearchQuery('');
    setFocusedNodeId(null);
    setDepthMode('all');
    setIsSearchOpen(false);
  }, []);

  useEffect(() => {
    if (!focusedNodeId || !graphData) return;
    const frameId = window.requestAnimationFrame(() => {
      centerAndZoomNode(focusedNodeId);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [focusedNodeId, depthMode, graphData, centerAndZoomNode]);

  const [showLoader, setShowLoader] = useState(false);
  const isColdLoading = loading && !graphData;

  useEffect(() => {
    if (!isColdLoading) {
      setShowLoader(false);
      return;
    }
    const timer = setTimeout(() => setShowLoader(true), 600);
    return () => clearTimeout(timer);
  }, [isColdLoading]);

  useEffect(() => {
    hasInitialFitRef.current = false;
    hasSettledFitRef.current = false;
  }, [graphData]);

  const toggleKind = (kind: GraphEntityKind): void => {
    setEnabledKinds((prev) => ({
      ...prev,
      [kind]: !prev[kind],
    }));
  };

  if (!projectId) return null;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden ${hoveredNodeId ? 'cursor-pointer' : 'cursor-grab'}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage: `radial-gradient(#6155f5 1.5px, transparent 1.5px)`,
          backgroundSize: '25px 25px',
        }}
      />

      {/* Interactive Multi-Entity Filter, Search & Depth HUD */}
      <div className="pointer-events-auto absolute top-4 left-1/2 z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-card/95 px-3 py-1.5 font-mono text-xs shadow-lg backdrop-blur-md">
          {(Object.keys(KIND_META) as GraphEntityKind[]).map((kind) => {
            const meta = KIND_META[kind];
            const active = enabledKinds[kind];
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                onClick={() => toggleKind(kind)}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 transition ${
                  active
                    ? 'border-border bg-muted text-foreground font-medium shadow-xs'
                    : 'border-transparent text-muted-foreground opacity-60 hover:opacity-90 hover:bg-muted/40'
                }`}
              >
                <EntityShapeIcon kind={kind} color={meta.color} />
                <span>{meta.label}</span>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  ({kindCounts[kind]})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-card/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
          <div className="relative w-48 sm:w-56">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={searchQuery}
              placeholder="Focus node..."
              aria-label="Search graph nodes"
              onFocus={() => setIsSearchOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setIsSearchOpen(false), 120);
              }}
              onChange={(e) => {
                const value = e.target.value;
                setSearchQuery(value);
                setIsSearchOpen(true);
                if (!value.trim()) {
                  setFocusedNodeId(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchMatches[0]) {
                  e.preventDefault();
                  focusNode(searchMatches[0]);
                } else if (e.key === 'Escape') {
                  if (isSearchOpen) {
                    setIsSearchOpen(false);
                  } else if (searchQuery || focusedNodeId) {
                    clearFocusAndSearch();
                  }
                }
              }}
              className="h-7 pl-7 pr-7 text-xs bg-background/80"
            />
            {(searchQuery || focusedNodeId || depthMode !== 'all') && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Clear focused node"
                    onClick={clearFocusAndSearch}
                    className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Clear focus &amp; reset depth
                </TooltipContent>
              </Tooltip>
            )}

            {isSearchOpen && searchQuery.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Matching graph nodes"
                className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-52 overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-xl"
              >
                {searchMatches.length === 0 ? (
                  <p className="px-2 py-1.5 text-[11px] text-muted-foreground">
                    No matching nodes
                  </p>
                ) : (
                  searchMatches.map((match) => (
                    <button
                      key={match.id}
                      type="button"
                      role="option"
                      aria-selected={focusedNodeId === match.id}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        focusNode(match);
                      }}
                      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <EntityShapeIcon
                        kind={match.kind}
                        color={KIND_META[match.kind].color}
                      />
                      <span className="min-w-0 flex-1 truncate">{match.name}</span>
                      <span className="font-mono text-[9px] text-muted-foreground">
                        {KIND_META[match.kind].shortTag}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div
            role="group"
            aria-label="Neighborhood depth"
            className="flex items-center gap-1 rounded-md border border-border/70 bg-muted/40 p-0.5"
          >
            {DEPTH_OPTIONS.map((option) => {
              const active = depthMode === option.value;
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDepthMode(option.value)}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground font-medium shadow-xs'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {showLoader && <LogyxLoader isLoading={isColdLoading} fullScreen={false} />}

      {!isColdLoading && error && !graphData && (
        <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl border border-border bg-card p-7 text-center shadow-2xl flex flex-col items-center">
            <LogyMascot mood="error" size={84} className="mb-3" />
            <h3 className="text-base font-semibold tracking-tight mb-1.5">
              Unable to Load Knowledge Graph
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed mb-4">
              {error.message ||
                'Something went wrong while fetching your graph connections.'}
            </p>
            <Button
              size="sm"
              variant="solid"
              onClick={() => {
                void refetch();
              }}
            >
              Retry
            </Button>
          </div>
        </div>
      )}

      {!isColdLoading && !error && graphData && graphData.nodes.length === 0 && (
        <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl border border-border bg-card p-7 text-center shadow-2xl flex flex-col items-center">
            <LogyMascot mood="sleeping" size={84} className="mb-3" />
            {(data?.documentGraph?.nodes?.length ?? 0) > 0 ? (
              <>
                <h3 className="text-base font-semibold tracking-tight mb-1.5">
                  All Graph Layers Hidden
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                  Every entity filter in the toolbar above is currently toggled
                  off. Re-enable a layer to view your connected graph.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setEnabledKinds({
                      DOCUMENT: true,
                      FOKERA: true,
                      BUBBLE: true,
                      TICKET: true,
                    })
                  }
                >
                  Reset Filters
                </Button>
              </>
            ) : (
              <>
                <h3 className="text-base font-semibold tracking-tight mb-1.5">
                  Your Knowledge Graph is Quiet
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Create documents, Thoughts Board Fokeras, or Kanban tickets
                  and link them together to watch your project&apos;s neural
                  graph come alive.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {graphData && graphData.nodes.length > 0 && dimensions.width > 0 && (
        <ForceGraph2D
          ref={fgRef}
          width={dimensions.width}
          height={dimensions.height}
          graphData={graphData}
          nodeId="id"
          nodeLabel={(node: Record<string, unknown>) => {
            const kind = normalizeKind(node.kind);
            const name = String(node.name ?? '');
            return `[${KIND_META[kind].shortTag}] ${name} — Click to open`;
          }}
          onNodeHover={(node) => {
            setHoveredNodeId(
              node && typeof node === 'object' && 'id' in node
                ? String((node as Record<string, unknown>).id)
                : null,
            );
          }}
          nodeColor={(node: Record<string, unknown>) =>
            KIND_META[normalizeKind(node.kind)].color
          }
          linkColor={(link: Record<string, unknown>) => {
            if (!highlightedNodeIds) return linkColor;
            const sourceId = getLinkEndpointId(link.source);
            const targetId = getLinkEndpointId(link.target);
            const isActiveLink =
              highlightedNodeIds.has(sourceId) &&
              highlightedNodeIds.has(targetId) &&
              (depthMode !== 'all' ||
                sourceId === activeFocusId ||
                targetId === activeFocusId);
            return isActiveLink ? activeLinkColor : dimmedLinkColor;
          }}
          linkWidth={(link: Record<string, unknown>) => {
            if (!highlightedNodeIds) return 1.8;
            const sourceId = getLinkEndpointId(link.source);
            const targetId = getLinkEndpointId(link.target);
            const isActiveLink =
              highlightedNodeIds.has(sourceId) &&
              highlightedNodeIds.has(targetId) &&
              (depthMode !== 'all' ||
                sourceId === activeFocusId ||
                targetId === activeFocusId);
            return isActiveLink ? 2.4 : 1;
          }}
          linkDirectionalArrowLength={4.5}
          linkDirectionalArrowRelPos={1}
          cooldownTicks={50}
          d3AlphaDecay={0.06}
          onEngineTick={() => {
            if (fgRef.current && !hasInitialFitRef.current) {
              hasInitialFitRef.current = true;
              fgRef.current.d3Force('charge')?.strength(-320);
              fgRef.current.d3Force('center')?.strength(0.06);
              const linkForce = fgRef.current.d3Force('link') as
                | { distance?: (d: number) => void }
                | undefined;
              linkForce?.distance?.(135);
              if (!focusedNodeIdRef.current) {
                fgRef.current.zoomToFit(300, 60);
              }
            }
          }}
          onEngineStop={() => {
            if (fgRef.current && !hasSettledFitRef.current) {
              hasSettledFitRef.current = true;
              if (focusedNodeIdRef.current) {
                centerAndZoomNode(focusedNodeIdRef.current);
              } else {
                fgRef.current.zoomToFit(300, 60);
              }
            }
          }}
          onNodeClick={(node: Record<string, unknown>) => {
            if (!node || typeof node.id !== 'string' && typeof node.id !== 'number') {
              return;
            }
            const kind = normalizeKind(node.kind);
            const id = String(node.id);
            const elementId =
              typeof node.elementId === 'string' && node.elementId.length > 0
                ? node.elementId
                : id;
            if (kind === 'DOCUMENT') {
              onSelectDocument(id);
            } else if ((kind === 'FOKERA' || kind === 'BUBBLE') && onSelectCanvasNode) {
              onSelectCanvasNode(elementId);
            } else if (kind === 'TICKET' && onSelectTicket) {
              onSelectTicket(id);
            }
          }}
          nodePointerAreaPaint={(node, color, ctx, globalScale) => {
            const x = node.x as number;
            const y = node.y as number;
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            const kind = normalizeKind((node as Record<string, unknown>).kind);
            const radius = Math.max(
              5.5,
              5.5 + ((node.linkCount as number) || 0) * 1.2,
            );
            const hitRadius = Math.max(10, radius + 6);
            ctx.fillStyle = color;
            traceEntityShape(ctx, kind, x, y, hitRadius);
            ctx.fill();

            const label = String(node.name ?? '');
            if (label && globalScale > 0.35) {
              const fontSize = 11 / Math.max(globalScale || 1, 0.2);
              ctx.font = `500 ${fontSize}px Inter, Sans-Serif`;
              const textWidth = ctx.measureText(label).width;
              const padX = 4 / Math.max(globalScale || 1, 0.2);
              const boxH = fontSize + 4 / Math.max(globalScale || 1, 0.2);
              ctx.fillRect(
                x - textWidth / 2 - padX,
                y + radius + fontSize / 2,
                textWidth + padX * 2,
                boxH,
              );
            }
          }}
          nodeCanvasObject={(node, ctx, globalScale) => {
            const x = node.x as number;
            const y = node.y as number;
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            const nodeId = String(node.id ?? '');
            const label = String(node.name ?? '');
            const kind = normalizeKind((node as Record<string, unknown>).kind);
            const meta = KIND_META[kind];
            const fontSize = 11 / globalScale;
            const radius = Math.max(
              5.5,
              5.5 + ((node.linkCount as number) || 0) * 1.2,
            );
            const isHighlighted =
              !highlightedNodeIds || highlightedNodeIds.has(nodeId);
            const isActiveCenter = activeFocusId === nodeId;
            const nodeAlpha = isHighlighted ? 1 : 0.16;

            ctx.save();
            ctx.globalAlpha = nodeAlpha;

            traceEntityShape(
              ctx,
              kind,
              x,
              y,
              radius + (isActiveCenter ? 4 : 2.5),
            );
            ctx.fillStyle = isDark ? meta.glowDark : meta.glowLight;
            ctx.fill();

            traceEntityShape(ctx, kind, x, y, radius);
            ctx.fillStyle = meta.color;
            ctx.fill();

            const labelAlpha =
              globalScale >= 0.7
                ? 1
                : Math.max(0, (globalScale - 0.35) / 0.35);
            if (label && labelAlpha > 0.01) {
              ctx.font = `500 ${fontSize}px Inter, Sans-Serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = isDark
                ? `rgba(236, 236, 242, ${(0.92 * labelAlpha).toFixed(3)})`
                : `rgba(26, 26, 34, ${(0.85 * labelAlpha).toFixed(3)})`;
              ctx.fillText(label, x, y + radius + fontSize + 2);
            }

            ctx.restore();
          }}
        />
      )}
    </div>
  );
}
