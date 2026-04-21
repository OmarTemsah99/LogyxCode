'use client';

import React, { memo, useState } from 'react';
import {
  Handle,
  Position,
  NodeProps,
  NodeResizer,
  OnResizeEnd,
} from 'reactflow';
import FokeraEditor from './FokeraEditor';
import { useMutation } from '@apollo/client/react';
import {
  UpdateFokeraContentDocument,
  UpdateFokeraNameDocument,
} from '@/src/gql/graphql';
import { NamingDialog } from './NamingDialog';
import { toast } from 'sonner';
import { useFokeraStore } from '@/store/useFokeraStore';
import { Avatar, AvatarFallback, AvatarGroup } from '@/components/ui/avatar';

const FokeraNode = ({
  data,
  selected,
}: NodeProps<{
  id: string;
  name?: string | null;
  content?: string | unknown;
  thoughtsBoard: { projectId: string | null | undefined };
  onDelete: () => void;
  onResizeEnd: OnResizeEnd;
  isNew?: boolean;
  lockedBy?: string | null;
  lockedByName?: string | null;
  updatePresenceWithBlock?: (blockId: string) => void;
  presence?: { userId: string; name: string }[];
  isReadOnly?: boolean;
}>) => {
  const [updateContent, { loading: isSaving }] = useMutation(
    UpdateFokeraContentDocument,
  );
  const [updateName] = useMutation(UpdateFokeraNameDocument);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [localContent, setLocalContent] = useState<string | unknown>(
    data.content,
  );
  const [isDirty, setIsDirty] = useState(false);
  const setActiveFokeraId = useFokeraStore((s) => s.setActiveFokeraId);

  // Synchronize local content with data from parent if it changes remotely
  React.useEffect(() => {
    setLocalContent(data.content);
    setIsDirty(false);
  }, [data.content]);

  const handleSave = async (contentToSave?: string) => {
    const finalContent =
      contentToSave ?? (typeof localContent === 'string' ? localContent : '');
    try {
      await updateContent({
        variables: {
          id: data.id,
          content: finalContent,
        },
      });
      setIsDirty(false);
      toast.success('Fokera saved');
    } catch (error) {
      console.error('Failed to save Fokera:', error);
      toast.error('Failed to save Fokera');
    }
  };

  const handleContentChange = (newContent: string) => {
    setLocalContent(newContent);
    setIsDirty(true);
  };

  return (
    <div
      className={`w-full h-full relative transition-all ${selected ? 'z-50' : 'z-0'}`}
    >
      <div className="w-full h-full pointer-events-auto">
        <FokeraEditor
          name={data.name}
          initialContent={localContent}
          onChange={handleContentChange}
          onSave={handleSave}
          onDelete={data.onDelete}
          onRename={() => setIsRenameOpen(true)}
          onFocus={() => {
            if (data.isReadOnly) return;
            setActiveFokeraId(data.id);
            data.updatePresenceWithBlock?.(data.id);
          }}
          onBlur={() => {
            if (data.isReadOnly) return;
            setActiveFokeraId(null);
            data.updatePresenceWithBlock?.('');
          }}
          lockedBy={
            data.lockedBy && data.lockedByName
              ? { userId: data.lockedBy, name: data.lockedByName }
              : null
          }
          isSaving={isSaving}
          isDirty={isDirty}
          selected={selected}
          isNew={data.isNew}
          dragHandleClass={`fokera-handle-${data.id}`}
          isReadOnly={data.isReadOnly}
        />
      </div>

      {!data.isReadOnly && (
        <NodeResizer
          color="#6155f5"
          isVisible={selected}
          minWidth={300}
          minHeight={200}
          onResizeEnd={data.onResizeEnd}
          lineStyle={{ border: 'none' }}
          handleClassName="!w-3 !h-3 !bg-[#6155f5] !border-2 !border-white !rounded-full !shadow-[0_0_10px_#6155f5] !opacity-0 hover:!opacity-100 transition-opacity"
        />
      )}

      {/* Connection Handles - Positioned outside the clipping zone */}
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        isConnectable={!data.isReadOnly}
        className={`w-4 h-4 bg-[#6155f5]! border-2! border-white! cursor-crosshair shadow-[0_0_15px_rgba(97,85,245,1)] top-[-8px]! ${!data.isReadOnly ? 'hover:scale-125 transition-transform' : 'opacity-0 pointer-events-none'}`}
        title={!data.isReadOnly ? 'Drag to connect' : undefined}
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        isConnectable={!data.isReadOnly}
        className={`w-4 h-4 bg-[#6155f5]! border-2! border-white! cursor-crosshair shadow-[0_0_15px_rgba(97,85,245,1)] bottom-[-8px]! ${!data.isReadOnly ? 'hover:scale-125 transition-transform' : 'opacity-0 pointer-events-none'}`}
        title={!data.isReadOnly ? 'Drag to connect' : undefined}
      />
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        isConnectable={!data.isReadOnly}
        className={`w-4 h-4 bg-[#6155f5]! border-2! border-white! cursor-crosshair shadow-[0_0_15px_rgba(97,85,245,1)] left-[-8px]! ${!data.isReadOnly ? 'hover:scale-125 transition-transform' : 'opacity-0 pointer-events-none'}`}
        title={!data.isReadOnly ? 'Drag to connect' : undefined}
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        isConnectable={!data.isReadOnly}
        className={`w-4 h-4 bg-[#6155f5]! border-2! border-white! cursor-crosshair shadow-[0_0_15px_rgba(97,85,245,1)] right-[-8px]! ${!data.isReadOnly ? 'hover:scale-125 transition-transform' : 'opacity-0 pointer-events-none'}`}
        title={!data.isReadOnly ? 'Drag to connect' : undefined}
      />

      {/* Presence Badges */}
      {data.presence && data.presence.length > 0 && (
        <AvatarGroup
          className="absolute -top-6 right-0 overflow-hidden px-1"
          data-size="sm"
        >
          {data.presence.map((u) => (
            <Avatar
              key={u.userId}
              size="sm"
              title={u.name}
              className="bg-[#6155f5] text-white text-[8px] font-bold shadow-lg transform hover:scale-110 transition-transform cursor-help"
            >
              <AvatarFallback className="bg-inherit text-inherit">
                {u.name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          ))}
        </AvatarGroup>
      )}

      <NamingDialog
        isOpen={isRenameOpen}
        onClose={() => setIsRenameOpen(false)}
        onConfirm={(newName) => {
          updateName({ variables: { id: data.id, name: newName } });
          setIsRenameOpen(false);
        }}
        title="Rename Fokera"
        placeholder="Enter new fokera name..."
      />
    </div>
  );
};

export default memo(FokeraNode);
