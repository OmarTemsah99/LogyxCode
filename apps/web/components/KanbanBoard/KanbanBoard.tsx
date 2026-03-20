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
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import './KanbanBoard.css';
import { KanbanColumn } from './KanbanColumn';
import { KanbanTicketCard } from './KanbanTicketCard';
import { TicketFormDialog } from './TicketFormDialog';
import { TicketDetailDialog } from './TicketDetailDialog';

// ── Types ─────────────────────────────────────────────────────────────────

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

interface FormState {
  open: boolean;
  mode: 'create' | 'edit';
  defaultStatus: TicketStatus;
  ticket?: Ticket;
}

// ── Component ─────────────────────────────────────────────────────────────

export const KanbanBoard = ({ projectId }: { projectId: string }) => {
  const { data, loading } = useQuery(GetKanbanTicketsDocument, {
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

  // ── State ─────────────────────────────────────────────────────────────

  const [activeId, setActiveId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>({
    open: false,
    mode: 'create',
    defaultStatus: TicketStatus.Todo,
  });
  const [detailTicketId, setDetailTicketId] = useState<string | null>(null);

  // ── Derived data ──────────────────────────────────────────────────────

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
      const status = ticket.status as TicketStatus;
      if (grouped[status]) {
        grouped[status].push(ticket);
      }
    }

    // Sort by position within each column
    for (const status of Object.keys(grouped) as TicketStatus[]) {
      grouped[status].sort((a: Ticket, b: Ticket) => a.position - b.position);
    }

    return grouped;
  }, [tickets]);

  const activeTicket = useMemo(
    () => tickets.find((t: Ticket) => t.id === activeId),
    [tickets, activeId],
  );

  // ── DnD Sensors ───────────────────────────────────────────────────────

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  );

  // ── DnD Handlers ──────────────────────────────────────────────────────

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  const handleDragOver = useCallback(() => {
    // Visual feedback is handled by CSS via is-over class on droppable
  }, []);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setActiveId(null);

      const { active, over } = event;
      if (!over) return;

      const ticketId = active.id as string;
      const overId = over.id as string;

      // Determine target column: overId is either a column status or a ticket id
      let targetStatus: TicketStatus;
      let targetPosition: number;

      if (Object.values(TicketStatus).includes(overId as TicketStatus)) {
        // Dropped on column directly => place at end
        targetStatus = overId as TicketStatus;
        targetPosition = ticketsByStatus[targetStatus].length;
      } else {
        // Dropped on another ticket => find its status and position
        const overTicket = tickets.find((t: Ticket) => t.id === overId);
        if (!overTicket) return;
        targetStatus = overTicket.status as TicketStatus;
        targetPosition = overTicket.position;
      }

      // Don't move if nothing changed
      const activeTicketData = tickets.find((t: Ticket) => t.id === ticketId);
      if (
        activeTicketData?.status === targetStatus &&
        activeTicketData?.position === targetPosition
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
      }
    },
    [tickets, ticketsByStatus, moveTicket],
  );

  // ── Form handlers ────────────────────────────────────────────────────

  const openCreateForm = useCallback((status: TicketStatus) => {
    setFormState({
      open: true,
      mode: 'create',
      defaultStatus: status,
    });
  }, []);

  const openEditForm = useCallback((ticket: Ticket) => {
    setFormState({
      open: true,
      mode: 'edit',
      defaultStatus: ticket.status,
      ticket,
    });
  }, []);

  const handleFormSubmit = useCallback(
    async (formData: {
      title: string;
      description?: string;
      priority?: TicketPriority;
      assigneeId?: string;
      dueDate?: Date;
      status?: TicketStatus;
    }) => {
      try {
        if (formState.mode === 'create') {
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
        } else if (formState.ticket) {
          await updateTicket({
            variables: {
              input: {
                id: formState.ticket.id,
                title: formData.title,
                description: formData.description,
                priority: formData.priority,
                assigneeId: formData.assigneeId,
                dueDate: formData.dueDate,
                status: formData.status,
              },
            },
          });
        }
        setFormState((prev) => ({ ...prev, open: false }));
      } catch (err) {
        console.error('Failed to save ticket:', err);
        toast.error('Failed to save ticket');
      }
    },
    [formState, createTicket, updateTicket, projectId],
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

  // ── Loading state ─────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="kanban-board">
        <div className="kanban-dots-bg" />
        {COLUMNS.map((col) => (
          <div key={col.id} className="kanban-column">
            <div className="kanban-column-header">
              <h3>
                <span className={`kanban-status-dot ${col.statusClass}`} />
                {col.label}
              </h3>
            </div>
            <div className="kanban-column-body">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="py-3 px-3.5 gap-2 border-border/30">
                  <Skeleton className="h-4 w-3/4" />
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1.5">
                      <Skeleton className="h-4 w-10 rounded-full" />
                      <Skeleton className="h-4 w-14 rounded-full" />
                    </div>
                    <Skeleton className="size-6 rounded-full" />
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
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
                onAddTicket={() => openCreateForm(col.id)}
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
                      onClick={() => setDetailTicketId(ticket.id)}
                      onEdit={() => openEditForm(ticket)}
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

      <TicketFormDialog
        open={formState.open}
        mode={formState.mode}
        defaultStatus={formState.defaultStatus}
        ticket={formState.ticket}
        projectId={projectId}
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
        onSubmit={handleFormSubmit}
      />

      <TicketDetailDialog
        open={!!detailTicketId}
        ticketId={detailTicketId ?? undefined}
        onClose={() => setDetailTicketId(null)}
      />
    </>
  );
};
