'use client';

import React, { useCallback, useEffect } from 'react';
import ReactFlow, {
  Background,
  Controls,
  Panel,
  useNodesState,
  useEdgesState,
  Node,
  ReactFlowProvider,
  BackgroundVariant,
  OnConnect,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  ThoughtsBoardDocument,
  UpdateFokeraPositionDocument,
  UpdateThoughtBubblePositionDocument,
  UpdateBoardStringsDocument,
  CreateFokeraDocument,
  CreateThoughtBubbleDocument,
  UpdateThoughtBubbleSizeDocument,
} from '@/src/gql/graphql';
import { Button } from '@/components/ui/button';
import { Plus, Maximize2 } from 'lucide-react';

import FokeraNode from './FokeraNode';
import ThoughtBubbleNode from './ThoughtBubbleNode';
import RedStringEdge from './RedStringEdge';

const nodeTypes = {
  fokera: FokeraNode,
  bubble: ThoughtBubbleNode,
};

const edgeTypes = {
  redstring: RedStringEdge,
};

export const ThoughtsBoard = ({ projectId }: { projectId: string }) => {
  return (
    <ReactFlowProvider>
      <ThoughtsBoardInner projectId={projectId} />
    </ReactFlowProvider>
  );
};

const ThoughtsBoardInner = ({ projectId }: { projectId: string }) => {
  const { data, loading, refetch } = useQuery(ThoughtsBoardDocument, {
    variables: { projectId },
  });

  const [updateFokeraPosition] = useMutation(UpdateFokeraPositionDocument);
  const [updateBubblePosition] = useMutation(
    UpdateThoughtBubblePositionDocument,
  );
  const [updateBubbleSize] = useMutation(UpdateThoughtBubbleSizeDocument);
  const [updateStrings] = useMutation(UpdateBoardStringsDocument);
  const [createFokera] = useMutation(CreateFokeraDocument);
  const [createBubble] = useMutation(CreateThoughtBubbleDocument);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  useEffect(() => {
    if (data?.thoughtsBoard) {
      const board = data.thoughtsBoard;

      const fokeraNodes = board.fokeras.map((f: any) => ({
        id: `fokera-${f.id}`,
        type: 'fokera',
        position: { x: f.positionX, y: f.positionY },
        data: { ...f, thoughtsBoard: board },
      }));

      const bubbleNodes = board.bubbles.map((b: any) => ({
        id: `bubble-${b.id}`,
        type: 'bubble',
        position: { x: b.positionX, y: b.positionY },
        data: {
          ...b,
          onResizeEnd: (event: any, params: any) => {
            updateBubbleSize({
              variables: {
                id: b.id,
                width: params.width,
                height: params.height,
              },
            });
          },
        },
        style: { width: b.width, height: b.height },
      }));

      setNodes([...bubbleNodes, ...fokeraNodes]);

      // Map strings to edges
      const stringEdges = ((board.strings as any[]) || []).map((s: any) => ({
        id: s.id,
        source: `fokera-${s.fromFokeraId}`,
        target: `fokera-${s.toFokeraId}`,
        type: 'redstring',
      }));
      setEdges(stringEdges);
    }
  }, [data, setNodes, setEdges, updateBubbleSize]);

  const onNodeDragStop = useCallback(
    (event: any, node: Node) => {
      const dbId = node.id.split('-')[1];
      if (!dbId) return;

      if (node.id.startsWith('fokera-')) {
        updateFokeraPosition({
          variables: {
            id: dbId,
            positionX: node.position?.x ?? 0,
            positionY: node.position?.y ?? 0,
          },
        });
      } else if (node.id.startsWith('bubble-')) {
        updateBubblePosition({
          variables: {
            id: dbId,
            positionX: node.position?.x ?? 0,
            positionY: node.position?.y ?? 0,
          },
        });
      }
    },
    [updateFokeraPosition, updateBubblePosition],
  );

  const onConnect: OnConnect = useCallback(
    (params) => {
      if (
        params.source?.startsWith('fokera-') &&
        params.target?.startsWith('fokera-')
      ) {
        const fromId = params.source.split('-')[1];
        const toId = params.target.split('-')[1];

        if (!fromId || !toId) return;

        const newString = {
          id: `string-${Date.now()}`,
          fromFokeraId: fromId,
          toFokeraId: toId,
        };

        const currentStrings = (data?.thoughtsBoard?.strings as any[]) || [];
        updateStrings({
          variables: {
            boardId: data!.thoughtsBoard.id,
            strings: [...currentStrings, newString],
          },
        });
      }
    },
    [data, updateStrings],
  );

  const handleAddFokera = async () => {
    if (!data?.thoughtsBoard?.id) return;
    await createFokera({
      variables: {
        thoughtsBoardId: data.thoughtsBoard.id,
        positionX: Math.random() * 500,
        positionY: Math.random() * 500,
      },
    });
    refetch();
  };

  const handleAddBubble = async () => {
    if (!data?.thoughtsBoard?.id) return;
    await createBubble({
      variables: {
        thoughtsBoardId: data.thoughtsBoard.id,
        positionX: Math.random() * 200,
        positionY: Math.random() * 200,
      },
    });
    refetch();
  };

  if (loading)
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        Loading Board...
      </div>
    );

  return (
    <div className="w-full h-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls />
        <Panel position="bottom-right" className="flex gap-2 p-4">
          <Button
            size="sm"
            variant="secondary"
            className="bg-background/80 backdrop-blur-md shadow-lg border-border/50 hover:bg-pink-500/10 hover:text-pink-500 transition-all"
            onClick={handleAddFokera}
          >
            <Plus className="mr-2 h-4 w-4" /> Add Fokera
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="bg-background/80 backdrop-blur-md shadow-lg border-border/50 hover:bg-purple-500/10 hover:text-purple-500 transition-all"
            onClick={handleAddBubble}
          >
            <Maximize2 className="mr-2 h-4 w-4" /> Add Bubble
          </Button>
        </Panel>
      </ReactFlow>
    </div>
  );
};
