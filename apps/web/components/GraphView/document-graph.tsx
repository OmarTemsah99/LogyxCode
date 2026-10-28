'use client';

import { useQuery } from '@apollo/client/react';
import { DocumentGraphDocument } from '@/src/gql/graphql';
import { ForceGraphMethods } from 'react-force-graph-2d';
import dynamic from 'next/dynamic';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useTheme } from 'next-themes';
import { useWorkspace } from '@/components/workspace-context';
import LogyxLoader from '@/components/Loaders/LogyxLoader';

/**
 * Dynamically import ForceGraph2D to prevent SSR (Server-Side Rendering) issues,
 * as the library requires access to the browser's `window` and `canvas` API.
 */
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
});

/**
 * @interface DocumentGraphViewProps
 * @property {string} [projectId] - The unique identifier of the project to fetch graph data for.
 * @property {function} onSelectDocument - Callback triggered when a graph node is clicked.
 */
interface DocumentGraphViewProps {
  projectId?: string;
  onSelectDocument: (id: string) => void;
}

/**
 * DocumentGraphView Component
 *
 * Renders an interactive, force-directed 2D graph representing document relationships.
 * Features include:
 * - Responsive resizing via ResizeObserver.
 * - Theme-aware styling (Dark/Light mode support).
 * - Custom Canvas rendering for nodes and labels.
 * - Automatic zoom-to-fit on simulation engine stop.
 *
 * @component
 * @example
 * <DocumentGraphView projectId="123" onSelectDocument={(id) => {}} />
 */
