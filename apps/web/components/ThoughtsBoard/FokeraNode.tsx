'use client';

import React, { memo, useState } from 'react';
import {
  Handle,
  Position,
  NodeProps,
  NodeResizer,
  OnResizeEnd,
} from 'reactflow';
import DynamicEditor from '../mdEditor/DynamicEditor';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, GripHorizontal, Pencil } from 'lucide-react';
import { useMutation } from '@apollo/client/react';
import {
  UpdateFokeraContentDocument,
  UpdateFokeraNameDocument,
} from '@/src/gql/graphql';
import { Block } from '@blocknote/core';
import { NamingDialog } from './NamingDialog';

const FokeraNode = ({
  data,
  selected,
}: NodeProps<{
  id: string;
  name?: string | null;
  content?: Block[];
  thoughtsBoard: { projectId: string };
  onDelete: () => void;
  onResizeEnd: OnResizeEnd;
}>) => {
  const [updateContent] = useMutation(UpdateFokeraContentDocument);
  const [updateName] = useMutation(UpdateFokeraNameDocument);
  const [isRenameOpen, setIsRenameOpen] = useState(false);

  const handleContentChange = (blocks: Block[]) => {
    updateContent({
      variables: {
        id: data.id,
        content: blocks,
      },
    });
  };

  return (
    <Card
      className={`w-full h-full shadow-2xl border-border/50 bg-background/80 backdrop-blur-xl flex flex-col group transition-all ${selected ? 'ring-2 ring-pink-500 border-pink-500/50' : ''}`}
    >
      <NodeResizer
        color="#ec4899"
        isVisible={selected}
        minWidth={300}
        minHeight={200}
        onResizeEnd={data.onResizeEnd}
      />

      {/* Top Handle bar */}
      <div className="h-8 shrink-0 bg-secondary/30 border-b border-border/50 flex items-center justify-between px-2 cursor-grab active:cursor-grabbing nodrag rounded-t-xl">
        <div className="flex-1 flex items-center gap-1.5 min-w-0 pr-2">
          <GripHorizontal className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/70 truncate">
            {data.name || 'Untitled Fokera'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={() => setIsRenameOpen(true)}
          >
            <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={data.onDelete}
          >
            <X className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
          </Button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 p-2 overflow-auto rounded-b-xl">
        <DynamicEditor
          initialContent={data.content}
          onChange={handleContentChange}
          projectId={data.thoughtsBoard.projectId}
        />
      </div>

      {/* Connection Handles */}
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        className="w-5 h-5 bg-pink-500! border-2! border-background! cursor-crosshair shadow-[0_0_15px_rgba(236,72,153,1)] hover:scale-125 transition-transform z-50"
        title="Drag to connect"
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className="w-5 h-5 bg-pink-500! border-2! border-background! cursor-crosshair shadow-[0_0_15px_rgba(236,72,153,1)] hover:scale-125 transition-transform z-50"
        title="Drag to connect"
      />
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        className="w-5 h-5 bg-pink-500! border-2! border-background! cursor-crosshair shadow-[0_0_15px_rgba(236,72,153,1)] hover:scale-125 transition-transform z-50"
        title="Drag to connect"
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className="w-5 h-5 bg-pink-500! border-2! border-background! cursor-crosshair shadow-[0_0_15px_rgba(236,72,153,1)] hover:scale-125 transition-transform z-50"
        title="Drag to connect"
      />

      <NamingDialog
        isOpen={isRenameOpen}
        onClose={() => setIsRenameOpen(false)}
        onConfirm={(newName) => {
          updateName({ variables: { id: data.id, name: newName } });
        }}
        title="Rename Fokera"
        placeholder="Enter new fokera name..."
      />
    </Card>
  );
};

export default memo(FokeraNode);
