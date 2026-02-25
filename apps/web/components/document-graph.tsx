'use client';

import { useQuery } from '@apollo/client/react';
import { DocumentGraphDocument } from '@/src/gql/graphql';
import dynamic from 'next/dynamic';
import { useEffect, useState, useRef } from 'react';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
});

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
    <div
      ref={containerRef}
      className="w-full h-full bg-[#0f0f0f] rounded-lg overflow-hidden border border-border"
    >
      <ForceGraph2D
        width={dimensions.width}
        height={dimensions.height}
        graphData={graphData}
        nodeId="id"
        nodeLabel="name"
        nodeColor={() => '#6366f1'}
        linkColor={() => '#4f4f4f'}
        linkDirectionalArrowLength={4}
        linkDirectionalArrowRelPos={1}
        onNodeClick={(node: Record<string, unknown>) =>
          onSelectDocument(node.id as string)
        }
        nodeCanvasObject={(node: Record<string, unknown>, ctx, globalScale) => {
          const label = node.name as string;
          const fontSize = 12 / globalScale;
          const radius = Math.max(
            4,
            4 + ((node.linkCount as number) || 0) * 1.5,
          );

          ctx.beginPath();
          ctx.arc(
            node.x as number,
            node.y as number,
            radius,
            0,
            2 * Math.PI,
            false,
          );
          ctx.fillStyle = '#6366f1';
          ctx.fill();

          ctx.font = `${fontSize}px Sans-Serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.fillText(
            label,
            node.x as number,
            (node.y as number) + radius + fontSize,
          );
        }}
      />
    </div>
  );
}
