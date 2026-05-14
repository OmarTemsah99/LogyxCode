'use client';

import React, { memo, useState } from 'react';
import { NodeProps, NodeResizer, OnResizeEnd } from 'reactflow';
import { useMutation } from '@apollo/client/react';
import { UpdateThoughtBubbleDocument } from '@/src/gql/graphql';
import { Button } from '@/components/ui/button';

import { Pencil, Trash2 } from 'lucide-react';
import { NamingDialog } from './NamingDialog';
import { toast } from 'sonner';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const ThoughtBubbleNode = ({
  data,
  selected,
}: NodeProps<{
  id: string;
  label?: string | null;
  onDelete: () => void;
  onResizeEnd: OnResizeEnd;
  isReadOnly?: boolean;
}>) => {
  const [updateBubble, { loading: isRenaming }] = useMutation(UpdateThoughtBubbleDocument);
  const [isRenameOpen, setIsRenameOpen] = useState(false);

  return (
    <div
      className={`relative w-full h-full rounded-[40px] border-2 border-dashed transition-all pointer-events-none ${
        selected
          ? 'border-[#6155f5] bg-[#6155f5]/5'
          : 'border-muted-foreground/20 bg-muted/10'
      }`}
      style={{
        boxShadow: selected ? '0 0 20px rgba(97, 85, 245, 0.1)' : 'none',
      }}
    >
      {!data.isReadOnly && (
        <div className="pointer-events-auto">
          <NodeResizer
            color="#6155f5"
            isVisible={selected}
            minWidth={200}
            minHeight={200}
            onResizeEnd={data.onResizeEnd}
          />
        </div>
      )}

      <div
        className={`absolute -top-10 left-6 flex items-center gap-2 group/title group-focus-within:opacity-100 bubble-header cursor-grab active:cursor-grabbing pointer-events-auto bubble-handle-${data.id} z-50`}
      >
        <span className="text-xl font-bold text-[#6155f5] px-0 py-1 uppercase tracking-wider">
          {data.label || 'New Thought Bubble'}
        </span>
        {!data.isReadOnly && (
          <TooltipProvider delayDuration={300}>
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Rename thought bubble"
                    className="h-8 w-8 opacity-0 hover:text-primary group-hover/title:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:outline-none transition-opacity nodrag"
                    onClick={() => setIsRenameOpen(true)}
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Rename thought bubble</p>
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete thought bubble"
                    className="h-8 w-8 opacity-0 hover:text-destructive group-hover/title:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:outline-none transition-opacity ml-auto nodrag"
                    onClick={data.onDelete}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Delete thought bubble</p>
                </TooltipContent>
              </Tooltip>
            </>
          </TooltipProvider>
        )}
      </div>

      <NamingDialog
        isOpen={isRenameOpen}
        onClose={() => setIsRenameOpen(false)}
        isLoading={isRenaming}
        onConfirm={async (newLabel) => {
          try {
            await updateBubble({ variables: { id: data.id, label: newLabel } });
            toast.success('Bubble renamed successfully');
            setIsRenameOpen(false);
          } catch {
            toast.error('Failed to rename bubble');
          }
        }}
        title="Rename Thought Bubble"
        placeholder="Enter new bubble label..."
      />

      {/* Decorative Brand Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-10">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#6155f5]/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-[#6155f5]/20 rounded-full blur-3xl" />
      </div>
    </div>
  );
};

export default memo(ThoughtBubbleNode);
