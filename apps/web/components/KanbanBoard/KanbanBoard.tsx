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
} from '@/src/gql/graphql';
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ticket = any;

interface DialogState {
  open: boolean;
  /** undefined = create mode */
  ticketId?: string;
  defaultStatus: TicketStatus;
}

// ── Component ──────────────────────────────────────────────────────────────

export const KanbanBoard = ({ projectId }: { projectId: string }) => {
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
    optimisticResponse: (vars) => ({
      __typename: 'Mutation' as const,
      moveKanbanTicket: {
        __typename: 'KanbanTicket' as const,
        ...tickets.find((t: Ticket) => t.id === vars.input.id),
        status: vars.input.status as TicketStatus,
        position: vars.input.position,
      },
    }),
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
      assigneeId?: string;
      dueDate?: Date;
    }) => {
      await createTicket({
        variables: {
          input: {
            title: formData.title,
            projectId,
            description: formData.description,
            priority: formData.priority,
            assigneeId: formData.assigneeId,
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
      assigneeId?: string;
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
            assigneeId: formData.assigneeId,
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
      <div className="kanban-loading-wrapper">
        <LogyxLoader isLoading={loading} fullScreen={false} />
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={() => {}}
        onDragEnd={handleDragEnd}
      >
        <div className="kanban-board">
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
    </>
  );
};
