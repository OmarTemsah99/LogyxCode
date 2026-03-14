'use client';

import { Button } from '@/components/ui/button';
import {
  ClearBoardDocument,
  CreateFokeraDocument,
  CreateThoughtBubbleDocument,
  DeleteFokeraDocument,
  DeleteFokerasDocument,
  DeleteThoughtBubbleDocument,
  DeleteThoughtBubblesDocument,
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
import {
  MousePointer2,
  Plus,
  SquareDashedMousePointer,
  Trash2,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect } from 'react';
import { toast } from 'sonner';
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
import { SelectionMode } from 'reactflow';
import 'reactflow/dist/style.css';
import './ThoughtsBoard.css';

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';

import { ConfirmationDialog } from './ConfirmationDialog';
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
  const [updateStrings] = useMutation(UpdateBoardStringsDocument);
  const [clearBoard] = useMutation(ClearBoardDocument, {
    refetchQueries: [
      { query: ThoughtsBoardDocument, variables: { projectId } },
    ],
    onCompleted() {
      toast.success('Board cleared');
    },
  });
  const [deleteFokeras] = useMutation(DeleteFokerasDocument, {
    refetchQueries: [
      { query: ThoughtsBoardDocument, variables: { projectId } },
    ],
    onCompleted() {
      toast.success('Selected fokeras deleted');
    },
  });
  const [deleteThoughtBubbles] = useMutation(DeleteThoughtBubblesDocument, {
    refetchQueries: [
      { query: ThoughtsBoardDocument, variables: { projectId } },
    ],
    onCompleted() {
      toast.success('Selected thought bubbles deleted');
    },
  });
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
      optimisticResponse: (vars) => ({
        createFokera: {
          __typename: 'Fokera' as const,
          id: `temp-${Math.random()}`,
          content: '',
          positionX: vars.positionX,
          positionY: vars.positionY,
          width: 300,
          height: 150,
          color: '#6155f5',
          name: vars.name ?? null,
          thoughtBubbleId: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
      onCompleted(mutationData) {
        toast.success('Fokera created');
        if (mutationData?.createFokera?.id) {
          setJustCreatedNodeId(`fokera-${mutationData.createFokera.id}`);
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
      optimisticResponse: (vars) => ({
        createThoughtBubble: {
          __typename: 'ThoughtBubble' as const,
          id: `temp-${Math.random()}`,
          label: vars.label ?? null,
          color: '#6155f5',
          positionX: vars.positionX,
          positionY: vars.positionY,
          width: 600,
          height: 500,
          thoughtBubbleId: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
      onCompleted() {
        toast.success('Thought Bubble created');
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
    optimisticResponse: () => ({
      deleteFokera: true,
    }),
    onCompleted() {
      toast.success('Fokera deleted');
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
              // Release children and nested bubbles
              fokeras: existing.thoughtsBoard.fokeras.map((f) =>
                f.thoughtBubbleId === variables?.id
                  ? { ...f, thoughtBubbleId: null }
                  : f,
              ),
              bubbles: existing.thoughtsBoard.bubbles
                .filter((b) => b.id !== variables?.id)
                .map((b) =>
                  b.thoughtBubbleId === variables?.id
                    ? { ...b, thoughtBubbleId: null }
                    : b,
                ),
            },
          },
        });
      }
    },
    optimisticResponse: () => ({
      deleteThoughtBubble: true,
    }),
    onCompleted() {
      toast.success('Thought Bubble deleted');
    },
  });

  const [namingConfig, setNamingConfig] = React.useState<{
    isOpen: boolean;
    type: 'fokera' | 'bubble';
  }>({ isOpen: false, type: 'fokera' });

  const [confirmConfig, setConfirmConfig] = React.useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void | Promise<void>;
    confirmText?: string;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [justCreatedNodeId, setJustCreatedNodeId] = React.useState<
    string | null
  >(null);
  const [isSelectorMode, setIsSelectorMode] = React.useState(false);

  const findEmptySpace = useCallback(
    (type: 'fokera' | 'bubble') => {
      const width = type === 'fokera' ? 400 : 600;
      const height = type === 'fokera' ? 300 : 500;

      // Start at a reasonable center point or random
      let x = Math.random() * 500;
      let y = Math.random() * 500;

      const isOccupied = (x: number, y: number) => {
        return nodes.some((node) => {
          const nodeWidth =
            (node.style?.width as number) ||
            (node.type === 'fokera' ? 400 : 600);
          const nodeHeight =
            (node.style?.height as number) ||
            (node.type === 'fokera' ? 300 : 500);

          return (
            x < node.position.x + nodeWidth &&
            x + width > node.position.x &&
            y < node.position.y + nodeHeight &&
            y + height > node.position.y
          );
        });
      };

      // Try a few times to find an empty spot
      for (let i = 0; i < 50; i++) {
        if (!isOccupied(x, y)) return { x, y };
        x = Math.random() * 1000;
        y = Math.random() * 1000;
      }

      return { x, y };
    },
    [nodes],
  );

  const handleAddFokera = useCallback(async () => {
    if (!data?.thoughtsBoard?.id) return;

    const pos = findEmptySpace('fokera');

    await createFokera({
      variables: {
        thoughtsBoardId: data.thoughtsBoard.id,
        positionX: pos.x,
        positionY: pos.y,
        name: 'FOKERA',
      },
    });
  }, [data, createFokera, findEmptySpace]);

  const handleAddBubble = useCallback(async () => {
    if (!data?.thoughtsBoard?.id) return;

    const pos = findEmptySpace('bubble');

    await createBubble({
      variables: {
        thoughtsBoardId: data.thoughtsBoard.id,
        positionX: pos.x,
        positionY: pos.y,
        label: 'BUBBLE',
      },
    });
  }, [data, createBubble, findEmptySpace]);

  const addFokeraRef = React.useRef(handleAddFokera);
  const addBubbleRef = React.useRef(handleAddBubble);

  useEffect(() => {
    addFokeraRef.current = handleAddFokera;
    addBubbleRef.current = handleAddBubble;
  }, [handleAddFokera, handleAddBubble]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Detect N key
      const isN = e.key.toLowerCase() === 'n' || e.code === 'KeyN';

      // Fokera: Alt + N
      // Bubble: Ctrl + Alt + N (or Cmd + Alt + N)
      const isAltN = e.altKey && !e.ctrlKey && !e.metaKey && isN;
      const isCtrlAltN = e.altKey && (e.ctrlKey || e.metaKey) && isN;

      if (isAltN || isCtrlAltN) {
        // First check if we should allow it (user typing)
        const target = e.target as HTMLElement;
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('.fokera-editor-textarea')
        ) {
          return;
        }

        // It's for us. Stop it immediately and prevent browser default.
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        if (isCtrlAltN) {
          addBubbleRef.current();
        } else {
          addFokeraRef.current();
        }
        return false;
      }
    };

    window.addEventListener('keydown', handleKeyDown, {
      capture: true,
      passive: false,
    });
    return () =>
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);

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

  const handleClearAll = useCallback(async () => {
    if (!data?.thoughtsBoard?.id) return;
    
    setConfirmConfig({
      isOpen: true,
      title: 'Clear Board',
      description: 'Are you sure you want to clear the entire board? This action is permanent and cannot be undone.',
      confirmText: 'Clear Everything',
      onConfirm: async () => {
        await clearBoard({ variables: { boardId: data.thoughtsBoard!.id } });
      },
    });
  }, [data, clearBoard]);

  const handleDeleteSelected = useCallback(async () => {
    if (!data?.thoughtsBoard?.id) return;

    const selectedNodes = nodes.filter((n) => n.selected);
    if (selectedNodes.length === 0) return;

    setConfirmConfig({
      isOpen: true,
      title: 'Delete Selected',
      description: 'Are you sure you want to delete the selected items?',
      confirmText: 'Delete Items',
      onConfirm: async () => {
        const fokeraIds = selectedNodes
          .filter((n) => n.type === 'fokera')
          .map((n) => n.id.split('-')[1])
          .filter(Boolean) as string[];
        const bubbleIds = selectedNodes
          .filter((n) => n.type === 'bubble')
          .map((n) => n.id.split('-')[1])
          .filter(Boolean) as string[];

        if (fokeraIds.length > 0) {
          // Filter out strings connected to these fokeras
          const currentStrings =
            (data.thoughtsBoard!.strings as RedStringInput[]) || [];
          const updatedStrings: RedStringInput[] = currentStrings
            .filter(
              (s) =>
                !fokeraIds.includes(s.fromFokeraId) &&
                !fokeraIds.includes(s.toFokeraId),
            )
            .map((s) => ({
              id: s.id,
              fromFokeraId: s.fromFokeraId,
              toFokeraId: s.toFokeraId,
              sourceHandle: s.sourceHandle,
              targetHandle: s.targetHandle,
            }));

          await deleteFokeras({
            variables: {
              ids: fokeraIds,
              boardId: data.thoughtsBoard!.id,
              strings: updatedStrings,
            },
          });
        }

        if (bubbleIds.length > 0) {
          await deleteThoughtBubbles({
            variables: {
              ids: bubbleIds,
              deleteFokeras: false,
            },
          });
        }
      },
    });
  }, [data, nodes, deleteFokeras, deleteThoughtBubbles]);

  useEffect(() => {
    if (data?.thoughtsBoard) {
      const board = data.thoughtsBoard;

      const fokeraNodes = board.fokeras.map((f) => ({
        id: `fokera-${f.id}`,
        type: 'fokera',
        position: { x: f.positionX, y: f.positionY },
        parentNode: f.thoughtBubbleId
          ? `bubble-${f.thoughtBubbleId}`
          : undefined,
        data: {
          ...f,
          thoughtsBoard: board,
          isNew: justCreatedNodeId === `fokera-${f.id}`,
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
        dragHandle: `.fokera-handle-${f.id}`,
      }));

      const bubbleNodes = board.bubbles.map((b) => ({
        id: `bubble-${b.id}`,
        type: 'bubble',
        position: { x: b.positionX, y: b.positionY },
        parentNode: b.thoughtBubbleId
          ? `bubble-${b.thoughtBubbleId}`
          : undefined,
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
        zIndex: b.thoughtBubbleId ? 5 : 1,
        dragHandle: `.bubble-handle-${b.id}`,
      }));

      // Use functional update to avoid overwriting positions that are being updated locally
      setNodes((prevNodes) => {
        const newNodes = [...bubbleNodes, ...fokeraNodes];

        return newNodes.map((newNode) => {
          const prevNode = prevNodes.find((n) => n.id === newNode.id);
          if (!prevNode) return newNode;

          // If the node is currently being dragged, keep the local version
          if (prevNode.dragging) return prevNode;

          // Ensure selected nodes stay on top
          const finalZIndex = prevNode.selected ? 1000 : newNode.zIndex;

          return {
            ...newNode,
            selected: prevNode.selected,
            zIndex: finalZIndex,
          };
        });
      });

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
    justCreatedNodeId,
  ]);

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      const dbId = node.id.split('-')[1];
      if (!dbId) return;

      if (node.id.startsWith('fokera-') || node.id.startsWith('bubble-')) {
        const isFokera = node.id.startsWith('fokera-');

        // Recursive helper to get the absolute position of any node
        const getAbsolutePos = (n: Node): { x: number; y: number } => {
          const pos = n.position || { x: 0, y: 0 };
          if (!n.parentNode) return pos;
          const parent = nodes.find((p) => p.id === n.parentNode);
          if (!parent) return pos;
          const parentPos = getAbsolutePos(parent);
          return {
            x: pos.x + parentPos.x,
            y: pos.y + parentPos.y,
          };
        };

        const absolutePos = getAbsolutePos(node);

        // Find all overlapping bubbles (excluding itself)
        const possibleParents = nodes
          .filter((n) => n.type === 'bubble' && node.id !== n.id)
          .map((n) => ({
            node: n,
            absPos: getAbsolutePos(n),
            area:
              ((n.style?.width as number) || 600) *
              ((n.style?.height as number) || 500),
          }))
          .filter(
            ({ node: n, absPos }) =>
              absolutePos.x >= absPos.x &&
              absolutePos.y >= absPos.y &&
              absolutePos.x <= absPos.x + ((n.style?.width as number) || 600) &&
              absolutePos.y <= absPos.y + ((n.style?.height as number) || 500),
          )
          .sort((a, b) => a.area - b.area);

        // Pick the innermost bubble (smallest area)
        const firstParent =
          possibleParents.length > 0 ? possibleParents[0] : null;
        const overlappingBubble = firstParent ? firstParent.node : null;

        const newParentId = overlappingBubble
          ? (overlappingBubble.id.split('-')[1] as string)
          : null;

        let finalX = absolutePos.x;
        let finalY = absolutePos.y;

        // If it should have a parent, calculate position relative to that parent
        if (overlappingBubble && firstParent) {
          finalX = absolutePos.x - firstParent.absPos.x;
          finalY = absolutePos.y - firstParent.absPos.y;
        }

        if (isFokera) {
          updateFokeraPosition({
            variables: {
              id: dbId,
              positionX: finalX,
              positionY: finalY,
              thoughtBubbleId: newParentId as string | null,
            },
            optimisticResponse: {
              updateFokeraPosition: {
                __typename: 'Fokera',
                id: dbId,
                positionX: finalX,
                positionY: finalY,
                thoughtBubbleId: newParentId as string | null,
              },
            },
          });
        } else {
          updateBubblePosition({
            variables: {
              id: dbId,
              positionX: finalX,
              positionY: finalY,
              thoughtBubbleId: newParentId as string | null,
            },
            optimisticResponse: {
              updateThoughtBubblePosition: {
                __typename: 'ThoughtBubble',
                id: dbId,
                positionX: finalX,
                positionY: finalY,
                thoughtBubbleId: newParentId as string | null,
              },
            },
          });
        }
      }
    },
    [nodes, updateFokeraPosition, updateBubblePosition],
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

  const onConfirmNaming = async (name: string) => {
    if (!data?.thoughtsBoard?.id) return;

    if (namingConfig.type === 'fokera') {
      const { data: result } = await createFokera({
        variables: {
          thoughtsBoardId: data.thoughtsBoard.id,
          positionX: Math.random() * 500,
          positionY: Math.random() * 500,
          name: name,
        },
      });
      if (result?.createFokera?.id) {
        setJustCreatedNodeId(`fokera-${result.createFokera.id}`);
      }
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
    return <LogyxLoader isLoading={loading} fullScreen={false} />;

  return (
    <div className="w-full h-full relative">
      <ContextMenu>
        <ContextMenuTrigger className="w-full h-full">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={onNodeDragStop}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onPaneClick={() => {
              if (justCreatedNodeId) setJustCreatedNodeId(null);
            }}
            onNodeDragStart={() => {
              if (justCreatedNodeId) setJustCreatedNodeId(null);
            }}
            selectionOnDrag={isSelectorMode}
            panOnDrag={!isSelectorMode}
            selectionMode={
              isSelectorMode ? SelectionMode.Partial : SelectionMode.Full
            }
            minZoom={0.05}
            maxZoom={4}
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
              <Button size="sm" variant="bordered" onClick={handleAddFokera}>
                <Plus className="mr-2 h-4 w-4" /> Summon Fokera
              </Button>
              <Button size="sm" variant="bordered" onClick={handleAddBubble}>
                <Plus className="mr-2 h-4 w-4" /> Add Bubble
              </Button>
              <div className="w-px h-8 bg-[#6155f5]/20 mx-2" />
              <Button
                size="sm"
                variant={isSelectorMode ? 'solid' : 'bordered'}
                onClick={() => setIsSelectorMode(!isSelectorMode)}
                className={isSelectorMode ? 'bg-[#6155f5] text-white' : ''}
              >
                {isSelectorMode ? (
                  <SquareDashedMousePointer className="mr-2 h-4 w-4" />
                ) : (
                  <MousePointer2 className="mr-2 h-4 w-4" />
                )}
                {isSelectorMode ? 'Selector Active' : 'Selector'}
              </Button>
            </Panel>
          </ReactFlow>
        </ContextMenuTrigger>

        <ContextMenuContent className="w-64 bg-background/80 backdrop-blur-xl border-[#6155f5]/20 shadow-2xl rounded-2xl p-2">
          <ContextMenuItem
            onClick={handleAddFokera}
            className="flex items-center gap-2 font-black uppercase text-[10px] tracking-widest text-[#6155f5] hover:bg-[#6155f5]/10 rounded-xl cursor-pointer py-3 transition-all"
          >
            <Zap className="w-4 h-4" /> Summon Fokera
          </ContextMenuItem>
          <ContextMenuItem
            onClick={handleAddBubble}
            className="flex items-center gap-2 font-black uppercase text-[10px] tracking-widest text-[#6155f5] hover:bg-[#6155f5]/10 rounded-xl cursor-pointer py-3 transition-all"
          >
            <Plus className="w-4 h-4" /> Add Bubble
          </ContextMenuItem>
          <ContextMenuSeparator className="bg-[#6155f5]/10 my-1" />
          <ContextMenuItem
            onClick={() => setIsSelectorMode(!isSelectorMode)}
            className={`flex items-center gap-2 font-black uppercase text-[10px] tracking-widest rounded-xl cursor-pointer py-3 transition-all ${isSelectorMode ? 'bg-[#6155f5]/20 text-[#6155f5]' : 'hover:bg-[#6155f5]/10'}`}
          >
            {isSelectorMode ? (
              <SquareDashedMousePointer className="w-4 h-4" />
            ) : (
              <MousePointer2 className="w-4 h-4" />
            )}
            {isSelectorMode ? 'Disable Selector' : 'Enable Selector'}
          </ContextMenuItem>
          <ContextMenuSeparator className="bg-[#6155f5]/10 my-1" />
          <ContextMenuItem
            disabled={nodes.filter((n) => n.selected).length === 0}
            onClick={handleDeleteSelected}
            className="flex items-center gap-2 font-black uppercase text-[10px] tracking-widest text-destructive hover:bg-destructive/10 rounded-xl cursor-pointer py-3 transition-all disabled:opacity-30"
          >
            <Trash2 className="w-4 h-4" /> Delete Selected (
            {nodes.filter((n) => n.selected).length})
          </ContextMenuItem>
          <ContextMenuItem
            onClick={handleClearAll}
            className="flex items-center gap-2 font-black uppercase text-[10px] tracking-widest text-destructive hover:bg-destructive/10 rounded-xl cursor-pointer py-3 transition-all"
          >
            <Trash2 className="w-4 h-4" /> Clear All
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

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

      <ConfirmationDialog
        isOpen={confirmConfig.isOpen}
        onClose={() => setConfirmConfig({ ...confirmConfig, isOpen: false })}
        onConfirm={confirmConfig.onConfirm}
        title={confirmConfig.title}
        description={confirmConfig.description}
        confirmText={confirmConfig.confirmText}
        variant="destructive"
      />
    </div>
  );
};