export default function DocumentGraphView({
  projectId,
  onSelectDocument,
}: DocumentGraphViewProps) {
  const { workspaceId } = useWorkspace();
  /** GraphQL query to fetch nodes and edges */
  const { data, loading } = useQuery(DocumentGraphDocument, {
    variables: { workspaceId: workspaceId ?? '', projectId: projectId || '' },
    skip: !projectId || !workspaceId,
    fetchPolicy: 'cache-and-network',
  });

  const { theme, resolvedTheme } = useTheme();
  const currentTheme = resolvedTheme || theme;
  const isDark = currentTheme === 'dark';

  /**
   * @state dimensions - Tracks the parent container's width and height for responsive graph scaling.
   * Initialized to 0 so the graph doesn't render with a stale hardcoded size before measurement.
   */
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  /**
   * @ref containerRef - Attached to the outermost wrapper div, which is always rendered
   * (even during loading). This ensures the ResizeObserver is set up immediately on
   * mount, before data has loaded, so dimensions are correct by the time the graph renders.
   */
  const containerRef = useRef<HTMLDivElement>(null);

  /** @ref fgRef - Access to the force-graph instance methods (zoom, d3 forces) */
  const fgRef = useRef<ForceGraphMethods>(null!);

  /** @ref hasInitialFitRef - Ensures zoomToFit runs once on initial settle without reordering nodes */
  const hasInitialFitRef = useRef(false);

  // --- Theme-aware Styling Constants ---
  const nodeColor = '#6155f5';
  const nodeShadowColor = isDark
    ? 'rgba(97, 85, 245, 0.32)'
    : 'rgba(97, 85, 245, 0.18)';
  const linkColor = isDark
    ? 'rgba(165, 180, 252, 0.52)'
    : 'rgba(97, 85, 245, 0.35)';
  const labelColor = isDark ? 'rgba(255, 255, 255, 0.92)' : 'rgba(0, 0, 0, 0.75)';

  /**
   * Measures the container and updates dimensions state.
   * Uses requestAnimationFrame to defer until after the browser has painted,
   * ensuring accurate dimensions even on the very first render.
   */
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

  /**
   * Effect: Handles container resizing.
   *
   * Key fix: containerRef is now on the outermost div (always rendered), so this
   * effect correctly measures dimensions on first mount — before data has loaded.
   * The graph then renders with the right size as soon as data arrives.
   */
  useEffect(() => {
    // Initial measurement deferred to after paint
    measureContainer();

    const resizeObserver = new ResizeObserver(() => {
      measureContainer();
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => resizeObserver.disconnect();
  }, [measureContainer]);

  /**
   * Memoized graphData with deterministic initial radial coordinates around the hub node
   * so the force simulation settles smoothly in a single pass without reordering twice.
   */
  const graphData = useMemo(() => {
    if (!data?.documentGraph) return null;
    const rawNodes = data.documentGraph.nodes;
    const total = rawNodes.length;
    // Place the highest-degree node at (0,0) and distribute peers evenly on a circle
    let hubIndex = 0;
    let maxLinks = -1;
    rawNodes.forEach((n, idx) => {
      if ((n.linkCount ?? 0) > maxLinks) {
        maxLinks = n.linkCount ?? 0;
        hubIndex = idx;
      }
    });

    let ringIdx = 0;
    const ringCount = Math.max(1, total - 1);
    const radius = 145;

    const nodes = rawNodes.map((n, idx) => {
      if (idx === hubIndex) {
        return { ...n, x: 0, y: 0 };
      }
      const angle = (2 * Math.PI * ringIdx) / ringCount - Math.PI / 4;
      ringIdx += 1;
      return {
        ...n,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      };
    });

    const links = data.documentGraph.edges.map((e) => ({
      source: e.sourceId,
      target: e.targetId,
    }));

    return { nodes, links };
  }, [data?.documentGraph]);

  /**
   * @state showLoader - Only surface the loader when a cold fetch takes noticeably long,
   * avoiding a loader flash on fast responses or background (cache-and-network) refreshes.
   */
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
  }, [graphData]);

  if (!projectId) return null;

  return (
    /*
     * containerRef is now always attached here — not inside a conditional branch.
     * This means ResizeObserver starts measuring immediately on mount, so dimensions
     * are ready by the time the graph needs to render after data loads.
     */
    <div ref={containerRef} className="w-full h-full overflow-hidden relative">
      <div
        className="absolute inset-0 pointer-events-none opacity-50"
        style={{
          backgroundImage: `radial-gradient(#6155f5 1.5px, transparent 1.5px)`,
          backgroundSize: '25px 25px',
        }}
      />
      {showLoader && <LogyxLoader isLoading={isColdLoading} fullScreen={false} />}

      {graphData && dimensions.width > 0 && (
        <ForceGraph2D
          ref={fgRef}
          width={dimensions.width}
          height={dimensions.height}
          graphData={graphData}
          nodeId="id"
          nodeLabel="name"
          nodeColor={() => nodeColor}
          linkColor={() => linkColor}
          linkWidth={1.8}
          linkDirectionalArrowLength={4.5}
          linkDirectionalArrowRelPos={1}
          cooldownTicks={50}
          d3AlphaDecay={0.06}
          /**
           * Configure D3 forces and initial fixed camera framing on the very first tick
           * so the view never jumps or changes when the simulation stops.
           */
          onEngineTick={() => {
            if (fgRef.current && !hasInitialFitRef.current) {
              hasInitialFitRef.current = true;
              fgRef.current.d3Force('charge')?.strength(-320);
              fgRef.current.d3Force('center')?.strength(0.06);
              const linkForce = fgRef.current.d3Force('link') as
                | { distance?: (d: number) => void }
                | undefined;
              linkForce?.distance?.(135);
              fgRef.current.centerAt(0, 0, 0);
              fgRef.current.zoom(1.35, 0);
            }
          }}
          onNodeClick={(node: Record<string, unknown>) =>
            onSelectDocument(node.id as string)
          }
          /**
           * Custom Node Rendering Logic
           * Paints a shadow, a primary circle (scaled by link count), and a label below the node.
           *
           * @param {Record<string, any>} node - The node object being drawn.
           * @param {CanvasRenderingContext2D} ctx - The HTML5 Canvas context.
           * @param {number} globalScale - Current zoom level.
           */
          nodeCanvasObject={(node, ctx, globalScale) => {
            const label = node.name as string;
            const fontSize = 11 / globalScale;
            // Calculate radius based on document importance (link count)
            const radius = Math.max(
              5,
              5 + ((node.linkCount as number) || 0) * 1.2,
            );

            // 1. Draw Node shadow/glow
            ctx.beginPath();
            ctx.arc(
              node.x as number,
              node.y as number,
              radius + 2,
              0,
              2 * Math.PI,
              false,
            );
            ctx.fillStyle = nodeShadowColor;
            ctx.fill();

            // 2. Draw Main node circle
            ctx.beginPath();
            ctx.arc(
              node.x as number,
              node.y as number,
              radius,
              0,
              2 * Math.PI,
              false,
            );
            ctx.fillStyle = nodeColor;
            ctx.fill();

            // 3. Draw Label (positioned below node)
            ctx.font = `500 ${fontSize}px Inter, Sans-Serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = labelColor;
            ctx.fillText(
              label,
              node.x as number,
              (node.y as number) + radius + fontSize + 2,
            );
          }}
        />
      )}
    </div>
  );
}
