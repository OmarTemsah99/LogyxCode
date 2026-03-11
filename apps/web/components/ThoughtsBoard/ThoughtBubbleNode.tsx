'use client';

import React, { memo, useState } from 'react';
import { NodeProps, NodeResizer } from 'reactflow';
import { useMutation } from '@apollo/client/react';
import { UpdateThoughtBubbleDocument } from '@/src/gql/graphql';
import { Button } from '@/components/ui/button';

import { Pencil, X } from 'lucide-react';
import { NamingDialog } from './NamingDialog';

const ThoughtBubbleNode = ({ data, selected }: NodeProps) => {
  const [updateBubble] = useMutation(UpdateThoughtBubbleDocument);
  const [isRenameOpen, setIsRenameOpen] = useState(false);

  return (
    <div 
      className={`relative w-full h-full rounded-[40px] border-2 border-dashed transition-all pointer-events-none ${
        selected ? 'border-primary bg-primary/5' : 'border-muted-foreground/20 bg-muted/5'
      }`}
      style={{
          boxShadow: selected ? '0 0 20px rgba(var(--primary), 0.1)' : 'none',
      }}
    >
      <div className="pointer-events-auto">
        <NodeResizer 
          color="#ff0072" 
          isVisible={selected} 
          minWidth={200} 
          minHeight={200}
          onResizeEnd={data.onResizeEnd}
        />
      </div>
      
      <div className="absolute -top-10 left-6 flex items-center gap-2 group/title bubble-header cursor-grab active:cursor-grabbing pointer-events-auto">
        <span className="text-xl font-bold bg-linear-to-r from-pink-500 to-purple-500 bg-clip-text text-transparent px-0 py-1 uppercase tracking-wider">
          {data.label || 'New Thought Bubble'}
        </span>
        <Button 
          variant="ghost" 
          size="icon-sm" 
          className="h-8 w-8 opacity-0 group-hover/title:opacity-100 transition-opacity"
          onClick={() => setIsRenameOpen(true)}
        >
          <Pencil className="w-4 h-4 text-purple-500" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon-sm" 
          className="h-8 w-8 opacity-0 group-hover/title:opacity-100 transition-opacity ml-auto"
          onClick={data.onDelete}
        >
          <X className="w-4 h-4 text-muted-foreground hover:text-destructive" />
        </Button>
      </div>

      <NamingDialog
        isOpen={isRenameOpen}
        onClose={() => setIsRenameOpen(false)}
        onConfirm={(newLabel) => {
            updateBubble({ variables: { id: data.id, label: newLabel } });
        }}
        title="Rename Thought Bubble"
        placeholder="Enter new bubble label..."
      />

      {/* Decorative pulse icons */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-pink-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-purple-500/10 rounded-full blur-3xl animate-pulse delay-1000" />
      </div>
    </div>
  );
};

export default memo(ThoughtBubbleNode);
