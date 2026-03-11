'use client';

import React from 'react';
import { EdgeProps, getSimpleBezierPath, EdgeLabelRenderer } from 'reactflow';
import { Scissors } from 'lucide-react';

export default function RedStringEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getSimpleBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <path
        id={id}
        style={{
          ...style,
          stroke: '#ef4444', // red-500
          strokeWidth: 3,
          filter: 'drop-shadow(0 0 8px rgba(239, 68, 68, 0.4))',
        }}
        className="react-flow__edge-path animate-pulse"
        d={edgePath}
        markerEnd={markerEnd}
      />
      <circle r="4" fill="#ef4444">
        <animateMotion dur="3s" repeatCount="indefinite" path={edgePath} />
      </circle>
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            zIndex: 1000,
          }}
          className="nodrag nopan"
        >
          <button
            onClick={(event) => {
              event.stopPropagation();
              data?.onDelete?.();
            }}
            title="Sever Connection"
            className="w-7 h-7 bg-pink-500 text-white rounded-full flex items-center justify-center hover:bg-pink-600 transition-colors shadow-[0_0_15px_rgba(236,72,153,0.5)] border-2 border-white/20 hover:scale-110 active:scale-95"
          >
            <Scissors className="w-4 h-4" />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
