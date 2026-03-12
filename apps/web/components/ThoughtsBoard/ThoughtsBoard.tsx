'use client';

import { Button } from '@/components/ui/button';
import {
  AssignFokeraToBubbleDocument,
  CreateFokeraDocument,
  CreateThoughtBubbleDocument,
  DeleteFokeraDocument,
  DeleteThoughtBubbleDocument,
  RedStringInput,
  ThoughtsBoardDocument,
  ThoughtsBoardQuery,
  UpdateBoardStringsDocument,
  UpdateFokeraPositionDocument,
  UpdateFokeraSizeDocument,
  UpdateThoughtBubblePositionDocument,
  UpdateThoughtBubbleSizeDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery } from '@apollo/client/react';
import { Plus } from 'lucide-react';
import React, { useCallback, useEffect } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Node,
  OnConnect,
  OnResizeEnd,
  Panel,
  ReactFlowProvider,
  SmoothStepEdge,
  StepEdge,
  StraightEdge,
  useEdgesState,
  useNodesState,
} from 'reactflow';
import 'reactflow/dist/style.css';

import FokeraNode from './FokeraNode';
import { NamingDialog } from './NamingDialog';
import RedStringEdge from './RedStringEdge';
import ThoughtBubbleNode from './ThoughtBubbleNode';
import LogyxLoader from '@/components/Loaders/LogyxLoader';

const nodeTypes = {
  fokera: FokeraNode,
  bubble: ThoughtBubbleNode,
};

const edgeTypes = {
  redstring: RedStringEdge,
  step: StepEdge,
  straight: StraightEdge,
  smoothstep: SmoothStepEdge,
};

export const ThoughtsBoard = ({ projectId }: { projectId: string }) => {
  return (
    <ReactFlowProvider>
      <ThoughtsBoardInner projectId={projectId} />
    </ReactFlowProvider>
  );
};

