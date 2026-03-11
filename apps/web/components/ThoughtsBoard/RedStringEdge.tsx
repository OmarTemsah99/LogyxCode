'use client';

import React from 'react';
import { EdgeProps, getSimpleBezierPath, EdgeLabelRenderer } from 'reactflow';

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
    </>
  );
}
