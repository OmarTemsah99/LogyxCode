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
  PersonalThoughtsBoardDocument,
  RedStringInput,
  ThoughtsBoardDocument,
  ThoughtsBoardQuery,
  PersonalThoughtsBoardQuery,
  UpdateBoardStringsDocument,
  UpdateFokeraPositionDocument,
  UpdateFokeraSizeDocument,
  UpdateThoughtBubblePositionDocument,
  UpdateThoughtBubbleSizeDocument,
  ToggleBoardPublicDocument,
  ImportFromPersonalBoardDocument,
  PresenceState,
  GetMyProjectsDocument,
  DocumentUpdatedDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery, useSubscription } from '@apollo/client/react';
import {
  MousePointer2,
  Plus,
  SquareDashedMousePointer,
  Trash2,
  Zap,
  Share2,
  Import,
  Loader2,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo } from 'react';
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
import { usePresence } from '@/hooks/usePresence';
import { SelectionMode } from 'reactflow';
import 'reactflow/dist/style.css';
import './ThoughtsBoard.css';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Menu } from 'lucide-react';

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';

import { useReactFlow } from 'reactflow';
import { ConfirmationDialog } from './ConfirmationDialog';
import FokeraNode from './FokeraNode';
import { NamingDialog } from './NamingDialog';
import RedStringEdge from './RedStringEdge';
import ThoughtBubbleNode from './ThoughtBubbleNode';

import { useWorkspace } from '@/components/workspace-context';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useNotificationStore } from '@/store/useNotificationStore';
import { useSession } from '@/lib/auth-client';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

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

import { useQueryErrorType } from '@/hooks/useQueryErrorType';
import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { ThoughtsSkeleton } from './ThoughtsSkeleton';
import LogyxLoader from '../Loaders/LogyxLoader';

export type BoardData = NonNullable<
  | ThoughtsBoardQuery['thoughtsBoard']
  | PersonalThoughtsBoardQuery['personalThoughtsBoard']
>;

export const ThoughtsBoard = ({
  projectId,
  shareToken,
  initialData,
}: {
  projectId?: string;
  shareToken?: string;
  initialData?: BoardData;
}) => {
  const isPersonal = !projectId && !shareToken;
  const variables = { projectId, shareToken };

  const {
    data: personalData,
    loading: personalLoading,
    error: personalError,
    refetch: refetchPersonal,
  } = useQuery(PersonalThoughtsBoardDocument, {
    skip: !isPersonal || !!initialData,
  });

  const {
    data: teamData,
    loading: teamLoading,
    error: teamError,
    refetch: refetchTeam,
  } = useQuery(ThoughtsBoardDocument, {
    variables: variables as { projectId?: string; shareToken?: string },
    skip: isPersonal || !!initialData,
  });

  const errorType = useQueryErrorType(personalError ?? teamError);

  const data = initialData
    ? undefined
    : isPersonal
      ? (personalData as PersonalThoughtsBoardQuery | undefined)
      : (teamData as ThoughtsBoardQuery | undefined);
  const loading = initialData
    ? false
    : isPersonal
      ? personalLoading
      : teamLoading;

  const boardData = useMemo((): BoardData | undefined => {
    if (initialData) return initialData;
    if (!data) return undefined;
    if (isPersonal) {
      return (data as unknown as PersonalThoughtsBoardQuery)
        .personalThoughtsBoard;
    }
    return (data as unknown as ThoughtsBoardQuery).thoughtsBoard;
  }, [data, isPersonal, initialData]);

  const setActiveDocumentId = useActiveDocumentStore(
    (s) => s.setActiveDocumentId,
  );

  useEffect(() => {
    if (boardData?.id) {
      setActiveDocumentId(boardData.id);
    }
    return () => {
      setActiveDocumentId(null);
    };
  }, [boardData?.id, setActiveDocumentId]);

  const {
    lockedBy,
    lockedByName,
    updatePresenceWithBlock,
    getBlockLock,
    remoteUsers,
  } = usePresence(boardData?.id || '');

  if ((personalLoading || teamLoading) && !initialData)
    return <ThoughtsSkeleton />;

  if (errorType === 'unauthorized') return <AccessDenied section="Thoughts" />;
  if (errorType)
    return (
      <ErrorFallback
        section="Thoughts"
        onRetry={() => {
          refetchPersonal();
          refetchTeam();
        }}
      />
    );

  return (
    <ReactFlowProvider>
      <ThoughtsBoardInner
        projectId={projectId}
        shareToken={shareToken}
        initialData={initialData}
        isPersonal={isPersonal}
        data={data as ThoughtsBoardQuery | PersonalThoughtsBoardQuery}
        loading={loading}
        lockedBy={lockedBy}
        lockedByName={lockedByName}
        updatePresenceWithBlock={updatePresenceWithBlock}
        getBlockLock={getBlockLock}
        remoteUsers={remoteUsers}
      />
    </ReactFlowProvider>
  );
};

interface ThoughtsBoardInnerProps {
  projectId?: string;
  shareToken?: string;
  initialData?: BoardData;
  isPersonal: boolean;
  data: ThoughtsBoardQuery | PersonalThoughtsBoardQuery | undefined;
  loading: boolean;
  lockedBy: string | null;
  lockedByName: string | null;
  updatePresenceWithBlock: (blockId: string) => void;
  getBlockLock: (blockId: string) => {
    lockedBy: string | null;
    lockedByName: string | null;
  };
  remoteUsers: PresenceState[];
}

