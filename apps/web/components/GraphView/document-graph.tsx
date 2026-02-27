'use client';

import { useQuery } from '@apollo/client/react';
import { DocumentGraphDocument } from '@/src/gql/graphql';
import { ForceGraphMethods } from 'react-force-graph-2d';
import dynamic from 'next/dynamic';
import { useEffect, useState, useRef } from 'react';
import { useTheme } from 'next-themes';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
});

/**
 * @function DocumentGraphView
 * @description Renders a force-directed 2D graph representing document relationships within a project.
 * Uses `react-force-graph-2d` for visualization.
 */
export default function DocumentGraphView({
  projectId,
  onSelectDocument,
}: {
  projectId?: string;
  onSelectDocument: (id: string) => void;
}) {
  const { data, loading } = useQuery(DocumentGraphDocument, {
    variables: { projectId: projectId || '' },
    skip: !projectId,
  });

  const { theme, resolvedTheme } = useTheme();
  const currentTheme = resolvedTheme || theme;
  const isDark = currentTheme === 'dark';

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods>(null!);

  // Theme-aware colors
  const nodeColor = '#6155f5'; // Using brand primary
  const nodeShadowColor = isDark
    ? 'rgba(97, 85, 245, 0.2)'
    : 'rgba(97, 85, 245, 0.15)';
  const linkColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
  const labelColor = isDark ? 'rgba(255, 255, 255, 0.9)' : 'rgba(0, 0, 0, 0.7)';

  useEffect(() => {
    if (containerRef.current) {
      setDimensions({
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
      });
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDimensions({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => resizeObserver.disconnect();
  }, []);

  if (!projectId) return null;
  if (loading)
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        Loading graph...
      </div>
    );
  if (!data?.documentGraph) return null;

  const graphData = {
    nodes: data.documentGraph.nodes.map((n) => ({ ...n })),
    links: data.documentGraph.edges.map((e) => ({
      source: e.sourceId,
      target: e.targetId,
    })),
  };

  return (
    <div ref={containerRef} className="w-full h-full overflow-hidden">
      <ForceGraph2D
        ref={fgRef}
        width={dimensions.width}
        height={dimensions.height}
        graphData={graphData}
        nodeId="id"
        nodeLabel="name"
        nodeColor={() => nodeColor}
        linkColor={() => linkColor}
        linkDirectionalArrowLength={3}
        linkDirectionalArrowRelPos={1}
        onEngineStop={() => {
          if (fgRef.current) {
            fgRef.current.d3Force('charge')?.strength(-200);
            fgRef.current.d3Force('center')?.strength(0.05);
            fgRef.current.zoomToFit(400, 50);
          }
        }}
        onNodeClick={(node: Record<string, unknown>) =>
          onSelectDocument(node.id as string)
        }
        nodeCanvasObject={(node: Record<string, unknown>, ctx, globalScale) => {
          const label = node.name as string;
          const fontSize = 11 / globalScale;
          const radius = Math.max(
            5,
            5 + ((node.linkCount as number) || 0) * 1.2,
          );

          // Node shadow/glow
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

          // Main node circle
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

          // Label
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
    </div>
  );
}
