'use client';

import React, { useMemo, useState, useCallback, useEffect } from 'react';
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
} from '@/src/gql/graphql';
import {
  Kanban,
  Users,
  X,
  Check,
  FilterX,
  Plus,
  GripVertical,
} from 'lucide-react';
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
import { AccessDenied } from '@/components/errors/AccessDenied';
import { ErrorFallback } from '@/components/errors/ErrorFallback';
import { KanbanSkeleton } from './KanbanSkeleton';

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
  onClose,
}: {
  projectId: string;
  onClose?: () => void;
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
    optimisticResponse: (vars) => ({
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
    optimisticResponse: (vars) => {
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
    optimisticResponse: (vars) => {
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
  const [columnToDelete, setColumnToDelete] = useState<{
    id: string;
    name: string;
    ticketCount: number;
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

  const handleCreateColumn = async () => {
    const name = newColumnName.trim();
    if (!name) return;
    try {
      await createColumn({ variables: { name, projectId } });
      setNewColumnName('');
      setIsCreatingColumn(false);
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
    try {
      await deleteColumn({ variables: { id: columnToDelete.id } });
      setColumnToDelete(null);
    } catch {
      toast.error('Failed to delete column');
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

  const closeDialog = useCallback(() => {
    setDialogState((prev) => ({ ...prev, open: false }));
  }, []);

  const handleCreate = useCallback(
    async (formData: {
      title: string;
      description?: string;
      priority?: TicketPriority;
      assigneeIds?: string[];
      dueDate?: Date | null;
      status?: string;
    }) => {
      await createTicket({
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
    async (ticketId: string) => {
      try {
        await deleteTicket({ variables: { id: ticketId } });
      } catch (err) {
        console.error('Failed to delete ticket:', err);
        toast.error('Failed to delete ticket');
      }
    },
    [deleteTicket],
  );

  const handleClearCompleted = useCallback(() => {
    setIsClearConfirmOpen(true);
  }, []);

  const confirmClearCompleted = useCallback(async () => {
    try {
      await clearCompletedTickets({ variables: { projectId } });
    } catch (err) {
      console.error('Failed to clear tickets:', err);
      toast.error('Failed to clear tickets');
    } finally {
      setIsClearConfirmOpen(false);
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
  if (errorType) return <ErrorFallback section="Kanban" onRetry={refetch} />;

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="w-full h-full relative flex flex-col overflow-hidden">
      <div className="kanban-dots-bg" />

      {/* Floating Controls */}
      <div className="absolute top-6 left-6 flex items-center gap-3 z-20">
        <div className="glass-card px-4 py-2 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl">
          <h2 className="text-sm font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Kanban size={16} className="text-primary" />
            Project Kanban Board
          </h2>
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-10 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl gap-2"
            >
              <Users className="size-4" />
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
                    const isSelected = selectedAssigneesSet.has(member.userId);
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
                          <AvatarImage src={member.user?.image ?? undefined} />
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
                        <Badge variant="secondary" className="rounded-full">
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
      </div>

      {onClose && (
        <div className="absolute top-6 right-6 z-20">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 rounded-full border border-border bg-background/80 backdrop-blur-md hover:bg-accent text-muted-foreground hover:text-foreground shadow-xl transition-all"
            onClick={onClose}
          >
            <X size={18} />
          </Button>
        </div>
      )}

      <div className="flex-1 min-h-0 relative pt-20 pb-16 kanban-container">
        {isFilterActive && (
          <div className="px-6 pb-3 relative z-10 flex flex-wrap items-center gap-2">
            {selectedMembers.map((member) => {
              const label =
                member.user?.name?.trim() || member.email || 'Unknown';

              return (
                <Badge
                  key={member.id}
                  variant="secondary"
                  className="rounded-full px-3 py-1 gap-2 bg-background/80 backdrop-blur-md border border-border"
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
              className="h-8 rounded-full px-3 text-xs bg-background/70 backdrop-blur-md"
              onClick={clearAssigneeFilters}
            >
              <FilterX className="size-3.5" />
              Clear filters
            </Button>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="kanban-board h-full">
            <SortableContext
              items={columns.map((col) => col.id)}
              strategy={horizontalListSortingStrategy}
            >
              {columns.map((col) => {
                const columnTickets = ticketsByStatus[col.id] || [];
                const statusClass = `status-${col.name.toLowerCase().replace(/\s+/g, '-')}`;

                return (
                  <KanbanColumn
                    key={col.id}
                    status={col.id}
                    label={col.name}
                    statusClass={statusClass}
                    color={col.color || getStatusColor(col.name)}
                    count={columnTickets.length}
                    ticketIds={columnTickets.map((t: Ticket) => t.id)}
                    onAddTicket={openCreate}
                    onClearAll={handleClearCompleted}
                    onRenameColumn={handleRenameColumn}
                    onDeleteColumn={handleDeleteColumn}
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
                          dragDisabled={isFilterActive}
                          onClick={openView}
                          onEdit={openView}
                          onDelete={handleDeleteTicket}
                        />
                      ))}
                    </SortableContext>
                  </KanbanColumn>
                );
              })}
            </SortableContext>

            {/* Add Column Sleek Button */}
            <div className="shrink-0 flex items-start pt-3 pl-1 relative z-10">
              {isCreatingColumn ? (
                <div className="flex flex-col p-3 w-[200px] bg-background/60 backdrop-blur-md border border-dashed border-primary/20 rounded-lg shadow-xl">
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
                      className="h-7 text-[11px] px-2.5 bg-[#6155f5] hover:bg-[#5048d9] text-white"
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
                      className="size-9 border border-dashed border-primary/20 hover:border-primary/50 flex items-center justify-center text-muted-foreground hover:text-foreground bg-background/20 hover:bg-background/40 hover:scale-105 transition-all shadow-md cursor-pointer"
                      onClick={() => setIsCreatingColumn(true)}
                      aria-label="Add Column"
                    >
                      <Plus size={16} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    <p className="text-xs">Add Column</p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>

          <DragOverlay>
            {activeTicket ? (
              <div className="kanban-drag-overlay shadow-2xl">
                <KanbanTicketCard ticket={activeTicket} isOverlay />
              </div>
            ) : activeColumn ? (
              <div className="kanban-drag-overlay opacity-80 border-2 border-primary/50 rounded-lg">
                <div className="w-[280px] bg-muted/80 backdrop-blur-md p-4 rounded-lg border border-border flex items-center gap-2">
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

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none z-20">
        <div className="glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl">
          {isFilterActive
            ? 'Member filter active • Open cards to edit • Clear filters to drag tickets'
            : 'Drag tickets to change status • Click + to add • Double click to edit'}
        </div>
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
        onOpenChange={setIsClearConfirmOpen}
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
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmClearCompleted}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!columnToDelete}
        onOpenChange={(open) => {
          if (!open) setColumnToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              {columnToDelete && columnToDelete.ticketCount > 0
                ? `The column "${columnToDelete.name}" contains ${columnToDelete.ticketCount} ticket(s). Deleting it will permanently delete all tickets inside. This cannot be undone.`
                : `Are you sure you want to delete the column "${columnToDelete?.name}"? This action cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteColumn}
              className="bg-destructive! text-destructive-foreground! hover:bg-destructive/90!"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
