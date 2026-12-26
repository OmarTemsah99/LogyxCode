'use client';

import React, {
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  horizontalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { useQuery, useMutation } from '@apollo/client/react';
import { toast } from 'sonner';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import {
  GetKanbanTicketsDocument,
  CreateKanbanTicketDocument,
  MoveKanbanTicketDocument,
  DeleteKanbanTicketDocument,
  UpdateKanbanTicketDocument,
  ClearCompletedTicketsDocument,
  GetProjectDocument,
  GetWorkspaceMembersDocument,
  GetKanbanColumnsDocument,
  CreateKanbanColumnDocument,
  UpdateKanbanColumnDocument,
  DeleteKanbanColumnDocument,
  MoveKanbanColumnDocument,
  TicketPriority,
  GetKanbanTicketsQuery,
  GetKanbanColumnsQuery,
  MoveKanbanTicketMutation,
  CreateKanbanTicketMutationVariables,
  MoveKanbanTicketMutationVariables,
  UpdateKanbanTicketMutationVariables,
} from '@/src/gql/graphql';
import { Users, X, Check, FilterX, Plus, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import './KanbanBoard.css';
import { KanbanColumn } from './KanbanColumn';
import { KanbanTicketCard } from './KanbanTicketCard';
import { TicketDialog } from './TicketDialog';
import { getStatusColor } from './TicketDialog/ticket-dialog.types';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import { useSession } from '@/lib/auth-client';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { useQueryErrorType } from '@/hooks/useQueryErrorType';
import { useWorkspacePermissions } from '@/hooks/use-workspace-permissions';
import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { KanbanSkeleton } from './KanbanSkeleton';
import { PluginSlotActions } from '@/components/plugins/PluginSlotActions';

// ── Types ──────────────────────────────────────────────────────────────────

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

interface DialogState {
  open: boolean;
  /** undefined = create mode */
  ticketId?: string;
  defaultStatus: string;
}

// ── Component ──────────────────────────────────────────────────────────────

export const KanbanBoard = ({
  projectId,
  initialTicketId,
  onClearInitialTicket,
}: {
  projectId: string;
  onClose?: () => void;
  initialTicketId?: string;
  onClearInitialTicket?: () => void;
}) => {
  const { data, loading, error, refetch } = useQuery(GetKanbanTicketsDocument, {
    variables: { projectId },
    skip: !projectId,
  });

  const {
    data: columnsData,
    loading: columnsLoading,
    error: columnsError,
  } = useQuery(GetKanbanColumnsDocument, {
    variables: { projectId },
    skip: !projectId,
  });

  const errorType = useQueryErrorType(error || columnsError);

  const { data: sessionData } = useSession();
  const { data: projectData } = useQuery(GetProjectDocument, {
    variables: { id: projectId },
    skip: !projectId,
  });
  const workspaceId = projectData?.project?.organizationId;
  const { data: membersData } = useQuery(GetWorkspaceMembersDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
  });
  const { isViewer, canEditContent, canDeleteItem } =
    useWorkspacePermissions(workspaceId);

  const [localColumns, setLocalColumns] = useState<
    GetKanbanColumnsQuery['kanbanColumns']
  >([]);

  useEffect(() => {
    if (columnsData?.kanbanColumns) {
      const sorted = [...columnsData.kanbanColumns].sort(
        (a, b) => a.position - b.position,
      );
      setLocalColumns(sorted);
    }
  }, [columnsData?.kanbanColumns]);

  const columns = localColumns;

  const [createTicket] = useMutation(CreateKanbanTicketDocument, {
    update: (cache, { data: mutationData }) => {
      const newTicket = mutationData?.createKanbanTicket;
      if (!newTicket) return;

      const existingData = cache.readQuery<GetKanbanTicketsQuery>({
        query: GetKanbanTicketsDocument,
        variables: { projectId },
      });

      if (existingData) {
        cache.writeQuery({
          query: GetKanbanTicketsDocument,
          variables: { projectId },
          data: {
            ...existingData,
            kanbanTickets: [...existingData.kanbanTickets, newTicket],
          },
        });
      }
    },
    optimisticResponse: (vars: CreateKanbanTicketMutationVariables) => ({
      __typename: 'Mutation' as const,
      createKanbanTicket: {
        __typename: 'KanbanTicket' as const,
        id: `temp-${Date.now()}`,
        title: vars.input.title,
        description: vars.input.description || null,
        status: vars.input.status || columns[0]?.id || '',
        priority: vars.input.priority || TicketPriority.Medium,
        position: 0,
        projectId: vars.input.projectId,
        dueDate: vars.input.dueDate ? new Date(vars.input.dueDate) : null,
        createdAt: new Date(),
        updatedAt: new Date(),
        authorId: sessionData?.user?.id || '',
        assigneeIds: vars.input.assigneeIds || [],
        commentCount: 0,
        attachmentCount: 0,
        author: {
          __typename: 'User' as const,
          id: sessionData?.user?.id || '',
          name: sessionData?.user?.name || 'You',
          email: sessionData?.user?.email || '',
          image: sessionData?.user?.image || null,
        },
        assignees: [],
      },
    }),
    onCompleted: () => toast.success('Ticket created'),
  });

  const [moveTicket] = useMutation(MoveKanbanTicketDocument, {
    onCompleted: () => toast.success('Ticket moved'),
    optimisticResponse: (vars: MoveKanbanTicketMutationVariables) => {
      const ticket = localTickets.find((t) => t.id === vars.input.id);
      if (!ticket) {
        throw new Error('Ticket not found for optimistic response');
      }
      return {
        __typename: 'Mutation' as const,
        moveKanbanTicket: {
          __typename: 'KanbanTicket' as const,
          id: ticket.id,
          title: ticket.title,
          status: vars.input.status,
          priority: ticket.priority,
          position: vars.input.position,
          assigneeIds: ticket.assigneeIds,
          commentCount: ticket.commentCount,
          attachmentCount: ticket.attachmentCount,
          author: {
            __typename: 'User' as const,
            id: ticket.author.id,
            name: ticket.author.name,
            image: ticket.author.image,
          },
          assignees: (ticket.assignees || []).map(
            (a: {
              id: string;
              name?: string | null;
              image?: string | null;
            }) => ({
              __typename: 'User' as const,
              id: a.id,
              name: a.name,
              image: a.image,
            }),
          ),
        },
      } as MoveKanbanTicketMutation;
    },
  });

  const [updateTicket] = useMutation(UpdateKanbanTicketDocument, {
    onCompleted: () => toast.success('Ticket updated'),
    optimisticResponse: (vars: UpdateKanbanTicketMutationVariables) => {
      const ticket = localTickets.find((t) => t.id === vars.input.id);
      if (!ticket) {
        throw new Error('Ticket not found for optimistic response');
      }
      return {
        __typename: 'Mutation' as const,
        updateKanbanTicket: {
          __typename: 'KanbanTicket' as const,
          ...ticket,
          title: vars.input.title ?? ticket.title,
          description:
            vars.input.description !== undefined
              ? vars.input.description
              : ((ticket as unknown as { description?: unknown }).description ??
                null),
          status: vars.input.status ?? ticket.status,
          priority: (vars.input.priority as TicketPriority) ?? ticket.priority,
          dueDate: vars.input.dueDate
            ? new Date(vars.input.dueDate)
            : ticket.dueDate,
          assigneeIds: vars.input.assigneeIds ?? ticket.assigneeIds,
          updatedAt: new Date(),
        },
      };
    },
  });

  const [deleteTicket] = useMutation(DeleteKanbanTicketDocument, {
    update: (cache, { data: mutationData }, { variables }) => {
      const success = mutationData?.deleteKanbanTicket;
      if (!success) return;

      const deletedId = variables?.id;
      if (!deletedId) return;

      const existingData = cache.readQuery<GetKanbanTicketsQuery>({
        query: GetKanbanTicketsDocument,
        variables: { projectId },
      });

      if (existingData) {
        cache.writeQuery({
          query: GetKanbanTicketsDocument,
          variables: { projectId },
          data: {
            ...existingData,
            kanbanTickets: existingData.kanbanTickets.filter(
              (t) => t.id !== deletedId,
            ),
          },
        });
      }
    },
    onCompleted: () => {
      toast.success('Ticket deleted');
      setDialogState((prev) => ({ ...prev, open: false }));
    },
  });

  const [clearCompletedTickets] = useMutation(ClearCompletedTicketsDocument, {
    update: (cache, { data: mutationData }) => {
      const success = mutationData?.clearCompletedTickets;
      if (!success) return;

      const completedColumns = columns.filter(
        (col) => col.name.toLowerCase() === 'completed',
      );
      const completedColumnIds = new Set(completedColumns.map((col) => col.id));

      const existingData = cache.readQuery<GetKanbanTicketsQuery>({
        query: GetKanbanTicketsDocument,
        variables: { projectId },
      });

      if (existingData) {
        cache.writeQuery({
          query: GetKanbanTicketsDocument,
          variables: { projectId },
          data: {
            ...existingData,
            kanbanTickets: existingData.kanbanTickets.filter(
              (t) => !completedColumnIds.has(t.status),
            ),
          },
        });
      }
    },
    onCompleted: () => toast.success('Cleared all completed tickets'),
  });

  // ── Columns Mutations ──────────────────────────────────────────────────

  const [createColumn] = useMutation(CreateKanbanColumnDocument, {
    refetchQueries: [
      { query: GetKanbanColumnsDocument, variables: { projectId } },
    ],
    onCompleted: () => toast.success('Column created'),
  });

  const [updateColumn] = useMutation(UpdateKanbanColumnDocument, {
    refetchQueries: [
      { query: GetKanbanColumnsDocument, variables: { projectId } },
    ],
    onCompleted: () => toast.success('Column renamed'),
  });

  const [deleteColumn] = useMutation(DeleteKanbanColumnDocument, {
    refetchQueries: [
      { query: GetKanbanColumnsDocument, variables: { projectId } },
      { query: GetKanbanTicketsDocument, variables: { projectId } },
    ],
    onCompleted: () => toast.success('Column deleted'),
  });

  const [moveColumn] = useMutation(MoveKanbanColumnDocument, {
    refetchQueries: [
      { query: GetKanbanColumnsDocument, variables: { projectId } },
    ],
  });

  // ── State ──────────────────────────────────────────────────────────────

  const [activeId, setActiveId] = useState<string | null>(null);
  const [localTickets, setLocalTickets] = useState<Ticket[]>([]);
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
  const [dialogState, setDialogState] = useState<DialogState>({
    open: false,
    defaultStatus: '',
  });
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearingCompleted, setIsClearingCompleted] = useState(false);
  const [isDeletingColumn, setIsDeletingColumn] = useState(false);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);
  const [columnToDelete, setColumnToDelete] = useState<{
    id: string;
    name: string;
    ticketCount: number;
  } | null>(null);
  const [ticketToDelete, setTicketToDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const [isCreatingColumn, setIsCreatingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');

  // ── Sync local state ───────────────────────────────────────────────────

  useEffect(() => {
    if (data?.kanbanTickets) {
      const sorted = [...data.kanbanTickets].sort(
        (a, b) => a.position - b.position,
      );
      setLocalTickets(sorted);
    }
  }, [data?.kanbanTickets]);

  // Set default status when columns load
  useEffect(() => {
    if (columns.length > 0 && !dialogState.defaultStatus) {
      setDialogState((prev) => ({
        ...prev,
        defaultStatus: columns[0]?.id || '',
      }));
    }
  }, [columns, dialogState.defaultStatus]);

  // ── Derived data ────────────────────────────────────────────────────────

  const filterableMembers = useMemo(() => {
    const ticketsByAssigneeId = new Map<string, number>();

    for (const ticket of localTickets) {
      for (const assigneeId of ticket.assigneeIds ?? []) {
        ticketsByAssigneeId.set(
          assigneeId,
          (ticketsByAssigneeId.get(assigneeId) ?? 0) + 1,
        );
      }
    }

    return (membersData?.workspaceMembers ?? [])
      .filter((member) => ticketsByAssigneeId.has(member.userId))
      .map((member) => ({
        ...member,
        ticketCount: ticketsByAssigneeId.get(member.userId) ?? 0,
      }))
      .sort((a, b) => {
        const aName = a.user?.name?.trim() || a.email || '';
        const bName = b.user?.name?.trim() || b.email || '';
        return aName.localeCompare(bName);
      });
  }, [localTickets, membersData?.workspaceMembers]);

  const selectedMembers = useMemo(() => {
    const selectedSet = new Set(selectedAssigneeIds);
    return filterableMembers.filter((member) => selectedSet.has(member.userId));
  }, [filterableMembers, selectedAssigneeIds]);

  const visibleTickets = useMemo(() => {
    if (selectedAssigneeIds.length === 0) return localTickets;

    const selectedSet = new Set(selectedAssigneeIds);
    return localTickets.filter((ticket) =>
      ticket.assigneeIds?.some((assigneeId) => selectedSet.has(assigneeId)),
    );
  }, [localTickets, selectedAssigneeIds]);

  const ticketsByStatus = useMemo(() => {
    const grouped: Record<string, Ticket[]> = {};
    for (const col of columns) {
      grouped[col.id] = [];
    }

    for (const ticket of visibleTickets) {
      const s = ticket.status;
      if (grouped[s]) {
        grouped[s]!.push(ticket);
      } else if (columns[0]) {
        // Fallback
        const fallbackColId = columns[0].id;
        if (!grouped[fallbackColId]) {
          grouped[fallbackColId] = [];
        }
        grouped[fallbackColId]!.push(ticket);
      }
    }

    return grouped;
  }, [visibleTickets, columns]);

  const isFilterActive = selectedAssigneeIds.length > 0;

  const selectedAssigneesSet = useMemo(
    () => new Set(selectedAssigneeIds),
    [selectedAssigneeIds],
  );

  const activeTicket = useMemo(
    () => localTickets.find((t: Ticket) => t.id === activeId),
    [localTickets, activeId],
  );

  const activeColumn = useMemo(
    () => localColumns.find((c) => c.id === activeId),
    [localColumns, activeId],
  );

  // ── DnD ─────────────────────────────────────────────────────────────────

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      if (isFilterActive) return;
      setActiveId(event.active.id as string);
    },
    [isFilterActive],
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      if (isFilterActive) return;
      const { active, over } = event;
      if (!over) return;

      const activeId = active.id;
      const overId = over.id;

      if (activeId === overId) return;

      const type = active.data.current?.type as 'ticket' | 'column' | undefined;

      if (type === 'column') {
        setLocalColumns((prev) => {
          const oldIndex = prev.findIndex((c) => c.id === activeId);
          const newIndex = prev.findIndex((c) => c.id === overId);
          if (oldIndex !== -1 && newIndex !== -1) {
            return arrayMove(prev, oldIndex, newIndex);
          }
          return prev;
        });
        return;
      }

      const activeTicket = localTickets.find((t) => t.id === activeId);
      const overTicket = localTickets.find((t) => t.id === overId);

      if (!activeTicket) return;

      const isOverAStatus = columns.some((c) => c.id === overId);

      setLocalTickets((prev) => {
        const activeIndex = prev.findIndex((t) => t.id === activeId);

        if (overTicket) {
          if (activeTicket.status !== overTicket.status) {
            const newTickets = [...prev];
            newTickets[activeIndex] = {
              ...activeTicket,
              status: overTicket.status,
            };
            const overIndex = newTickets.findIndex((t) => t.id === overId);
            return arrayMove(newTickets, activeIndex, overIndex);
          } else {
            const overIndex = prev.findIndex((t) => t.id === overId);
            return arrayMove(prev, activeIndex, overIndex);
          }
        }

        if (isOverAStatus) {
          const overStatus = overId as string;
          if (activeTicket.status !== overStatus) {
            const newTickets = [...prev];
            newTickets[activeIndex] = { ...activeTicket, status: overStatus };
            return newTickets;
          }
        }

        return prev;
      });
    },
    [isFilterActive, localTickets, columns],
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      if (isFilterActive) {
        setActiveId(null);
        return;
      }
      setActiveId(null);
      const { active, over } = event;
      if (!over) return;

      const type = active.data.current?.type as 'ticket' | 'column' | undefined;

      if (type === 'column') {
        const activeColumnId = active.id as string;
        const colIndex = localColumns.findIndex((c) => c.id === activeColumnId);
        if (colIndex !== -1) {
          const targetPosition = colIndex;

          const initialColumn = columnsData?.kanbanColumns.find(
            (c) => c.id === activeColumnId,
          );
          if (initialColumn?.position === targetPosition) {
            return;
          }

          try {
            await moveColumn({
              variables: { id: activeColumnId, position: targetPosition },
            });
          } catch (err) {
            console.error('Failed to move column:', err);
            toast.error('Failed to move column');
            if (columnsData?.kanbanColumns) {
              const sorted = [...columnsData.kanbanColumns].sort(
                (a, b) => a.position - b.position,
              );
              setLocalColumns(sorted);
            }
          }
        }
        return;
      }

      const ticketId = active.id as string;

      const finalTicket = localTickets.find((t) => t.id === ticketId);
      if (!finalTicket) return;

      const targetStatus = finalTicket.status;
      const statusTickets = localTickets.filter(
        (t) => t.status === targetStatus,
      );
      const targetPosition = statusTickets.findIndex((t) => t.id === ticketId);

      // Check if it actually moved relative to initial data
      const initialTicket = data?.kanbanTickets.find(
        (t: Ticket) => t.id === ticketId,
      );
      if (
        initialTicket?.status === targetStatus &&
        initialTicket?.position === targetPosition
      ) {
        return;
      }

      try {
        await moveTicket({
          variables: {
            input: {
              id: ticketId,
              status: targetStatus,
              position: targetPosition,
            },
          },
        });
      } catch (err) {
        console.error('Failed to move ticket:', err);
        toast.error('Failed to move ticket');
        if (data?.kanbanTickets) setLocalTickets(data.kanbanTickets);
      }
    },
    [
      isFilterActive,
      localTickets,
      localColumns,
      columnsData?.kanbanColumns,
      data?.kanbanTickets,
      moveTicket,
      moveColumn,
    ],
  );

  // ── Columns operations handlers ──────────────────────────────────────

  const boardScrollRef = useRef<HTMLDivElement>(null);
  const newColumnFormRef = useRef<HTMLDivElement>(null);

  const scrollBoardToRightEnd = useCallback(() => {
    requestAnimationFrame(() => {
      const container = boardScrollRef.current;
      if (container) {
        container.scrollTo({
          left: container.scrollWidth,
          behavior: 'smooth',
        });
      }
      newColumnFormRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'end',
      });
    });
  }, []);

  useEffect(() => {
    if (!isCreatingColumn) return;
    scrollBoardToRightEnd();
    const timer = window.setTimeout(scrollBoardToRightEnd, 80);
    return () => window.clearTimeout(timer);
  }, [isCreatingColumn, scrollBoardToRightEnd]);

  const handleCreateColumn = async () => {
    const name = newColumnName.trim();
    if (!name) return;
    try {
      await createColumn({ variables: { name, projectId } });
      setNewColumnName('');
      setIsCreatingColumn(false);
      window.setTimeout(scrollBoardToRightEnd, 60);
    } catch {
      toast.error('Failed to create column');
    }
  };

  const handleRenameColumn = useCallback(
    async (columnId: string, newName: string, color?: string) => {
      try {
        await updateColumn({
          variables: { id: columnId, name: newName, color },
        });
      } catch {
        toast.error('Failed to rename column');
      }
    },
    [updateColumn],
  );

  const handleDeleteColumn = useCallback(
    (columnId: string) => {
      const ticketCount = ticketsByStatus[columnId]?.length || 0;
      const columnName =
        columns.find((c) => c.id === columnId)?.name || 'this column';

      setColumnToDelete({
        id: columnId,
        name: columnName,
        ticketCount,
      });
    },
    [ticketsByStatus, columns],
  );

  const confirmDeleteColumn = useCallback(async () => {
    if (!columnToDelete) return;
    setIsDeletingColumn(true);
    try {
      await deleteColumn({ variables: { id: columnToDelete.id } });
      setColumnToDelete(null);
    } catch {
      toast.error('Failed to delete column');
    } finally {
      setIsDeletingColumn(false);
    }
  }, [deleteColumn, columnToDelete]);

  // ── Dialog handlers ──────────────────────────────────────────────────────

  const openCreate = useCallback((status: string) => {
    setDialogState({ open: true, ticketId: undefined, defaultStatus: status });
  }, []);

  const openView = useCallback(
    (ticketId: string) => {
      setDialogState({
        open: true,
        ticketId,
        defaultStatus: columns[0]?.id || '',
      });
    },
    [columns],
  );

  const lastOpenedInitialTicketRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialTicketId) {
      lastOpenedInitialTicketRef.current = null;
      return;
    }
    if (lastOpenedInitialTicketRef.current === initialTicketId) {
      return;
    }
    lastOpenedInitialTicketRef.current = initialTicketId;
    setDialogState((prev) => ({
      ...prev,
      open: true,
      ticketId: initialTicketId,
      defaultStatus: prev.defaultStatus || columns[0]?.id || '',
    }));
  }, [initialTicketId, columns]);

  const closeDialog = useCallback(() => {
    setDialogState((prev) => ({ ...prev, open: false }));
    onClearInitialTicket?.();
  }, [onClearInitialTicket]);

  const handleCreate = useCallback(
    async (formData: {
      title: string;
      description?: string;
      priority?: TicketPriority;
      assigneeIds?: string[];
      dueDate?: Date | null;
      status?: string;
    }) => {
      return await createTicket({
        variables: {
          input: {
            title: formData.title,
            projectId,
            description: formData.description,
            priority: formData.priority,
            assigneeIds: formData.assigneeIds,
            dueDate: formData.dueDate,
            status:
              formData.status ||
              dialogState.defaultStatus ||
              columns[0]?.id ||
              '',
          },
        },
      });
    },
    [createTicket, projectId, dialogState.defaultStatus, columns],
  );

  const handleUpdate = useCallback(
    async (formData: {
      id: string;
      title: string;
      description?: string;
      priority?: TicketPriority;
      assigneeIds?: string[];
      dueDate?: Date | null;
      status?: string;
    }) => {
      await updateTicket({
        variables: {
          input: {
            id: formData.id,
            title: formData.title,
            description: formData.description,
            priority: formData.priority,
            assigneeIds: formData.assigneeIds,
            dueDate: formData.dueDate,
            status: formData.status,
          },
        },
      });
    },
    [updateTicket],
  );

  const handleDeleteTicket = useCallback(
    (ticketId: string) => {
      const target = localTickets.find((t) => t.id === ticketId);
      setTicketToDelete({
        id: ticketId,
        title: target?.title || 'this ticket',
      });
    },
    [localTickets],
  );

  const confirmDeleteTicket = useCallback(async () => {
    if (!ticketToDelete) return;
    setIsDeletingTicket(true);
    try {
      await deleteTicket({ variables: { id: ticketToDelete.id } });
      setTicketToDelete(null);
    } catch (err) {
      console.error('Failed to delete ticket:', err);
      toast.error('Failed to delete ticket');
    } finally {
      setIsDeletingTicket(false);
    }
  }, [deleteTicket, ticketToDelete]);

  const handleClearCompleted = useCallback(() => {
    setIsClearConfirmOpen(true);
  }, []);

  const confirmClearCompleted = useCallback(async () => {
    setIsClearingCompleted(true);
    try {
      await clearCompletedTickets({ variables: { projectId } });
      setIsClearConfirmOpen(false);
    } catch (err) {
      console.error('Failed to clear tickets:', err);
      toast.error('Failed to clear tickets');
    } finally {
      setIsClearingCompleted(false);
    }
  }, [clearCompletedTickets, projectId]);

  const toggleAssigneeFilter = useCallback((memberId: string) => {
    setSelectedAssigneeIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId],
    );
  }, []);

  const clearAssigneeFilters = useCallback(() => {
    setSelectedAssigneeIds([]);
  }, []);

  // ── Loading ──────────────────────────────────────────────────────────────

  if (loading || columnsLoading) return <KanbanSkeleton />;
  if (errorType === 'unauthorized') return <AccessDenied section="Kanban" />;
  if (errorType)
    return (
      <ErrorFallback section="Kanban" errorType={errorType} onRetry={refetch} />
    );

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="w-full h-full relative flex flex-col overflow-hidden">
      <div className="kanban-dots-bg" />

      {/* Compact Top Board Toolbar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-2.5 border-b border-border/40 bg-background/75 backdrop-blur-md shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-md border border-border bg-background/80 backdrop-blur-md shadow-xs gap-2 text-xs"
              >
                <Users className="size-3.5" />
                {isFilterActive
                  ? `${selectedAssigneeIds.length} member${selectedAssigneeIds.length === 1 ? '' : 's'}`
                  : 'Assigned members'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="start">
              <Command>
                <CommandInput placeholder="Filter by member..." />
                <CommandList>
                  <CommandEmpty>No assigned members found.</CommandEmpty>
                  <CommandGroup>
                    {filterableMembers.map((member) => {
                      const isSelected = selectedAssigneesSet.has(
                        member.userId,
                      );
                      const label =
                        member.user?.name?.trim() || member.email || 'Unknown';
                      const initials = label
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <CommandItem
                          key={member.id}
                          value={`${label} ${member.email ?? ''}`}
                          onSelect={() => toggleAssigneeFilter(member.userId)}
                          className="gap-3"
                        >
                          <Avatar className="size-7">
                            <AvatarImage
                              src={resolveUserAvatar(
                                member.user?.image,
                                member.userId || member.email || label,
                              )}
                            />
                            <AvatarFallback className="text-[10px]">
                              {initials || '?'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">
                              {label}
                            </div>
                            {member.email && (
                              <div className="truncate text-xs text-muted-foreground">
                                {member.email}
                              </div>
                            )}
                          </div>
                          <Badge variant="secondary" className="rounded-md">
                            {member.ticketCount}
                          </Badge>
                          {isSelected && (
                            <Check className="size-4 text-primary" />
                          )}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>

          <Badge
            variant="outline"
            className="h-7 rounded-md px-2.5 font-mono text-[11px] bg-muted text-foreground border border-border tabular-nums"
          >
            {visibleTickets.length}{' '}
            {visibleTickets.length === 1 ? 'ticket' : 'tickets'}
          </Badge>

          {isFilterActive && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedMembers.map((member) => {
                const label =
                  member.user?.name?.trim() || member.email || 'Unknown';

                return (
                  <Badge
                    key={member.id}
                    variant="secondary"
                    className="h-7 rounded-md px-2.5 gap-1.5 bg-background/80 backdrop-blur-md border border-border text-xs"
                  >
                    {label}
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground transition-colors"
                      onClick={() => toggleAssigneeFilter(member.userId)}
                      aria-label={`Remove ${label} filter`}
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </Badge>
                );
              })}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 rounded-md px-2.5 text-xs"
                onClick={clearAssigneeFilters}
              >
                <FilterX className="size-3.5" />
                Clear filters
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 ml-auto">
          {!isViewer && (
            <span className="hidden xl:inline-block text-[11px] text-muted-foreground">
              {isFilterActive
                ? 'Member filter active • Clear filters to drag tickets'
                : 'Drag tickets to reorder • Double-click column header to rename'}
            </span>
          )}
          <PluginSlotActions slot="kanban-header" projectId={projectId} />
          {isViewer ? (
            <Badge
              variant="outline"
              className="h-8 rounded-md px-3 text-xs text-muted-foreground"
            >
              Viewer (Read-Only)
            </Badge>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => openCreate(columns[0]?.id || '')}
            >
              <Plus className="size-3.5" />
              New Ticket
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 relative kanban-container">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div ref={boardScrollRef} className="kanban-board h-full">
            <SortableContext
              items={columns.map((col) => col.id)}
              strategy={horizontalListSortingStrategy}
            >
              {columns.map((col) => {
                const columnTickets = ticketsByStatus[col.id] || [];
                const statusClass = `status-${col.name.toLowerCase().replace(/\s+/g, '-')}`;
                const isCompletedColumn =
                  col.name.toLowerCase() === 'completed' ||
                  col.id.startsWith('col_cmp_');

                return (
                  <KanbanColumn
                    key={col.id}
                    status={col.id}
                    label={col.name}
                    statusClass={statusClass}
                    color={col.color || getStatusColor(col.name)}
                    count={columnTickets.length}
                    ticketIds={columnTickets.map((t: Ticket) => t.id)}
                    readOnly={!canEditContent}
                    onAddTicket={openCreate}
                    onClearAll={
                      canEditContent ? handleClearCompleted : undefined
                    }
                    onRenameColumn={
                      canEditContent ? handleRenameColumn : undefined
                    }
                    onDeleteColumn={
                      canEditContent ? handleDeleteColumn : undefined
                    }
                  >
                    <SortableContext
                      items={columnTickets.map((t: Ticket) => t.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {columnTickets.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground/50">
                          <p className="text-[11px] font-medium italic">
                            No tickets yet
                          </p>
                        </div>
                      )}
                      {columnTickets.map((ticket: Ticket) => (
                        <KanbanTicketCard
                          key={ticket.id}
                          ticket={ticket}
                          isCompleted={isCompletedColumn}
                          dragDisabled={isFilterActive || !canEditContent}
                          onClick={openView}
                          onEdit={canEditContent ? openView : undefined}
                          onDelete={
                            canDeleteItem(ticket.authorId)
                              ? handleDeleteTicket
                              : undefined
                          }
                        />
                      ))}
                    </SortableContext>
                  </KanbanColumn>
                );
              })}
            </SortableContext>

            {/* Add Column Sleek Button */}
            {canEditContent && (
              <div
                ref={newColumnFormRef}
                className="shrink-0 flex items-start pt-1 pl-1 pr-2 relative z-10"
              >
                {isCreatingColumn ? (
                  <div className="flex flex-col p-3 w-64 bg-background/80 backdrop-blur-md border border-dashed border-primary/30 rounded-xl shadow-xl">
                    <Input
                      placeholder="Column name..."
                      value={newColumnName}
                      onChange={(e) => setNewColumnName(e.target.value)}
                      className="mb-2 h-8 text-xs font-medium"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreateColumn();
                        if (e.key === 'Escape') setIsCreatingColumn(false);
                      }}
                      autoFocus
                    />
                    <div className="flex gap-2 justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-[11px] px-2"
                        onClick={() => {
                          setIsCreatingColumn(false);
                          setNewColumnName('');
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 text-[11px] px-2.5 bg-primary hover:bg-primary/90 text-primary-foreground"
                        onClick={handleCreateColumn}
                      >
                        Add
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        className="size-9 border border-dashed border-primary/25 hover:border-primary/55 flex items-center justify-center text-muted-foreground hover:text-foreground bg-background/30 hover:bg-background/50 active:scale-95 transition-colors shadow-sm cursor-pointer"
                        onClick={() => setIsCreatingColumn(true)}
                        aria-label="Add Column"
                      >
                        <Plus size={16} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      <p className="text-xs">Add Column</p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          <DragOverlay>
            {activeTicket ? (
              <div className="kanban-drag-overlay shadow-2xl">
                <KanbanTicketCard ticket={activeTicket} isOverlay />
              </div>
            ) : activeColumn ? (
              <div className="kanban-drag-overlay opacity-85 border-2 border-primary/50 rounded-xl">
                <div className="w-75 bg-muted/90 backdrop-blur-md p-3.5 rounded-xl border border-border flex items-center gap-2">
                  <GripVertical className="size-3.5 text-muted-foreground/30" />
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {activeColumn.name}
                  </span>
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <TicketDialog
        open={dialogState.open}
        ticketId={dialogState.ticketId}
        projectId={projectId}
        defaultStatus={dialogState.defaultStatus}
        columns={columns}
        onClose={closeDialog}
        onSaved={() => {}}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />

      <AlertDialog
        open={isClearConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !isClearingCompleted) setIsClearConfirmOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will permanently delete all tickets in this Completed
              column. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearingCompleted}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmClearCompleted();
              }}
              disabled={isClearingCompleted}
              variant="destructive"
            >
              {isClearingCompleted ? 'Clearing...' : 'Clear All'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!columnToDelete}
        onOpenChange={(open) => {
          if (!open && !isDeletingColumn) setColumnToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              {columnToDelete && columnToDelete.ticketCount > 0
                ? `The column "${columnToDelete.name}" contains ${columnToDelete.ticketCount} ${columnToDelete.ticketCount === 1 ? 'ticket' : 'tickets'}. Deleting it will permanently delete all tickets inside. This cannot be undone.`
                : `Are you sure you want to delete the column "${columnToDelete?.name}"? This action cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingColumn}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteColumn();
              }}
              disabled={isDeletingColumn}
              variant="destructive"
            >
              {isDeletingColumn ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!ticketToDelete}
        onOpenChange={(open) => {
          if (!open && !isDeletingTicket) setTicketToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete ticket?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete &ldquo;
              {ticketToDelete?.title}&rdquo;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingTicket}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteTicket();
              }}
              disabled={isDeletingTicket}
              variant="destructive"
            >
              {isDeletingTicket ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
