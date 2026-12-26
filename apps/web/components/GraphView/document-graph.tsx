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
import { Button } from '@/components/ui/button';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
});

export type GraphEntityKind = 'DOCUMENT' | 'FOKERA' | 'BUBBLE' | 'TICKET';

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
  const [enabledKinds, setEnabledKinds] = useState<Record<GraphEntityKind, boolean>>({
    DOCUMENT: true,
    FOKERA: true,
    BUBBLE: true,
    TICKET: true,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods>(null!);
  const hasInitialFitRef = useRef(false);
  const hasSettledFitRef = useRef(false);

  const linkColor = isDark
    ? 'rgba(165, 180, 252, 0.52)'
    : 'rgba(97, 85, 245, 0.35)';
  const labelColor = isDark
    ? 'rgba(236, 236, 242, 0.92)'
    : 'rgba(26, 26, 34, 0.85)';

  const measureContainer = useCallback(() => {
    requestAnimationFrame(() => {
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
    return () => resizeObserver.disconnect();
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

  const graphData = useMemo(() => {
    if (!data?.documentGraph) return null;
    const filteredNodes = data.documentGraph.nodes.filter((n) => {
      const k = normalizeKind((n as Record<string, unknown>).kind);
      return enabledKinds[k];
    });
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

    const links = data.documentGraph.edges
      .filter((e) => allowedIds.has(e.sourceId) && allowedIds.has(e.targetId))
      .map((e) => ({
        source: e.sourceId,
        target: e.targetId,
        relation: (e as Record<string, unknown>).relation ?? 'DOC_TO_DOC',
      }));

    return { nodes, links };
  }, [data?.documentGraph, enabledKinds]);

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

      {/* Interactive Multi-Entity Filter Bar */}
      <div className="pointer-events-auto absolute top-4 left-1/2 z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border border-border bg-card/95 px-3 py-1.5 font-mono text-xs shadow-lg backdrop-blur-md">
        {(Object.keys(KIND_META) as GraphEntityKind[]).map((kind) => {
          const meta = KIND_META[kind];
          const active = enabledKinds[kind];
          return (
            <button
              key={kind}
              type="button"
              onClick={() => toggleKind(kind)}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 transition ${
                active
                  ? 'border-border bg-muted text-foreground font-medium shadow-xs'
                  : 'border-transparent text-muted-foreground opacity-60 hover:opacity-90 hover:bg-muted/40'
              }`}
            >
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-obsidian/20 dark:border-porcelain/25"
                style={{ backgroundColor: meta.color }}
              />
              <span>{meta.label}</span>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                ({kindCounts[kind]})
              </span>
            </button>
          );
        })}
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
          linkColor={() => linkColor}
          linkWidth={1.8}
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
              fgRef.current.zoomToFit(300, 60);
            }
          }}
          onEngineStop={() => {
            if (fgRef.current && !hasSettledFitRef.current) {
              hasSettledFitRef.current = true;
              fgRef.current.zoomToFit(300, 60);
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
            const radius = Math.max(
              5.5,
              5.5 + ((node.linkCount as number) || 0) * 1.2,
            );
            const hitRadius = Math.max(10, radius + 6);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, hitRadius, 0, 2 * Math.PI, false);
            ctx.fill();

            const label = String(node.name ?? '');
            if (label) {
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
            const label = String(node.name ?? '');
            const kind = normalizeKind((node as Record<string, unknown>).kind);
            const meta = KIND_META[kind];
            const fontSize = 11 / globalScale;
            const radius = Math.max(
              5.5,
              5.5 + ((node.linkCount as number) || 0) * 1.2,
            );

            ctx.beginPath();
            ctx.arc(x, y, radius + 2.5, 0, 2 * Math.PI, false);
            ctx.fillStyle = isDark ? meta.glowDark : meta.glowLight;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(x, y, radius, 0, 2 * Math.PI, false);
            ctx.fillStyle = meta.color;
            ctx.fill();

            ctx.font = `500 ${fontSize}px Inter, Sans-Serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = labelColor;
            ctx.fillText(label, x, y + radius + fontSize + 2);
          }}
        />
      )}
    </div>
  );
}
