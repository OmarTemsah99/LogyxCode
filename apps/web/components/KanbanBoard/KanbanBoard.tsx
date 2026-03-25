'use client';

import React, { useMemo, useState, useCallback } from 'react';
import {
  DndContext,
  DragEndEvent,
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
} from '@dnd-kit/sortable';
import { useQuery, useMutation } from '@apollo/client/react';
import { toast } from 'sonner';
import {
  GetKanbanTicketsDocument,
  CreateKanbanTicketDocument,
  MoveKanbanTicketDocument,
  DeleteKanbanTicketDocument,
  UpdateKanbanTicketDocument,
  TicketStatus,
  TicketPriority,
  GetKanbanTicketsQuery,
  MoveKanbanTicketMutation,
} from '@/src/gql/graphql';
import { Kanban, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import './KanbanBoard.css';
import { KanbanColumn } from './KanbanColumn';
import { KanbanTicketCard } from './KanbanTicketCard';
import { TicketDialog } from './TicketDialog';
import LogyxLoader from '@/components/Loaders/LogyxLoader';

// ── Types ──────────────────────────────────────────────────────────────────

interface ColumnConfig {
  id: TicketStatus;
  label: string;
  statusClass: string;
}

const COLUMNS: ColumnConfig[] = [
  { id: TicketStatus.Todo, label: 'Todo', statusClass: 'status-todo' },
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
  const { data, loading, refetch } = useQuery(GetKanbanTicketsDocument, {
    variables: { projectId },
    skip: !projectId,
  });

  const refetchQueries = [
    { query: GetKanbanTicketsDocument, variables: { projectId } },
  ];

  const [createTicket] = useMutation(CreateKanbanTicketDocument, {
    refetchQueries,
    onCompleted: () => toast.success('Ticket created'),
  });

  const [moveTicket] = useMutation(MoveKanbanTicketDocument, {
    refetchQueries,
    onCompleted: () => toast.success('Ticket moved'),
    optimisticResponse: (vars) => {
      const ticket = tickets.find((t) => t.id === vars.input.id);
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
    refetchQueries,
    onCompleted: () => toast.success('Ticket updated'),
  });

  const [deleteTicket] = useMutation(DeleteKanbanTicketDocument, {
    refetchQueries,
    onCompleted: () => toast.success('Ticket deleted'),
  });

  // ── State ──────────────────────────────────────────────────────────────

  const [activeId, setActiveId] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<DialogState>({
    open: false,
    defaultStatus: TicketStatus.Todo,
  });

  // ── Derived data ────────────────────────────────────────────────────────

  const tickets: Ticket[] = useMemo(
    () => data?.kanbanTickets ?? [],
    [data?.kanbanTickets],
  );

  const ticketsByStatus = useMemo(() => {
    const grouped: Record<TicketStatus, Ticket[]> = {
      [TicketStatus.Todo]: [],
      [TicketStatus.InProgress]: [],
      [TicketStatus.InReview]: [],
      [TicketStatus.Completed]: [],
    };
    for (const ticket of tickets) {
      const s = ticket.status as TicketStatus;
      if (grouped[s]) grouped[s].push(ticket);
    }
    for (const s of Object.keys(grouped) as TicketStatus[]) {
      grouped[s].sort((a: Ticket, b: Ticket) => a.position - b.position);
    }
    return grouped;
  }, [tickets]);

  const activeTicket = useMemo(
    () => tickets.find((t: Ticket) => t.id === activeId),
    [tickets, activeId],
  );

  // ── DnD ─────────────────────────────────────────────────────────────────

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setActiveId(null);
      const { active, over } = event;
      if (!over) return;

      const ticketId = active.id as string;
      const overId = over.id as string;

      let targetStatus: TicketStatus;
      let targetPosition: number;

      if (Object.values(TicketStatus).includes(overId as TicketStatus)) {
        targetStatus = overId as TicketStatus;
        targetPosition = ticketsByStatus[targetStatus].length;
      } else {
        const overTicket = tickets.find((t: Ticket) => t.id === overId);
        if (!overTicket) return;
        targetStatus = overTicket.status as TicketStatus;
        targetPosition = overTicket.position;
      }

      const activeTicketData = tickets.find((t: Ticket) => t.id === ticketId);
      if (
        activeTicketData?.status === targetStatus &&
        activeTicketData?.position === targetPosition
      )
        return;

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
      }
    },
    [tickets, ticketsByStatus, moveTicket],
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
      dueDate?: Date;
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
      dueDate?: Date;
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

  // ── Loading ──────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="w-full h-full relative flex flex-col bg-background overflow-hidden">
        <div className="kanban-dots-bg" />
        <div className="flex-1 min-h-0 relative flex items-center justify-center">
          <LogyxLoader isLoading={loading} fullScreen={false} />
        </div>
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="w-full h-full relative flex flex-col overflow-hidden">
      {/* Floating Controls */}
      <div className="absolute top-6 left-6 flex items-center gap-3 z-20">
        <div className="glass-card px-4 py-2 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl">
          <h2 className="text-sm font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Kanban size={16} className="text-primary" />
            Project Kanban Board
          </h2>
        </div>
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

      <div className="flex-1 min-h-0 relative pt-20 pb-16">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={() => {}}
          onDragEnd={handleDragEnd}
        >
          <div className="kanban-board h-full">
            <div className="kanban-dots-bg" />

            {COLUMNS.map((col) => {
              const columnTickets = ticketsByStatus[col.id] || [];
              return (
                <KanbanColumn
                  key={col.id}
                  status={col.id}
                  label={col.label}
                  statusClass={col.statusClass}
                  count={columnTickets.length}
                  ticketIds={columnTickets.map((t: Ticket) => t.id)}
                  onAddTicket={() => openCreate(col.id)}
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
                        onClick={() => openView(ticket.id)}
                        onEdit={() => openView(ticket.id)}
                        onDelete={() => handleDeleteTicket(ticket.id)}
                      />
                    ))}
                  </SortableContext>
                </KanbanColumn>
              );
            })}
          </div>

          <DragOverlay>
            {activeTicket ? (
              <div className="kanban-drag-overlay">
                <KanbanTicketCard ticket={activeTicket} isOverlay />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none z-20">
        <div className="glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl">
          Drag tickets to change status • Click + to add • Double click to edit
        </div>
      </div>

      <TicketDialog
        open={dialogState.open}
        ticketId={dialogState.ticketId}
        projectId={projectId}
        defaultStatus={dialogState.defaultStatus}
        onClose={closeDialog}
        onSaved={() => refetch()}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />
    </div>
  );
};
