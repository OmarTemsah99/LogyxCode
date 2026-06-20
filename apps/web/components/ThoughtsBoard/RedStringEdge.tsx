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
  label,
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
          stroke: '#6155f5',
          strokeWidth: 3,
          filter: 'drop-shadow(0 0 8px rgba(97, 85, 245, 0.4))',
        }}
        className="react-flow__edge-path animate-pulse"
        d={edgePath}
        markerEnd={markerEnd}
      />
      <circle r="4" fill="#6155f5">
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
          {!data?.isReadOnly && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                data?.onDelete?.();
              }}
              title="Sever Connection"
              aria-label="Sever Connection"
              className="w-8 h-8 bg-[#6155f5] text-white rounded-full flex items-center justify-center hover:bg-[#5044e4] transition-colors shadow-[0_0_15px_rgba(97,85,245,0.5)] border-2 border-white/20 hover:scale-110 active:scale-95 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none focus-visible:ring-[#6155f5]"
            >
              <Scissors className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {label && (
            <div className="mt-2 bg-background/80 backdrop-blur-md px-2 py-0.5 rounded border border-[#6155f5]/20 text-[10px] font-bold text-[#6155f5] uppercase tracking-widest whitespace-nowrap shadow-lg">
              {label}
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