const ThoughtsBoardInner = ({ projectId }: { projectId: string }) => {
  const { data, loading } = useQuery(ThoughtsBoardDocument, {
    variables: { projectId },
  });

  const [updateFokeraPosition] = useMutation(UpdateFokeraPositionDocument);
  const [updateBubblePosition] = useMutation(
    UpdateThoughtBubblePositionDocument,
  );
  const [updateBubbleSize] = useMutation(UpdateThoughtBubbleSizeDocument);
  const [updateFokeraSize] = useMutation(UpdateFokeraSizeDocument);
  const [assignFokera] = useMutation(AssignFokeraToBubbleDocument);
  const [updateStrings] = useMutation(UpdateBoardStringsDocument);
  const [createFokera, { loading: isCreatingFokera }] = useMutation(
    CreateFokeraDocument,
    {
      update(cache, { data: mutationData }) {
        const newFokera = mutationData?.createFokera;
        if (!newFokera) return;

        const existing = cache.readQuery<ThoughtsBoardQuery>({
          query: ThoughtsBoardDocument,
          variables: { projectId },
        });

        if (existing?.thoughtsBoard) {
          cache.writeQuery({
            query: ThoughtsBoardDocument,
            variables: { projectId },
            data: {
              thoughtsBoard: {
                ...existing.thoughtsBoard,
                fokeras: [...existing.thoughtsBoard.fokeras, newFokera],
              },
            },
          });
        }
      },
    },
  );

  const [createBubble, { loading: isCreatingBubble }] = useMutation(
    CreateThoughtBubbleDocument,
    {
      update(cache, { data: mutationData }) {
        const newBubble = mutationData?.createThoughtBubble;
        if (!newBubble) return;

        const existing = cache.readQuery<ThoughtsBoardQuery>({
          query: ThoughtsBoardDocument,
          variables: { projectId },
        });

        if (existing?.thoughtsBoard) {
          cache.writeQuery({
            query: ThoughtsBoardDocument,
            variables: { projectId },
            data: {
              thoughtsBoard: {
                ...existing.thoughtsBoard,
                bubbles: [...existing.thoughtsBoard.bubbles, newBubble],
              },
            },
          });
        }
      },
    },
  );

  const [deleteFokera] = useMutation(DeleteFokeraDocument, {
    update(cache, _data, { variables }) {
      const existing = cache.readQuery<ThoughtsBoardQuery>({
        query: ThoughtsBoardDocument,
        variables: { projectId },
      });

      if (existing?.thoughtsBoard) {
        cache.writeQuery({
          query: ThoughtsBoardDocument,
          variables: { projectId },
          data: {
            thoughtsBoard: {
              ...existing.thoughtsBoard,
              fokeras: existing.thoughtsBoard.fokeras.filter(
                (f) => f.id !== variables?.id,
              ),
              strings: variables?.strings,
            },
          },
        });
      }
    },
  });

  const [deleteBubble] = useMutation(DeleteThoughtBubbleDocument, {
    update(cache, _data, { variables }) {
      const existing = cache.readQuery<ThoughtsBoardQuery>({
        query: ThoughtsBoardDocument,
        variables: { projectId },
      });

      if (existing?.thoughtsBoard) {
        cache.writeQuery({
          query: ThoughtsBoardDocument,
          variables: { projectId },
          data: {
            thoughtsBoard: {
              ...existing.thoughtsBoard,
              bubbles: existing.thoughtsBoard.bubbles.filter(
                (b) => b.id !== variables?.id,
              ),
            },
          },
        });
      }
    },
  });

  const [namingConfig, setNamingConfig] = React.useState<{
    isOpen: boolean;
    type: 'fokera' | 'bubble';
  }>({ isOpen: false, type: 'fokera' });

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const handleDeleteFokera = useCallback(
    async (id: string) => {
      if (!data?.thoughtsBoard?.id) return;

      // Filter out strings connected to this fokera
      const currentStrings =
        (data.thoughtsBoard.strings as RedStringInput[]) || [];
      const updatedStrings = currentStrings.filter(
        (s) => s.fromFokeraId !== id && s.toFokeraId !== id,
      );

      await deleteFokera({
        variables: {
          id,
          boardId: data.thoughtsBoard.id,
          strings: updatedStrings,
        },
      });
    },
    [data, deleteFokera],
  );

  const handleDeleteString = useCallback(
    async (stringId: string) => {
      if (!data?.thoughtsBoard?.id) return;

      const currentStrings =
        (data.thoughtsBoard.strings as RedStringInput[]) || [];
      const updatedStrings = currentStrings
        .filter((s) => s.id !== stringId)
        .map((s) => ({
          id: s.id,
          fromFokeraId: s.fromFokeraId,
          toFokeraId: s.toFokeraId,
          sourceHandle: s.sourceHandle,
          targetHandle: s.targetHandle,
        }));

      await updateStrings({
        variables: {
          boardId: data.thoughtsBoard.id,
          strings: updatedStrings,
        },
      });
    },
    [data, updateStrings],
  );

  const handleDeleteBubble = useCallback(
    async (id: string) => {
      if (!data?.thoughtsBoard?.id) return;

      await deleteBubble({
        variables: {
          id,
          deleteFokeras: false, // Keep fokeras, just ungroup them
        },
      });
    },
    [data, deleteBubble],
  );

  useEffect(() => {
    if (data?.thoughtsBoard) {
      const board = data.thoughtsBoard;

      const fokeraNodes = board.fokeras.map((f) => ({
        id: `fokera-${f.id}`,
        type: 'fokera',
        position: { x: f.positionX, y: f.positionY },
        data: {
          ...f,
          thoughtsBoard: board,
          onDelete: () => handleDeleteFokera(f.id),
          onResizeEnd: ((_event, params) => {
            updateFokeraSize({
              variables: {
                id: f.id,
                width: params.width,
                height: params.height,
              },
            });
          }) as OnResizeEnd,
        },
        style: { width: f.width, height: f.height },
        zIndex: 10,
        dragHandle: '.fokera-footer',
      }));

      const bubbleNodes = board.bubbles.map((b) => ({
        id: `bubble-${b.id}`,
        type: 'bubble',
        position: { x: b.positionX, y: b.positionY },
        data: {
          ...b,
          onDelete: () => handleDeleteBubble(b.id),
          onResizeEnd: ((_event, params) => {
            updateBubbleSize({
              variables: {
                id: b.id,
                width: params.width,
                height: params.height,
              },
            });
          }) as OnResizeEnd,
        },
        style: { width: b.width, height: b.height },
        zIndex: 1,
        dragHandle: '.bubble-header',
      }));

      setNodes([...bubbleNodes, ...fokeraNodes]);

      // Map strings to edges
      const stringEdges = ((board.strings as RedStringInput[]) || []).map(
        (s) => ({
          id: s.id,
          source: `fokera-${s.fromFokeraId}`,
          target: `fokera-${s.toFokeraId}`,
          sourceHandle: s.sourceHandle,
          targetHandle: s.targetHandle,
          type: 'redstring',
          data: {
            onDelete: () => handleDeleteString(s.id),
          },
        }),
      );
      setEdges(stringEdges);
    }
  }, [
    data,
    setNodes,
    setEdges,
    updateBubbleSize,
    updateFokeraSize,
    handleDeleteFokera,
    handleDeleteString,
    handleDeleteBubble,
  ]);

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      const dbId = node.id.split('-')[1];
      if (!dbId) return;

      if (node.id.startsWith('fokera-')) {
        // Detect if dropped over a bubble
        const overlappingBubble = nodes.find(
          (n) =>
            n.type === 'bubble' &&
            node.position.x >= n.position.x &&
            node.position.y >= n.position.y &&
            node.position.x <=
              n.position.x + ((n.style?.width as number) || 0) &&
            node.position.y <=
              n.position.y + ((n.style?.height as number) || 0),
        );

        const newBubbleId = overlappingBubble
          ? overlappingBubble.id.split('-')[1]
          : null;

        updateFokeraPosition({
          variables: {
            id: dbId,
            positionX: node.position?.x ?? 0,
            positionY: node.position?.y ?? 0,
          },
        });

        if (newBubbleId !== (node.data?.thoughtBubbleId || null)) {
          assignFokera({
            variables: {
              fokeraId: dbId,
              bubbleId: newBubbleId,
            },
          });
        }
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
    [nodes, updateFokeraPosition, updateBubblePosition, assignFokera],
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
          sourceHandle: params.sourceHandle,
          targetHandle: params.targetHandle,
        };

        const currentStrings =
          (data?.thoughtsBoard?.strings as RedStringInput[]) || [];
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

  const handleAddFokera = () => {
    setNamingConfig({ isOpen: true, type: 'fokera' });
  };

  const handleAddBubble = () => {
    setNamingConfig({ isOpen: true, type: 'bubble' });
  };

  const onConfirmNaming = async (name: string) => {
    if (!data?.thoughtsBoard?.id) return;

    if (namingConfig.type === 'fokera') {
      await createFokera({
        variables: {
          thoughtsBoardId: data.thoughtsBoard.id,
          positionX: Math.random() * 500,
          positionY: Math.random() * 500,
          name: name,
        },
      });
    } else {
      await createBubble({
        variables: {
          thoughtsBoardId: data.thoughtsBoard.id,
          positionX: Math.random() * 200,
          positionY: Math.random() * 200,
          label: name,
        },
      });
    }
    setNamingConfig({ ...namingConfig, isOpen: false });
  };

  if (loading && !data?.thoughtsBoard)
    return (
      <LogyxLoader isLoading={loading} fullScreen={false} />
    );

  return (
    <div className="w-full h-full relative">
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
        <Background
          variant={BackgroundVariant.Dots}
          gap={25}
          size={1.5}
          color="#6155f5"
          className="opacity-50"
        />
        <Controls />
        <MiniMap
          style={{
            backgroundColor: 'rgba(0,0,0,0.5)',
            borderRadius: '12px',
            border: '1px solid rgba(97, 85, 245, 0.2)',
          }}
          maskColor="rgba(97, 85, 245, 0.1)"
          nodeColor={(n) => {
            if (n.type === 'bubble') return '#9333ea';
            if (n.type === 'fokera') return '#6155f5';
            return '#fff';
          }}
          pannable
          zoomable
          className="backdrop-blur-xl"
        />
        <Panel position="top-center" className="flex gap-2 p-4">
          <Button size="sm" variant="light" onClick={handleAddFokera}>
            <Plus className="mr-2 h-4 w-4" /> Summon Fokera
          </Button>
          <Button size="sm" variant="light" onClick={handleAddBubble}>
            <Plus className="mr-2 h-4 w-4" /> Add Bubble
          </Button>
        </Panel>
      </ReactFlow>

      <NamingDialog
        isOpen={namingConfig.isOpen}
        onClose={() => setNamingConfig({ ...namingConfig, isOpen: false })}
        onConfirm={onConfirmNaming}
        isLoading={isCreatingFokera || isCreatingBubble}
        title={
          namingConfig.type === 'fokera'
            ? 'Create New Fokera'
            : 'Create New Thought Bubble'
        }
        placeholder={
          namingConfig.type === 'fokera'
            ? 'Enter fokera name...'
            : 'Enter bubble label...'
        }
      />
    </div>
  );
};
