'use client';

import { useQuery } from '@apollo/client/react';
import { DocumentGraphDocument } from '@/src/gql/graphql';
import { ForceGraphMethods } from 'react-force-graph-2d';
import dynamic from 'next/dynamic';
import { useEffect, useState, useRef } from 'react';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
});

/**
 * @function DocumentGraphView
 * @description Renders a force-directed 2D graph representing document relationships within a project.
 * Uses `react-force-graph-2d` for visualization.
 *
 * Features:
 * - Dynamic Resizing: Automatically scales to fit its container using `ResizeObserver`.
 * - Responsive Sizing: Nodes scale in size based on the number of links (`linkCount`).
 * - Interactive: Clicking a document node triggers the `onSelectDocument` callback for navigation.
 *
 * @param {Object} props - Component properties.
 * @param {string} props.projectId - The ID of the current project to fetch graph data for.
 * @param {(id: string) => void} props.onSelectDocument - Callback triggered when a node is clicked.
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

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods>(null!);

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
        nodeColor={() => '#818cf8'}
        linkColor={() => 'rgba(255, 255, 255, 0.1)'}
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

          // Node shadow
          ctx.beginPath();
          ctx.arc(
            node.x as number,
            node.y as number,
            radius + 2,
            0,
            2 * Math.PI,
            false,
          );
          ctx.fillStyle = 'rgba(129, 140, 248, 0.2)';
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
          ctx.fillStyle = '#818cf8';
          ctx.fill();

          // Label
          ctx.font = `500 ${fontSize}px Inter, Sans-Serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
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
