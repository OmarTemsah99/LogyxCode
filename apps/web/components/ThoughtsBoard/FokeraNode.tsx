'use client';

import React, { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import DynamicEditor from '../mdEditor/DynamicEditor';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, GripHorizontal } from 'lucide-react';
import { useMutation } from '@apollo/client/react';
import { UpdateFokeraContentDocument } from '@/src/gql/graphql';
import { Block } from '@blocknote/core';

const FokeraNode = ({ data, selected }: NodeProps) => {
  const [updateContent] = useMutation(UpdateFokeraContentDocument);

  const handleContentChange = (blocks: Block[]) => {
    updateContent({
      variables: {
        id: data.id,
        content: blocks,
      },
    });
  };

  return (
    <Card className={`w-[300px] min-h-[150px] shadow-2xl border-border/50 bg-background/80 backdrop-blur-xl flex flex-col group overflow-hidden transition-all ${selected ? 'ring-2 ring-pink-500 border-pink-500/50' : ''}`}>
      {/* Top Handle bar */}
      <div className="h-8 shrink-0 bg-secondary/30 border-b border-border/50 flex items-center justify-between px-2 cursor-grab active:cursor-grabbing nodrag">
        <div className="flex items-center gap-1.5">
          <GripHorizontal className="w-3.5 h-3.5 text-muted-foreground/50" />
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/70">Fokera</span>
        </div>
        <div className="flex items-center gap-1">
             <Button variant="ghost" size="icon-sm" className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity">
                <X className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
             </Button>
        </div>
      </div>
      
      {/* Content Area */}
      <div className="flex-1 p-2 overflow-auto">
        <DynamicEditor
          initialContent={data.content as any}
          onChange={handleContentChange}
          projectId={data.thoughtsBoard.projectId}
        />
      </div>

      {/* Connection Handles */}
      <Handle type="target" position={Position.Top} className="w-2 h-2 bg-pink-500! border-2! border-background!" />
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 bg-pink-500! border-2! border-background!" />
      <Handle type="target" position={Position.Left} className="w-2 h-2 bg-pink-500! border-2! border-background!" />
      <Handle type="source" position={Position.Right} className="w-2 h-2 bg-pink-500! border-2! border-background!" />
    </Card>
  );
};

export default memo(FokeraNode);
