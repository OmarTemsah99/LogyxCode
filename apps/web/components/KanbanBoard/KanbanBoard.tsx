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
  TicketStatus,
  TicketPriority,
  GetKanbanTicketsQuery,
  MoveKanbanTicketMutation,
} from '@/src/gql/graphql';
import { Kanban, Users, X, Check, FilterX } from 'lucide-react';
import { Button } from '@/components/ui/button';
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

interface ColumnConfig {
  id: TicketStatus;
  label: string;
  statusClass: string;
}

const COLUMNS: ColumnConfig[] = [
  {
    id: TicketStatus.Todo,
    label: 'Todo',
    statusClass: 'status-todo',
  },
  {
    id: TicketStatus.InProgress,
    label: 'In Progress',
    statusClass: 'status-in-progress',
  },
  {
    id: TicketStatus.InReview,
    label: 'In Review',
    statusClass: 'status-in-review',
  },
  {
    id: TicketStatus.Completed,
    label: 'Completed',
    statusClass: 'status-completed',
  },
];

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

interface DialogState {
  open: boolean;
  /** undefined = create mode */
  ticketId?: string;
  defaultStatus: TicketStatus;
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

  const errorType = useQueryErrorType(error);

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

  const [createTicket] = useMutation(CreateKanbanTicketDocument, {
    // refetchQueries,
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
        status: TicketStatus.Todo,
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
          status: vars.input.status as TicketStatus,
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
          status: (vars.input.status as TicketStatus) ?? ticket.status,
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
              (t) => t.status !== TicketStatus.Completed,
            ),
          },
        });
      }
    },
    onCompleted: () => toast.success('Cleared all completed tickets'),
  });

  // ── State ──────────────────────────────────────────────────────────────

  const [activeId, setActiveId] = useState<string | null>(null);
  const [localTickets, setLocalTickets] = useState<Ticket[]>([]);
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
  const [dialogState, setDialogState] = useState<DialogState>({
    open: false,
    defaultStatus: TicketStatus.Todo,
  });
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  // ── Sync local state ───────────────────────────────────────────────────

  useEffect(() => {
    if (data?.kanbanTickets) {
      // Sort initially by position
      const sorted = [...data.kanbanTickets].sort(
        (a, b) => a.position - b.position,
      );
      setLocalTickets(sorted);
    }
  }, [data?.kanbanTickets]);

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

  const selectedMembers = useMemo(
    () => {
      const selectedSet = new Set(selectedAssigneeIds);
      return filterableMembers.filter((member) =>
        selectedSet.has(member.userId),
      );
    },
    [filterableMembers, selectedAssigneeIds],
  );

  const visibleTickets = useMemo(() => {
    if (selectedAssigneeIds.length === 0) return localTickets;

    const selectedSet = new Set(selectedAssigneeIds);
    return localTickets.filter((ticket) =>
      ticket.assigneeIds?.some((assigneeId) => selectedSet.has(assigneeId)),
    );
  }, [localTickets, selectedAssigneeIds]);

  const ticketsByStatus = useMemo(() => {
    const grouped: Record<TicketStatus, Ticket[]> = {
      [TicketStatus.Todo]: [],
      [TicketStatus.InProgress]: [],
      [TicketStatus.InReview]: [],
      [TicketStatus.Completed]: [],
    };

    for (const ticket of visibleTickets) {
      const s = ticket.status as TicketStatus;
      if (grouped[s]) grouped[s].push(ticket);
    }

    return grouped;
  }, [visibleTickets]);

  const isFilterActive = selectedAssigneeIds.length > 0;

  // PERF: Replaced O(N) array includes with O(1) Set has for faster filtering
  const selectedAssigneesSet = useMemo(
    () => new Set(selectedAssigneeIds),
    [selectedAssigneeIds]
  );

  const activeTicket = useMemo(
    () => localTickets.find((t: Ticket) => t.id === activeId),
    [localTickets, activeId],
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

      const activeTicket = localTickets.find((t) => t.id === activeId);
      const overTicket = localTickets.find((t) => t.id === overId);

      if (!activeTicket) return;

      const isOverAStatus = Object.values(TicketStatus).includes(
        overId as TicketStatus,
      );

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
          const overStatus = overId as TicketStatus;
          if (activeTicket.status !== overStatus) {
            const newTickets = [...prev];
            newTickets[activeIndex] = { ...activeTicket, status: overStatus };
            // When moving to an empty column, it just stays at the end of the list
            // but changing status is enough for ticketsByStatus to catch it.
            return newTickets;
          }
        }

        return prev;
      });
    },
    [isFilterActive, localTickets],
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

      const ticketId = active.id as string;

      const finalTicket = localTickets.find((t) => t.id === ticketId);
      if (!finalTicket) return;

      const targetStatus = finalTicket.status as TicketStatus;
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
    [isFilterActive, localTickets, data?.kanbanTickets, moveTicket],
  );

  // ── Dialog handlers ──────────────────────────────────────────────────────

  const openCreate = useCallback((status: TicketStatus) => {
    setDialogState({ open: true, ticketId: undefined, defaultStatus: status });
  }, []);

  const openView = useCallback((ticketId: string) => {
    setDialogState({ open: true, ticketId, defaultStatus: TicketStatus.Todo });
  }, []);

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
          },
        },
      });
    },
    [createTicket, projectId],
  );

  const handleUpdate = useCallback(
    async (formData: {
      id: string;
      title: string;
      description?: string;
      priority?: TicketPriority;
      assigneeIds?: string[];
      dueDate?: Date | null;
      status?: TicketStatus;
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

  if (loading) return <KanbanSkeleton />;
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
            {COLUMNS.map((col) => {
              const columnTickets = ticketsByStatus[col.id] || [];
              return (
                <KanbanColumn
                  key={col.id}
                  status={col.id}
                  label={col.label}
                  statusClass={col.statusClass}
                  color={getStatusColor(col.id)}
                  count={columnTickets.length}
                  ticketIds={columnTickets.map((t: Ticket) => t.id)}
                  onAddTicket={openCreate}
                  onClearAll={
                    col.id === TicketStatus.Completed
                      ? handleClearCompleted
                      : undefined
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
          </div>

          <DragOverlay>
            {activeTicket ? (
              <div className="kanban-drag-overlay shadow-2xl">
                <KanbanTicketCard ticket={activeTicket} isOverlay />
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
              This action will permanently delete all tickets in the Completed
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
    </div>
  );
};