const ThoughtsBoardInner = React.memo(
  ({
    projectId,
    shareToken,
    initialData,
    isPersonal,
    data,
    loading,
    lockedBy,
    lockedByName,
    updatePresenceWithBlock,
    getBlockLock,
    remoteUsers,
  }: ThoughtsBoardInnerProps) => {
    const [containerRef, setContainerRef] =
      React.useState<HTMLDivElement | null>(null);
    const [containerWidth, setContainerWidth] = React.useState(0);

    React.useEffect(() => {
      if (!containerRef) return;

      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          setContainerWidth(entry.contentRect.width);
        }
      });

      observer.observe(containerRef);
      return () => observer.disconnect();
    }, [containerRef]);

    const isNarrow = containerWidth > 0 && containerWidth < 1150;

    const { fitView } = useReactFlow();
    const isReadOnly = !!shareToken && !isPersonal;
    const query = isPersonal
      ? PersonalThoughtsBoardDocument
      : ThoughtsBoardDocument;
    const variables = useMemo(
      () => ({
        projectId,
        shareToken,
      }),
      [projectId, shareToken],
    );

    const boardData: BoardData | undefined = initialData
      ? initialData
      : isPersonal
        ? (data as PersonalThoughtsBoardQuery | undefined)
            ?.personalThoughtsBoard
        : (data as ThoughtsBoardQuery | undefined)?.thoughtsBoard;

    const refetchQueries = [{ query, variables: isPersonal ? {} : variables }];

    const [updateFokeraPosition] = useMutation(UpdateFokeraPositionDocument);
    const [updateBubblePosition] = useMutation(
      UpdateThoughtBubblePositionDocument,
    );
    const [updateBubbleSize] = useMutation(UpdateThoughtBubbleSizeDocument);
    const [updateFokeraSize] = useMutation(UpdateFokeraSizeDocument);
    const [updateStrings] = useMutation(UpdateBoardStringsDocument);

    const [toggleBoardPublic] = useMutation(ToggleBoardPublicDocument, {
      refetchQueries,
    });
    const [importFromPersonal, { loading: isExporting }] = useMutation(
      ImportFromPersonalBoardDocument,
      {
        update(cache, { data: mutationData }) {
          if (mutationData?.importFromPersonalBoard && isPersonal) {
            // Successful export from personal -> cleanup local cache
            const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
            });
            if (existing?.personalThoughtsBoard) {
              // The mutation returns the target board, but we want to update the personal board cache
              // since the service deleted the items from the personal board.
              // However, since we don't know exactly WHICH items were cloned (the service decided),
              // it's safer to refetch or manually filter based on what we SENT.
              // But wait, the service already deleted them. If we just refetch, it's easier.
              // For now, let's just refetch personal board to be atomic.
              cache.evict({
                id: cache.identify(existing.personalThoughtsBoard),
              });
              cache.gc();
            }
          }
        },
        onCompleted() {
          toast.success(
            isPersonal
              ? 'Exported to team board and cleared from personal'
              : 'Imported from personal board',
          );
          setExportDialog({ isOpen: false });
        },
      },
    );

    const [clearBoard] = useMutation(ClearBoardDocument, {
      update(cache) {
        if (!boardData?.id) return;
        if (isPersonal) {
          const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
            query: PersonalThoughtsBoardDocument,
            variables: {},
          });
          if (existing?.personalThoughtsBoard) {
            cache.writeQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
              data: {
                personalThoughtsBoard: {
                  ...existing.personalThoughtsBoard,
                  fokeras: [],
                  bubbles: [],
                  strings: [],
                },
              },
            });
          }
        } else {
          const existing = cache.readQuery<ThoughtsBoardQuery>({
            query: ThoughtsBoardDocument,
            variables,
          });
          if (existing?.thoughtsBoard) {
            cache.writeQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
              data: {
                thoughtsBoard: {
                  ...existing.thoughtsBoard,
                  fokeras: [],
                  bubbles: [],
                  strings: [],
                },
              },
            });
          }
        }
      },
      optimisticResponse: {
        clearBoard: true,
      },
      onCompleted() {
        toast.success('Board cleared');
      },
    });

    const [deleteFokeras] = useMutation(DeleteFokerasDocument, {
      update(cache, _data, { variables: mutationVars }) {
        if (!boardData?.id) return;
        const deletedIds = mutationVars?.ids || [];
        const deletedIdsSet = new Set(deletedIds);
        if (isPersonal) {
          const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
            query: PersonalThoughtsBoardDocument,
            variables: {},
          });
          if (existing?.personalThoughtsBoard) {
            cache.writeQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
              data: {
                personalThoughtsBoard: {
                  ...existing.personalThoughtsBoard,
                  fokeras: existing.personalThoughtsBoard.fokeras.filter(
                    (f) => !deletedIdsSet.has(f.id),
                  ),
                  strings: mutationVars?.strings as RedStringInput[],
                },
              },
            });
          }
        } else {
          const existing = cache.readQuery<ThoughtsBoardQuery>({
            query: ThoughtsBoardDocument,
            variables,
          });
          if (existing?.thoughtsBoard) {
            cache.writeQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
              data: {
                thoughtsBoard: {
                  ...existing.thoughtsBoard,
                  fokeras: existing.thoughtsBoard.fokeras.filter(
                    (f) => !deletedIdsSet.has(f.id),
                  ),
                  strings: mutationVars?.strings as RedStringInput[],
                },
              },
            });
          }
        }
      },
      optimisticResponse: {
        deleteFokeras: true,
      },
      onCompleted() {
        toast.success('Selected fokeras deleted');
      },
    });

    const [deleteThoughtBubbles] = useMutation(DeleteThoughtBubblesDocument, {
      update(cache, _data, { variables: mutationVars }) {
        if (!boardData?.id) return;
        const deletedIds = mutationVars?.ids || [];
        const deletedIdsSet = new Set(deletedIds);
        if (isPersonal) {
          const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
            query: PersonalThoughtsBoardDocument,
            variables: {},
          });
          if (existing?.personalThoughtsBoard) {
            cache.writeQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
              data: {
                personalThoughtsBoard: {
                  ...existing.personalThoughtsBoard,
                  fokeras: existing.personalThoughtsBoard.fokeras.map((f) =>
                    f.thoughtBubbleId && deletedIdsSet.has(f.thoughtBubbleId)
                      ? { ...f, thoughtBubbleId: null }
                      : f,
                  ),
                  bubbles: existing.personalThoughtsBoard.bubbles
                    .filter((b) => !deletedIdsSet.has(b.id))
                    .map((b) =>
                      b.thoughtBubbleId && deletedIdsSet.has(b.thoughtBubbleId)
                        ? { ...b, thoughtBubbleId: null }
                        : b,
                    ),
                },
              },
            });
          }
        } else {
          const existing = cache.readQuery<ThoughtsBoardQuery>({
            query: ThoughtsBoardDocument,
            variables,
          });
          if (existing?.thoughtsBoard) {
            cache.writeQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
              data: {
                thoughtsBoard: {
                  ...existing.thoughtsBoard,
                  fokeras: existing.thoughtsBoard.fokeras.map((f) =>
                    f.thoughtBubbleId && deletedIdsSet.has(f.thoughtBubbleId)
                      ? { ...f, thoughtBubbleId: null }
                      : f,
                  ),
                  bubbles: existing.thoughtsBoard.bubbles
                    .filter((b) => !deletedIdsSet.has(b.id))
                    .map((b) =>
                      b.thoughtBubbleId && deletedIdsSet.has(b.thoughtBubbleId)
                        ? { ...b, thoughtBubbleId: null }
                        : b,
                    ),
                },
              },
            });
          }
        }
      },
      optimisticResponse: {
        deleteThoughtBubbles: true,
      },
      onCompleted() {
        toast.success('Selected thought bubbles deleted');
      },
    });

    const [createFokera, { loading: isCreatingFokera }] = useMutation(
      CreateFokeraDocument,
      {
        update(cache, { data: mutationData }) {
          const newFokera = mutationData?.createFokera;
          if (!newFokera || !boardData?.id) return;

          if (isPersonal) {
            const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
            });
            if (existing?.personalThoughtsBoard) {
              cache.writeQuery<PersonalThoughtsBoardQuery>({
                query: PersonalThoughtsBoardDocument,
                variables: {},
                data: {
                  personalThoughtsBoard: {
                    ...existing.personalThoughtsBoard,
                    fokeras: [
                      ...existing.personalThoughtsBoard.fokeras,
                      newFokera,
                    ],
                  },
                },
              });
            }
          } else {
            const existing = cache.readQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
            });
            if (existing?.thoughtsBoard) {
              cache.writeQuery<ThoughtsBoardQuery>({
                query: ThoughtsBoardDocument,
                variables,
                data: {
                  thoughtsBoard: {
                    ...existing.thoughtsBoard,
                    fokeras: [...existing.thoughtsBoard.fokeras, newFokera],
                  },
                },
              });
            }
          }
        },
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
          if (!newBubble || !boardData?.id) return;

          if (isPersonal) {
            const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
            });
            if (existing?.personalThoughtsBoard) {
              cache.writeQuery<PersonalThoughtsBoardQuery>({
                query: PersonalThoughtsBoardDocument,
                variables: {},
                data: {
                  personalThoughtsBoard: {
                    ...existing.personalThoughtsBoard,
                    bubbles: [
                      ...existing.personalThoughtsBoard.bubbles,
                      newBubble,
                    ],
                  },
                },
              });
            }
          } else {
            const existing = cache.readQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
            });
            if (existing?.thoughtsBoard) {
              cache.writeQuery<ThoughtsBoardQuery>({
                query: ThoughtsBoardDocument,
                variables,
                data: {
                  thoughtsBoard: {
                    ...existing.thoughtsBoard,
                    bubbles: [...existing.thoughtsBoard.bubbles, newBubble],
                  },
                },
              });
            }
          }
        },
        onCompleted() {
          toast.success('Thought Bubble created');
        },
      },
    );

    const [deleteFokera] = useMutation(DeleteFokeraDocument, {
      update(cache, _data, { variables: mutationVars }) {
        if (!boardData?.id) return;
        if (isPersonal) {
          const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
            query: PersonalThoughtsBoardDocument,
            variables: {},
          });
          if (existing?.personalThoughtsBoard) {
            cache.writeQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
              data: {
                personalThoughtsBoard: {
                  ...existing.personalThoughtsBoard,
                  fokeras: existing.personalThoughtsBoard.fokeras.filter(
                    (f) => f.id !== mutationVars?.id,
                  ),
                  strings: mutationVars?.strings as RedStringInput[],
                },
              },
            });
          }
        } else {
          const existing = cache.readQuery<ThoughtsBoardQuery>({
            query: ThoughtsBoardDocument,
            variables,
          });
          if (existing?.thoughtsBoard) {
            cache.writeQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
              data: {
                thoughtsBoard: {
                  ...existing.thoughtsBoard,
                  fokeras: existing.thoughtsBoard.fokeras.filter(
                    (f) => f.id !== mutationVars?.id,
                  ),
                  strings: mutationVars?.strings as RedStringInput[],
                },
              },
            });
          }
        }
      },
      optimisticResponse: {
        deleteFokera: true,
      },
      onCompleted() {
        toast.success('Fokera deleted');
      },
    });

    const [deleteBubble] = useMutation(DeleteThoughtBubbleDocument, {
      update(cache, _data, { variables: mutationVars }) {
        if (!boardData?.id) return;
        if (isPersonal) {
          const existing = cache.readQuery<PersonalThoughtsBoardQuery>({
            query: PersonalThoughtsBoardDocument,
            variables: {},
          });
          if (existing?.personalThoughtsBoard) {
            cache.writeQuery<PersonalThoughtsBoardQuery>({
              query: PersonalThoughtsBoardDocument,
              variables: {},
              data: {
                personalThoughtsBoard: {
                  ...existing.personalThoughtsBoard,
                  fokeras: existing.personalThoughtsBoard.fokeras.map((f) =>
                    f.thoughtBubbleId === mutationVars?.id
                      ? { ...f, thoughtBubbleId: null }
                      : f,
                  ),
                  bubbles: existing.personalThoughtsBoard.bubbles
                    .filter((b) => b.id !== mutationVars?.id)
                    .map((b) =>
                      b.thoughtBubbleId === mutationVars?.id
                        ? { ...b, thoughtBubbleId: null }
                        : b,
                    ),
                },
              },
            });
          }
        } else {
          const existing = cache.readQuery<ThoughtsBoardQuery>({
            query: ThoughtsBoardDocument,
            variables,
          });
          if (existing?.thoughtsBoard) {
            cache.writeQuery<ThoughtsBoardQuery>({
              query: ThoughtsBoardDocument,
              variables,
              data: {
                thoughtsBoard: {
                  ...existing.thoughtsBoard,
                  fokeras: existing.thoughtsBoard.fokeras.map((f) =>
                    f.thoughtBubbleId === mutationVars?.id
                      ? { ...f, thoughtBubbleId: null }
                      : f,
                  ),
                  bubbles: existing.thoughtsBoard.bubbles
                    .filter((b) => b.id !== mutationVars?.id)
                    .map((b) =>
                      b.thoughtBubbleId === mutationVars?.id
                        ? { ...b, thoughtBubbleId: null }
                        : b,
                    ),
                },
              },
            });
          }
        }
      },
      optimisticResponse: {
        deleteThoughtBubble: true,
      },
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
    }>({ isOpen: false, title: '', description: '', onConfirm: () => {} });

    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);

    const [exportDialog, setExportDialog] = React.useState<{
      isOpen: boolean;
    }>({ isOpen: false });

    const { workspaceId } = useWorkspace();
    const { data: projectsData, loading: projectsLoading } = useQuery(
      GetMyProjectsDocument,
      {
        variables: { workspaceId: workspaceId || '' },
        skip: !exportDialog.isOpen || !isPersonal,
      },
    );

    const [exportingProjectId, setExportingProjectId] = React.useState<
      string | null
    >(null);

    const handleExport = useCallback(
      async (targetProjectId: string) => {
        setExportingProjectId(targetProjectId);
        const selectedNodes = nodes.filter((n) => n.selected);
        const fokeraIds = selectedNodes
          .filter((n) => n.type === 'fokera')
          .map((n) => n.id.split('-')[1])
          .filter(Boolean) as string[];
        const bubbleIds = selectedNodes
          .filter((n) => n.type === 'bubble')
          .map((n) => n.id.split('-')[1])
          .filter(Boolean) as string[];

        try {
          await importFromPersonal({
            variables: {
              projectId: targetProjectId,
              fokeraIds: fokeraIds.length > 0 ? fokeraIds : undefined,
              bubbleIds: bubbleIds.length > 0 ? bubbleIds : undefined,
            },
          });
        } finally {
          setExportingProjectId(null);
        }
      },
      [nodes, importFromPersonal],
    );
    const [justCreatedNodeId, setJustCreatedNodeId] = React.useState<
      string | null
    >(null);
    const [isSelectorMode, setIsSelectorMode] = React.useState(false);

    const findEmptySpace = useCallback(
      (type: 'fokera' | 'bubble') => {
        const width = type === 'fokera' ? 400 : 600;
        const height = type === 'fokera' ? 300 : 500;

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
      if (!boardData?.id) return;

      const pos = findEmptySpace('fokera');

      await createFokera({
        variables: {
          thoughtsBoardId: boardData.id,
          positionX: pos.x,
          positionY: pos.y,
          name: 'FOKERA',
        },
      });
    }, [boardData, createFokera, findEmptySpace]);

    const handleAddBubble = useCallback(async () => {
      if (!boardData?.id) return;

      const pos = findEmptySpace('bubble');

      await createBubble({
        variables: {
          thoughtsBoardId: boardData.id,
          positionX: pos.x,
          positionY: pos.y,
          label: 'BUBBLE',
        },
      });
    }, [boardData, createBubble, findEmptySpace]);

    const addFokeraRef = React.useRef(handleAddFokera);
    const addBubbleRef = React.useRef(handleAddBubble);

    useEffect(() => {
      addFokeraRef.current = handleAddFokera;
      addBubbleRef.current = handleAddBubble;
    }, [handleAddFokera, handleAddBubble]);

    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        const isN = e.key.toLowerCase() === 'n' || e.code === 'KeyN';
        const isAltN = e.altKey && !e.ctrlKey && !e.metaKey && isN;
        const isCtrlAltN = e.altKey && (e.ctrlKey || e.metaKey) && isN;

        if (isAltN || isCtrlAltN) {
          const target = e.target as HTMLElement;
          if (
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable ||
            target.closest('.fokera-editor-textarea')
          ) {
            return;
          }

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
        if (!boardData?.id) return;

        setConfirmConfig({
          isOpen: true,
          title: 'Delete Fokera',
          description: 'Are you sure you want to delete this fokera?',
          confirmText: 'Delete',
          onConfirm: async () => {
            const currentStrings =
              (boardData.strings as RedStringInput[]) || [];
            const updatedStrings = currentStrings.filter(
              (s) => s.fromFokeraId !== id && s.toFokeraId !== id,
            );

            await deleteFokera({
              variables: {
                id,
                boardId: boardData.id,
                strings: updatedStrings,
              },
            });
          },
        });
      },
      [boardData, deleteFokera],
    );

    const handleDeleteString = useCallback(
      async (stringId: string) => {
        if (!boardData?.id) return;

        const currentStrings = (boardData.strings as RedStringInput[]) || [];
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
            boardId: boardData.id,
            strings: updatedStrings,
          },
        });
      },
      [boardData, updateStrings],
    );

    const handleDeleteBubble = useCallback(
      async (id: string) => {
        if (!boardData?.id) return;

        setConfirmConfig({
          isOpen: true,
          title: 'Delete Thought Bubble',
          description:
            'Are you sure you want to delete this thought bubble? Items inside will be moved to the main board.',
          confirmText: 'Delete',
          onConfirm: async () => {
            await deleteBubble({
              variables: {
                id,
                deleteFokeras: false,
              },
            });
          },
        });
      },
      [boardData, deleteBubble],
    );

    const handleClearAll = useCallback(async () => {
      if (!boardData?.id) return;

      setConfirmConfig({
        isOpen: true,
        title: 'Clear Board',
        description:
          'Are you sure you want to clear the entire board? This action is permanent and cannot be undone.',
        confirmText: 'Clear Everything',
        onConfirm: async () => {
          await clearBoard({ variables: { boardId: boardData!.id } });
        },
      });
    }, [boardData, clearBoard]);

    const handleDeleteSelected = useCallback(async () => {
      if (!boardData?.id) return;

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
            const currentStrings =
              (boardData!.strings as RedStringInput[]) || [];
            const fokeraIdsSet = new Set(fokeraIds);
            const updatedStrings: RedStringInput[] = currentStrings
              .filter(
                (s) =>
                  !fokeraIdsSet.has(s.fromFokeraId) &&
                  !fokeraIdsSet.has(s.toFokeraId),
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
                boardId: boardData!.id,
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
    }, [boardData, nodes, deleteFokeras, deleteThoughtBubbles]);

    useEffect(() => {
      if (boardData) {
        const board = boardData;

        const fokeraNodes = (board.fokeras || []).map((f) => {
          const lock = getBlockLock(f.id);
          const presence = remoteUsers.filter((u) => u.blockId === f.id);
          return {
            id: `fokera-${f.id}`,
            type: 'fokera',
            position: { x: f.positionX, y: f.positionY },
            draggable: !lock.lockedBy,
            parentNode: f.thoughtBubbleId
              ? `bubble-${f.thoughtBubbleId}`
              : undefined,
            data: {
              ...f,
              ...lock,
              presence,
              updatePresenceWithBlock,
              thoughtsBoard: board,
              isNew: justCreatedNodeId === `fokera-${f.id}`,
              onDelete: () => handleDeleteFokera(f.id),
              onResizeEnd: ((
                _e: unknown,
                params: { width: number; height: number },
              ) => {
                updateFokeraSize({
                  variables: {
                    id: f.id,
                    width: params.width,
                    height: params.height,
                  },
                });
              }) as unknown as OnResizeEnd,
            },
            style: { width: f.width, height: f.height },
            zIndex: f.id === justCreatedNodeId ? 1000 : 1,
            dragHandle: `.fokera-handle-${f.id}`,
          };
        });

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
            onResizeEnd: ((_event: unknown, params: unknown) => {
              const p = params as { width: number; height: number };
              updateBubbleSize({
                variables: {
                  id: b.id,
                  width: p.width,
                  height: p.height,
                },
              });
            }) as unknown as OnResizeEnd,
          },
          style: { width: b.width, height: b.height },
          zIndex: b.thoughtBubbleId ? 5 : 1,
          dragHandle: `.bubble-handle-${b.id}`,
        }));

        setNodes((prevNodes) => {
          const newNodes = [...bubbleNodes, ...fokeraNodes];

          return newNodes.map((newNode) => {
            const prevNode = prevNodes.find((n) => n.id === newNode.id);
            if (!prevNode) return newNode;
            if (prevNode.dragging) return prevNode;
            const finalZIndex = prevNode.selected ? 1000 : newNode.zIndex;

            return {
              ...newNode,
              selected: prevNode.selected,
              zIndex: finalZIndex,
            };
          });
        });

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
              isReadOnly,
            },
          }),
        );
        setEdges(stringEdges);
      }
    }, [
      boardData,
      setNodes,
      setEdges,
      updateBubbleSize,
      updateFokeraSize,
      handleDeleteFokera,
      handleDeleteString,
      handleDeleteBubble,
      justCreatedNodeId,
      lockedBy,
      lockedByName,
      updatePresenceWithBlock,
      getBlockLock,
      remoteUsers,
      isReadOnly,
    ]);

    useEffect(() => {
      if (boardData && nodes.length > 0) {
        const timer = setTimeout(() => {
          fitView({ duration: 800, padding: 0.2 });
        }, 100);
        return () => clearTimeout(timer);
      }
    }, [boardData, nodes.length, fitView]);

    const addEvent = useNotificationStore((s) => s.addEvent);
    const { data: session } = useSession();

    useSubscription(DocumentUpdatedDocument, {
      variables: { documentId: boardData?.id ?? '' },
      skip: !boardData?.id || !session?.user?.id,
      onData: ({ data }) => {
        const event = data.data?.documentUpdated;
        if (event && event.updatedBy !== session?.user?.id) {
          addEvent({
            id: `board-upd-${Date.now()}`,
            type: 'board_update',
            message: 'Board Updated',
            description: event.updatedByName
              ? `${event.updatedByName} updated the board.`
              : `A teammate updated this board.`,
            docId: boardData?.id,
            docName: event.documentName || 'Thoughts Board',
            userId: event.updatedBy,
            actorId: event.updatedBy,
            actorName: event.updatedByName || 'Unknown',
            read: false,
            createdAt: new Date().toISOString(),
          });
        }
      },
    });

    const onNodeDragStop = useCallback(
      (_event: React.MouseEvent, node: Node) => {
        const dbId = node.id.split('-')[1];
        if (!dbId) return;

        if (node.id.startsWith('fokera-') || node.id.startsWith('bubble-')) {
          const isFokera = node.id.startsWith('fokera-');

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
                absolutePos.x <=
                  absPos.x + ((n.style?.width as number) || 600) &&
                absolutePos.y <=
                  absPos.y + ((n.style?.height as number) || 500),
            )
            .sort((a, b) => a.area - b.area);

          const firstParent =
            possibleParents.length > 0 ? possibleParents[0] : null;
          const overlappingBubble = firstParent ? firstParent.node : null;

          const newParentId = overlappingBubble
            ? (overlappingBubble.id.split('-')[1] as string)
            : null;

          let finalX = absolutePos.x;
          let finalY = absolutePos.y;

          if (overlappingBubble && firstParent) {
            finalX = absolutePos.x - firstParent.absPos.x;
            finalY = absolutePos.y - firstParent.absPos.y;
          }

          const hasMoved =
            Math.abs(finalX - (node.data.positionX || 0)) > 0.1 ||
            Math.abs(finalY - (node.data.positionY || 0)) > 0.1 ||
            newParentId !== (node.data.thoughtBubbleId || null);

          if (!hasMoved) return;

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

          if (!fromId || !toId || !boardData?.id) return;

          const newString = {
            id: `string-${Date.now()}`,
            fromFokeraId: fromId,
            toFokeraId: toId,
            sourceHandle: params.sourceHandle,
            targetHandle: params.targetHandle,
          };

          const currentStrings = (boardData?.strings as RedStringInput[]) || [];
          updateStrings({
            variables: {
              boardId: boardData.id,
              strings: [...currentStrings, newString],
            },
          });
        }
      },
      [boardData, updateStrings],
    );

    const handleShare = useCallback(async () => {
      if (!boardData?.id) return;
      const isPublic = !boardData.isPublic;
      await toggleBoardPublic({
        variables: { boardId: boardData.id, isPublic },
      });
      if (isPublic && boardData.shareToken) {
        const shareUrl = `${window.location.origin}/share/${boardData.shareToken}`;
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Public link copied to clipboard!');
      } else {
        toast.info('Board is now private');
      }
    }, [boardData, toggleBoardPublic]);

    const handleImport = useCallback(async () => {
      if (!projectId) return;
      setConfirmConfig({
        isOpen: true,
        title: 'Import from Personal Board',
        description:
          'This will add your personal thoughts to the current team board. Do you want to proceed?',
        confirmText: 'Import Now',
        onConfirm: async () => {
          await importFromPersonal({ variables: { projectId } });
        },
      });
    }, [projectId, importFromPersonal]);

    const onConfirmNaming = async (name: string) => {
      if (!boardData?.id) return;

      if (namingConfig.type === 'fokera') {
        const { data: result } = await createFokera({
          variables: {
            thoughtsBoardId: boardData.id,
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
            thoughtsBoardId: boardData.id,
            positionX: Math.random() * 200,
            positionY: Math.random() * 200,
            label: name,
          },
        });
      }
      setNamingConfig({ ...namingConfig, isOpen: false });
    };

    if (loading && !boardData)
      return <LogyxLoader isLoading={loading} fullScreen={false} />;

    return (
      <div
        ref={setContainerRef}
        className="thoughts-board-container w-full h-full relative"
      >
        <ContextMenu>
          <ContextMenuTrigger className="w-full h-full" disabled={isReadOnly}>
            <ReactFlow
              nodes={nodes.map((n) => ({
                ...n,
                data: { ...n.data, isReadOnly },
              }))}
              edges={edges}
              onNodesChange={(changes) => {
                if (isReadOnly) return;
                onNodesChange(changes);
              }}
              onEdgesChange={(changes) => {
                if (isReadOnly) return;
                onEdgesChange(changes);
              }}
              onNodeDragStop={(event, node) => {
                if (isReadOnly) return;
                onNodeDragStop(event, node);
              }}
              onConnect={(params) => {
                if (isReadOnly) return;
                onConnect(params);
              }}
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
              nodesDraggable={!isReadOnly}
              nodesConnectable={!isReadOnly}
              elementsSelectable={true}
              fitView
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={25}
                size={1.5}
                color="#6155f5"
                className="opacity-50"
              />
              <Controls
                position="bottom-left"
                className="thoughts-view-controls"
              />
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
                className="thoughts-minimap backdrop-blur-xl"
              />
              <Panel
                position={isNarrow ? 'bottom-center' : 'top-center'}
                className="thoughts-controls-panel flex gap-2 p-4"
              >
                {!isReadOnly && (
                  <>
                    {isNarrow ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="sm"
                            variant="solid"
                            className="h-10 px-4 rounded-full bg-[#6155f5] text-white shadow-xl hover:bg-[#6155f5]/90 flex gap-2 items-center border border-white/20 backdrop-blur-md"
                          >
                            <Menu className="h-4 w-4" />
                            <span className="font-semibold tracking-wide">
                              Board Actions
                            </span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="center"
                          side="top"
                          className="w-56 glass-card border-border shadow-2xl p-2"
                        >
                          <DropdownMenuItem
                            onClick={handleAddFokera}
                            disabled={isCreatingFokera}
                            className="flex gap-2 items-center p-2 cursor-pointer transition-colors"
                          >
                            {isCreatingFokera ? (
                              <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            ) : (
                              <Plus className="h-4 w-4 text-primary" />
                            )}
                            <span>Summon Fokera</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={handleAddBubble}
                            disabled={isCreatingBubble}
                            className="flex gap-2 items-center p-2 cursor-pointer transition-colors"
                          >
                            {isCreatingBubble ? (
                              <Loader2 className="h-4 w-4 animate-spin text-[#9333ea]" />
                            ) : (
                              <Plus className="h-4 w-4 text-[#9333ea]" />
                            )}
                            <span>Add Bubble</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-border/50" />
                          <DropdownMenuItem
                            onClick={() => setIsSelectorMode(!isSelectorMode)}
                            className="flex gap-2 items-center p-2 cursor-pointer transition-colors"
                          >
                            {isSelectorMode ? (
                              <SquareDashedMousePointer className="h-4 w-4 text-primary" />
                            ) : (
                              <MousePointer2 className="h-4 w-4" />
                            )}
                            <span>
                              {isSelectorMode ? 'Disable Selector' : 'Selector'}
                            </span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-border/50" />
                          {isPersonal && (
                            <DropdownMenuItem
                              onClick={handleShare}
                              className="flex gap-2 items-center p-2 cursor-pointer transition-colors"
                            >
                              <Share2 className="h-4 w-4" />
                              <span>
                                {boardData?.isPublic ? 'Shared' : 'Share'}
                              </span>
                            </DropdownMenuItem>
                          )}
                          {!isPersonal && projectId && (
                            <DropdownMenuItem
                              onClick={handleImport}
                              className="flex gap-2 items-center p-2 cursor-pointer transition-colors"
                            >
                              <Import className="h-4 w-4" />
                              <span>Import Personal</span>
                            </DropdownMenuItem>
                          )}
                          {isPersonal && (
                            <DropdownMenuItem
                              onClick={() => setExportDialog({ isOpen: true })}
                              className="flex gap-2 items-center p-2 cursor-pointer transition-colors"
                            >
                              <Import className="h-4 w-4 rotate-180" />
                              <span>Export to Team</span>
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <>
                        <Tooltip delayDuration={400}>
                          <TooltipTrigger asChild>
                            <Button
                              size="sm"
                              variant="bordered"
                              onClick={handleAddFokera}
                              disabled={isCreatingFokera}
                              aria-label="Summon Fokera (Alt+N)"
                            >
                              {isCreatingFokera ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : (
                                <Plus className="mr-2 h-4 w-4" />
                              )}
                              Summon Fokera
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>
                              Summon Fokera{' '}
                              <span className="opacity-60 ml-1.5 font-mono text-[10px]">
                                Alt+N
                              </span>
                            </p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip delayDuration={400}>
                          <TooltipTrigger asChild>
                            <Button
                              size="sm"
                              variant="bordered"
                              onClick={handleAddBubble}
                              disabled={isCreatingBubble}
                              aria-label="Add Bubble (Ctrl+Alt+N)"
                            >
                              {isCreatingBubble ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : (
                                <Plus className="mr-2 h-4 w-4" />
                              )}
                              Add Bubble
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>
                              Add Thought Bubble{' '}
                              <span className="opacity-60 ml-1.5 font-mono text-[10px]">
                                Ctrl+Alt+N
                              </span>
                            </p>
                          </TooltipContent>
                        </Tooltip>

                        <div className="w-px h-8 bg-[#6155f5]/20 mx-2" />
                        <Tooltip delayDuration={400}>
                          <TooltipTrigger asChild>
                            <Button
                              size="sm"
                              variant={isSelectorMode ? 'solid' : 'bordered'}
                              onClick={() => setIsSelectorMode(!isSelectorMode)}
                              className={
                                isSelectorMode ? 'bg-[#6155f5] text-white' : ''
                              }
                              aria-label={
                                isSelectorMode
                                  ? 'Disable Selector'
                                  : 'Enable Selector'
                              }
                            >
                              {isSelectorMode ? (
                                <SquareDashedMousePointer className="mr-2 h-4 w-4" />
                              ) : (
                                <MousePointer2 className="mr-2 h-4 w-4" />
                              )}
                              {isSelectorMode ? 'Selector Active' : 'Selector'}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>
                              {isSelectorMode
                                ? 'Switch to Pan Mode'
                                : 'Switch to Selection Mode'}
                            </p>
                          </TooltipContent>
                        </Tooltip>

                        <div className="w-px h-8 bg-[#6155f5]/20 mx-2" />
                        {isPersonal && (
                          <Button
                            size="sm"
                            variant={boardData?.isPublic ? 'solid' : 'bordered'}
                            onClick={handleShare}
                            className={
                              boardData?.isPublic ? 'bg-primary text-white' : ''
                            }
                          >
                            <Share2 className="mr-2 h-4 w-4" />
                            {boardData?.isPublic ? 'Shared' : 'Share'}
                          </Button>
                        )}
                        {!isPersonal && projectId && (
                          <Button
                            size="sm"
                            variant="bordered"
                            onClick={handleImport}
                          >
                            <Import className="mr-2 h-4 w-4" /> Import Personal
                          </Button>
                        )}
                        {isPersonal && (
                          <Button
                            size="sm"
                            variant="bordered"
                            onClick={() => setExportDialog({ isOpen: true })}
                          >
                            <Import className="mr-2 h-4 w-4 rotate-180" />{' '}
                            Export to Team
                          </Button>
                        )}
                      </>
                    )}
                  </>
                )}

                {isReadOnly && (
                  <div className="bg-background/80 backdrop-blur-md px-4 py-2 rounded-full border border-border shadow-xl text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                    <span className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse" />
                    Read Only Mode
                  </div>
                )}
              </Panel>
            </ReactFlow>
          </ContextMenuTrigger>

          <ContextMenuContent className="w-64 bg-background/80 backdrop-blur-xl border-[#6155f5]/20 shadow-2xl rounded-2xl p-2">
            {!isReadOnly && (
              <>
                <ContextMenuItem
                  onClick={handleAddFokera}
                  disabled={isCreatingFokera}
                  className="flex items-center gap-2 font-black uppercase text-[10px] tracking-widest text-[#6155f5] hover:bg-[#6155f5]/10 rounded-xl cursor-pointer py-3 transition-all"
                >
                  {isCreatingFokera ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Zap className="w-4 h-4" />
                  )}
                  Summon Fokera
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={handleAddBubble}
                  disabled={isCreatingBubble}
                  className="flex items-center gap-2 font-black uppercase text-[10px] tracking-widest text-[#6155f5] hover:bg-[#6155f5]/10 rounded-xl cursor-pointer py-3 transition-all"
                >
                  {isCreatingBubble ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  Add Bubble
                </ContextMenuItem>
                <ContextMenuSeparator className="bg-[#6155f5]/10 my-1" />
              </>
            )}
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
            {!isReadOnly && (
              <>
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
              </>
            )}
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

        <Dialog
          open={exportDialog.isOpen}
          onOpenChange={(open) => setExportDialog({ isOpen: open })}
        >
          <DialogContent className="sm:max-w-[425px] bg-background/80 backdrop-blur-xl border-[#6155f5]/20">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Import className="w-5 h-5 rotate-180 text-[#6155f5]" />
                Export to Team Board
              </DialogTitle>
            </DialogHeader>
            <DialogBody className="py-4">
              <p className="text-sm text-muted-foreground mb-4">
                Select a project to export the{' '}
                {nodes.filter((n) => n.selected).length > 0
                  ? 'selected'
                  : 'all'}{' '}
                items from your personal board.
                <span className="text-destructive font-bold block mt-2">
                  Note: Exported items will be deleted from your personal board
                  to prevent duplicates.
                </span>
              </p>
              <ScrollArea className="h-[200px] rounded-md border border-[#6155f5]/10 p-2">
                {projectsLoading ? (
                  <div className="flex justify-center py-4 text-xs animate-pulse">
                    Loading projects...
                  </div>
                ) : (
                  <div className="space-y-1">
                    {projectsData?.myProjects.map((project) => (
                      <Button
                        key={project.id}
                        variant="ghost"
                        className="w-full justify-start text-left hover:bg-[#6155f5]/10"
                        onClick={() => handleExport(project.id)}
                        disabled={isExporting}
                      >
                        {exportingProjectId === project.id && (
                          <Loader2
                            className="mr-2 h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                        )}
                        {project.name}
                      </Button>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </DialogBody>
            <DialogFooter>
              <Button
                variant="bordered"
                onClick={() => setExportDialog({ isOpen: false })}
              >
                Cancel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Interactive Hint - responsive version */}
        <div className="interactive-hint-container absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none z-10 transition-all duration-300">
          <div
            className={`glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl transition-all duration-300 ${
              isNarrow ? 'opacity-0 translate-y-4 scale-95' : 'opacity-100'
            }`}
          >
            Drag Fokeras • Group in Bubbles • Connect with Strings
          </div>
        </div>
      </div>
    );
  },
);

ThoughtsBoardInner.displayName = 'ThoughtsBoardInner';
