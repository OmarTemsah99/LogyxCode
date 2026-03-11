'use client';

import React, { memo } from 'react';
import { NodeProps, NodeResizer } from 'reactflow';

const ThoughtBubbleNode = ({ data, selected }: NodeProps) => {
  return (
    <div 
      className={`relative w-full h-full rounded-[40px] border-2 border-dashed transition-all ${
        selected ? 'border-primary bg-primary/5' : 'border-muted-foreground/20 bg-muted/5'
      }`}
      style={{
          boxShadow: selected ? '0 0 20px rgba(var(--primary), 0.1)' : 'none',
      }}
    >
      <NodeResizer 
        color="#ff0072" 
        isVisible={selected} 
        minWidth={200} 
        minHeight={200}
        onResizeEnd={data.onResizeEnd}
      />
      
      <div className="absolute -top-10 left-6">
        <span className="text-xl font-bold bg-linear-to-r from-pink-500 to-purple-500 bg-clip-text text-transparent">
          {data.label || 'New Thought Bubble'}
        </span>
      </div>

      {/* Decorative pulse icons */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-pink-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-purple-500/10 rounded-full blur-3xl animate-pulse delay-1000" />
      </div>
    </div>
  );
};

export default memo(ThoughtBubbleNode);
