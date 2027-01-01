'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DndContext } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  CalendarClock,
  CalendarDays,
  ChevronDown,
  Eye,
  FileImage,
  FileText,
  GitBranch,
  Maximize2,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KanbanColumn } from '@/components/KanbanBoard/KanbanColumn';
import { KanbanTicketCard } from '@/components/KanbanBoard/KanbanTicketCard';
import { TicketConnectedKnowledge } from '@/components/KanbanBoard/TicketDialog/TicketConnectedKnowledge';
import { TicketHeaderBar } from '@/components/KanbanBoard/TicketDialog/TicketHeaderBar';
import { getPriorityMeta } from '@/components/KanbanBoard/TicketDialog/ticket-dialog.types';
import '@/components/KanbanBoard/KanbanBoard.css';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { TicketPriority, type GetKanbanTicketsQuery } from '@/src/gql/graphql';
import {
  B,
  clamp,
  ease,
  easeInOutQuart,
  easeOutExpo,
  kf,
  lerp,
  seg,
  spring,
} from './timeline';

type Ticket = GetKanbanTicketsQuery['kanbanTickets'][number];

export interface RealKanbanSceneProps {
  readonly t: number;
  readonly opacity: number;
}

const OMAR_USER = {
  __typename: 'User' as const,
  id: 'user-omar',
  name: 'Omar Temsah',
  email: 'omar@logyxcode.dev',
  image: null,
};

const MAYA_USER = {
  __typename: 'User' as const,
  id: 'user-maya',
  name: 'Maya Lin',
  email: 'maya@logyxcode.dev',
  image: null,
};

const noop = (): void => undefined;

interface SlotGeometry {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  width: number;
}

function measureOffset(el: HTMLElement, root: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    x += cur.offsetLeft;
    y += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

export function RealKanbanScene({
  t,
  opacity,
}: RealKanbanSceneProps): React.ReactElement {
  const boardLayerRef = useRef<HTMLDivElement>(null);
  const inProgressAnchorRef = useRef<HTMLDivElement>(null);
  const inReviewAnchorRef = useRef<HTMLDivElement>(null);

  const [slotGeom, setSlotGeom] = useState<SlotGeometry>({
    fromX: 489,
    fromY: 132,
    toX: 948,
    toY: 132,
    width: 423,
  });

  const { todoTickets, heroTicket, progSecondary, revSecondary } = useMemo(() => {
    const todayBase = new Date();
    todayBase.setHours(0, 0, 0, 0);
    const addDays = (days: number): Date =>
      new Date(todayBase.getTime() + days * 86_400_000);
    const created = addDays(-7);

    const makeTicket = (
      overrides: Partial<Ticket> & Pick<Ticket, 'id' | 'title' | 'status' | 'priority'>,
    ): Ticket => ({
      __typename: 'KanbanTicket',
      position: 0,
      projectId: 'proj-platform-v3',
      authorId: OMAR_USER.id,
      assigneeIds: [],
      dueDate: null,
      createdAt: created,
      updatedAt: todayBase,
      commentCount: 0,
      attachmentCount: 0,
      author: OMAR_USER,
      assignees: [],
      ...overrides,
    });

    const todo: Ticket[] = [
      makeTicket({
        id: 'todo-1',
        title: '[Wave 4E] Native macOS (.dmg) & Windows (.msi) Tauri Packaging',
        status: 'TODO',
        priority: TicketPriority.High,
        position: 0,
        dueDate: addDays(11),
      }),
      makeTicket({
        id: 'todo-2',
        title: '[Wave 4E] Hardening: PlanTier, Blob Path Guard & Vite Chunking',
        status: 'TODO',
        priority: TicketPriority.Medium,
        position: 1,
        dueDate: addDays(15),
      }),
      makeTicket({
        id: 'todo-3',
        title: '[Wave 4E] Optional Web OPFS Local SQLite Persistence',
        status: 'TODO',
        priority: TicketPriority.Low,
        position: 2,
        dueDate: addDays(21),
      }),
    ];

    const hero = makeTicket({
      id: 'eng-142',
      title: 'Redis sliding-window rate limiter',
      status: 'IN_PROGRESS',
      priority: TicketPriority.High,
      position: 0,
      dueDate: addDays(6),
      commentCount: 3,
      attachmentCount: 1,
      assigneeIds: [OMAR_USER.id, MAYA_USER.id],
      assignees: [OMAR_USER, MAYA_USER],
    });

    const prog2 = makeTicket({
      id: 'eng-139',
      title: 'OpenTelemetry resolver trace spans',
      status: 'IN_PROGRESS',
      priority: TicketPriority.Medium,
      position: 1,
      commentCount: 1,
      assigneeIds: [OMAR_USER.id],
      assignees: [OMAR_USER],
    });

    const rev2 = makeTicket({
      id: 'eng-134',
      title: 'Verify Pre-Deploy & Prisma 8 Migration Flow',
      status: 'IN_REVIEW',
      priority: TicketPriority.Medium,
      position: 1,
      dueDate: addDays(-4),
      commentCount: 2,
      attachmentCount: 1,
    });

    return {
      todoTickets: todo,
      heroTicket: hero,
      progSecondary: prog2,
      revSecondary: rev2,
    };
  }, []);

  const dragStart = B(58.2);
  const dragEnd = B(59.85);
  const isDragging = t >= dragStart && t < dragEnd;
  const inReview = t >= dragEnd;

  const dragP = spring(t - dragStart, 14, 0.8);
  const dragU = clamp(seg(t, dragStart, dragEnd), 0, 1);
  const liftArc = Math.sin(dragU * Math.PI);

  const reviewGapP = easeOutExpo(seg(t, B(58.85), B(59.65)));
  const panelP = easeOutExpo(seg(t, B(60.45), B(61.65)));

  // Measure unscaled slot coordinates so drag pickup & drop match the real columns pixel-for-pixel
  useLayoutEffect(() => {
    const root = boardLayerRef.current;
    const fromEl = inProgressAnchorRef.current;
    const toEl = inReviewAnchorRef.current;
    if (!root || !fromEl || !toEl) return;

    const fromOff = measureOffset(fromEl, root);
    const toOff = measureOffset(toEl, root);
    const width = fromEl.offsetWidth || toEl.offsetWidth || 423;
    if (width > 100 && Math.abs(toOff.x - fromOff.x) > 100) {
      setSlotGeom({
        fromX: fromOff.x,
        fromY: fromOff.y,
        toX: toOff.x,
        toY: toOff.y,
        width,
      });
    }
  }, [opacity]);

  const cardX = lerp(slotGeom.fromX, slotGeom.toX, clamp(dragP, 0, 1.01));
  const cardY = lerp(slotGeom.fromY, slotGeom.toY, clamp(dragP, 0, 1.01)) - liftArc * 32;
  const cardRot = -1.5 * liftArc;
  const cardScale = 1 + 0.03 * liftArc;

  // Board shifts gently left while keeping the full top toolbar crisp alongside the 1:1 Side-Peek Sheet
  const camScale = kf([
    [B(57.0), 1.0],
    [B(60.35), 1.0, ease],
    [B(61.7), 1.0, easeInOutQuart],
    [B(65.8), 1.0, ease],
  ])(t);
  const camX = kf([
    [B(57.0), 0],
    [B(60.35), 0, ease],
    [B(61.7), -125, easeInOutQuart],
    [B(65.8), -125, ease],
  ])(t);
  const camY = kf([
    [B(57.0), 0],
    [B(60.35), 0, ease],
    [B(61.7), 0, easeInOutQuart],
    [B(65.8), 0, ease],
  ])(t);

  const heroInReview = useMemo(
    () => ({
      ...heroTicket,
      status: 'IN_REVIEW',
    }),
    [heroTicket],
  );

  const highMeta = getPriorityMeta(TicketPriority.High);

  return (
    <section
      className="dark absolute inset-0 overflow-hidden bg-background text-foreground"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 28,
      }}
    >
      {/* Full-bleed Authentic Kanban Board Layer */}
      <div
        ref={boardLayerRef}
        className="relative flex h-full w-full flex-col overflow-hidden bg-background"
        style={{
          transform: `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) scale(${camScale.toFixed(4)})`,
          transformOrigin: 'center center',
        }}
      >
        <div className="kanban-dots-bg" />

        {/* Authentic Compact Top Board Toolbar (matches KanbanBoard.tsx) */}
        <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border/40 bg-background/75 px-5 py-2.5 backdrop-blur-md">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="relative w-52 shrink-0">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="text"
                readOnly
                value=""
                placeholder="Search tickets..."
                aria-label="Search tickets"
                className="h-8 pl-8 pr-8 text-xs shadow-xs"
              />
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground"
              >
                /
              </kbd>
            </div>

            <div className="flex h-8 w-[124px] items-center justify-between rounded-md border border-input bg-input-bg/40 px-3 text-xs text-foreground shadow-xs">
              <span>All</span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-md text-xs shadow-xs"
            >
              <CalendarClock className="size-3.5" aria-hidden="true" />
              Overdue / Today
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-2 rounded-md border border-border bg-background/80 text-xs shadow-xs backdrop-blur-md"
            >
              <Users className="size-3.5" aria-hidden="true" />
              Assigned members
            </Button>

            <Badge
              variant="outline"
              className="h-7 rounded-md border border-border bg-muted px-2.5 font-mono text-[11px] tabular-nums text-foreground"
            >
              6 tickets
            </Badge>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <span className="text-[11px] text-muted-foreground">
              Drag tickets to reorder • Double-click column header to rename
            </span>
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <FileText className="size-3.5" aria-hidden="true" />
              Daily Standup
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <GitBranch className="size-3.5" aria-hidden="true" />
              Release Notes
            </Button>
            <Button type="button" size="sm" className="h-8 gap-1.5 text-xs">
              <Plus className="size-3.5" aria-hidden="true" />
              New Ticket
            </Button>
          </div>
        </div>

        {/* Real 4-Column Kanban Board directly on dot-grid */}
        <div className="kanban-container relative min-h-0 flex-1">
          <DndContext>
            <div className="kanban-board h-full" data-column-count={4}>
              {/* 1. TODO */}
              <KanbanColumn
                status="TODO"
                label="Todo"
                statusClass="status-todo"
                color="#94a3b8"
                count={todoTickets.length}
                ticketIds={todoTickets.map((item) => item.id)}
                readOnly={false}
                onAddTicket={noop}
              >
                <SortableContext
                  items={todoTickets.map((item) => item.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {todoTickets.map((item) => (
                    <KanbanTicketCard key={item.id} ticket={item} dragDisabled />
                  ))}
                </SortableContext>
              </KanbanColumn>

              {/* 2. IN PROGRESS */}
              <KanbanColumn
                status="IN_PROGRESS"
                label="In Progress"
                statusClass="status-in-progress"
                color="#3b82f6"
                count={inReview ? 1 : 2}
                ticketIds={
                  inReview
                    ? [progSecondary.id]
                    : [heroTicket.id, progSecondary.id]
                }
                readOnly={false}
                onAddTicket={noop}
              >
                <SortableContext
                  items={
                    inReview
                      ? [progSecondary.id]
                      : [heroTicket.id, progSecondary.id]
                  }
                  strategy={verticalListSortingStrategy}
                >
                  <div ref={inProgressAnchorRef} className="w-full">
                    {!isDragging && !inReview ? (
                      <KanbanTicketCard ticket={heroTicket} dragDisabled />
                    ) : isDragging ? (
                      <div
                        className="opacity-25 transition-none"
                        style={{
                          maxHeight: `${lerp(140, 0, clamp(seg(t, dragStart + 0.1, dragEnd - 0.1), 0, 1)).toFixed(1)}px`,
                          overflow: 'hidden',
                        }}
                      >
                        <KanbanTicketCard ticket={heroTicket} dragDisabled />
                      </div>
                    ) : null}
                  </div>
                  <KanbanTicketCard ticket={progSecondary} dragDisabled />
                </SortableContext>
              </KanbanColumn>

              {/* 3. IN REVIEW */}
              <KanbanColumn
                status="IN_REVIEW"
                label="In Review"
                statusClass="status-in-review"
                color="#a855f7"
                count={inReview ? 2 : 1}
                ticketIds={
                  inReview
                    ? [heroInReview.id, revSecondary.id]
                    : [revSecondary.id]
                }
                readOnly={false}
                onAddTicket={noop}
              >
                <SortableContext
                  items={
                    inReview
                      ? [heroInReview.id, revSecondary.id]
                      : [revSecondary.id]
                  }
                  strategy={verticalListSortingStrategy}
                >
                  <div ref={inReviewAnchorRef} className="w-full">
                    {inReview ? (
                      <KanbanTicketCard
                        ticket={heroInReview}
                        isFocused={panelP > 0.05}
                        dragDisabled
                      />
                    ) : isDragging && reviewGapP > 0.01 ? (
                      <div
                        className="kanban-ticket-drop-indicator"
                        style={{ height: `${Math.round(reviewGapP * 126)}px` }}
                      />
                    ) : null}
                  </div>
                  <KanbanTicketCard ticket={revSecondary} dragDisabled />
                </SortableContext>
              </KanbanColumn>

              {/* 4. COMPLETED */}
              <KanbanColumn
                status="COMPLETED"
                label="Completed"
                statusClass="status-completed"
                color="#10b981"
                count={0}
                ticketIds={[]}
                readOnly={false}
                onAddTicket={noop}
              >
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-muted-foreground">
                  <p className="text-xs font-medium">No tickets yet</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <Plus className="size-3" aria-hidden="true" />
                    Add ticket
                  </Button>
                </div>
              </KanbanColumn>

              {/* Add Column Sleek Button */}
              <div className="relative z-10 flex shrink-0 items-start pl-1 pr-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  className="flex size-9 items-center justify-center border border-dashed border-primary/25 bg-background/30 text-muted-foreground shadow-sm"
                  aria-label="Add Column"
                >
                  <Plus size={16} aria-hidden="true" />
                </Button>
              </div>
            </div>
          </DndContext>
        </div>

        {/* Floating Real <KanbanTicketCard> Mid-Drag (matches exact column card width) */}
        {isDragging && (
          <div
            className="pointer-events-none absolute z-30 rounded-xl shadow-2xl ring-1 ring-primary/45"
            style={{
              left: `${cardX.toFixed(1)}px`,
              top: `${cardY.toFixed(1)}px`,
              width: `${slotGeom.width}px`,
              transform: `rotate(${cardRot.toFixed(2)}deg) scale(${cardScale.toFixed(4)})`,
              transformOrigin: 'center center',
            }}
          >
            <KanbanTicketCard ticket={heroTicket} dragDisabled />
          </div>
        )}
      </div>

      {/* Authentic Side-Peek Ticket Detail Sheet (matches TicketDialog.tsx) */}
      <aside
        aria-label="Ticket detail side peek"
        className="absolute bottom-0 right-0 top-0 z-30 flex w-[600px] flex-col overflow-hidden border-l border-border bg-background shadow-2xl"
        style={{
          visibility: panelP > 0.002 ? 'visible' : 'hidden',
          transform: `translateX(${((1 - panelP) * 620).toFixed(1)}px)`,
        }}
      >
        {/* Top Priority Accent Bar */}
        <div
          className="h-0.75 w-full shrink-0"
          style={{ backgroundColor: highMeta.hex }}
        />

        {/* Real <TicketHeaderBar> */}
        <TicketHeaderBar
          projectName="Platform v3 Launch"
          statusLabel="In Review"
          statusColor="#a855f7"
          isCreateMode={false}
          readOnly
          watcherCount={2}
          isWatching
          saveIndicator="saved"
          leadingAction={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Expand to center modal"
              className="mr-0.5 size-7 shrink-0 text-muted-foreground"
            >
              <Maximize2 className="size-3.5" aria-hidden="true" />
            </Button>
          }
          onClose={noop}
        />

        <div className="flex-1 space-y-5 overflow-hidden px-7 py-5">
          {/* Title */}
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {heroTicket.title}
          </h2>

          {/* Compact Read-Only Properties Row (matches TicketPropertiesPanel layout="compact") */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-xs font-medium"
              style={{
                backgroundColor: 'color-mix(in srgb, #a855f7 14%, transparent)',
                borderColor: 'color-mix(in srgb, #a855f7 38%, transparent)',
                color: 'color-mix(in srgb, #a855f7 68%, var(--foreground))',
              }}
            >
              <span className="size-2 shrink-0 rounded-full bg-[#a855f7]" aria-hidden="true" />
              In Review
            </Badge>

            <Badge
              variant="outline"
              className={`h-7 gap-1.5 px-2.5 text-xs font-medium ${highMeta.badgeClass}`}
            >
              <span
                className={`size-2 shrink-0 rounded-full ${highMeta.dotClass.replace('animate-pulse', '')}`}
                aria-hidden="true"
              />
              {highMeta.label}
            </Badge>

            <div className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs text-foreground">
              <div className="flex -space-x-1.5">
                {[OMAR_USER, MAYA_USER].map((member) => (
                  <Avatar key={member.id} className="size-4.5 ring-2 ring-card">
                    <AvatarImage src={resolveUserAvatar(null, member.id)} alt={member.name} />
                    <AvatarFallback className="text-[8px]">
                      {member.name
                        .split(' ')
                        .map((part) => part[0])
                        .join('')}
                    </AvatarFallback>
                  </Avatar>
                ))}
              </div>
              <span className="font-medium">2 assignees</span>
            </div>

            <Badge
              variant="outline"
              className="h-7 gap-1.5 border-border bg-muted px-2.5 text-xs font-medium text-foreground"
            >
              <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
              6d
            </Badge>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Description
            </h4>
            <div className="rounded-lg border border-border/60 bg-card/50 px-3.5 py-3 text-sm leading-relaxed text-foreground/90">
              Enforce 1,200 req/min sliding-window rate limit across edge GraphQL
              routers with sub-15ms p99 latency.
            </div>
          </div>

          {/* Real <TicketConnectedKnowledge> */}
          <TicketConnectedKnowledge
            readOnly
            canRemoveItems={false}
            isLinkingOpen={false}
            setIsLinkingOpen={noop}
            activeTab="docs"
            setActiveTab={noop}
            docsLoading={false}
            fokerasLoading={false}
            onLinkDoc={noop}
            onUnlinkDoc={noop}
            onLinkFokera={noop}
            onUnlinkFokera={noop}
            onNavigateToDoc={noop}
            onNavigateToFokera={noop}
            documentLinks={[
              {
                id: 'dl-1',
                document: { id: 'doc-rfc', name: 'System Architecture RFC' },
              },
            ]}
            fokeraLinks={[
              {
                id: 'fl-1',
                fokera: { id: 'fok-edge', name: 'Edge Gateway' },
              },
            ]}
          />

          {/* Authentic Attachments Section (matches TicketPropertiesPanel.tsx) */}
          <section aria-label="Attachments" className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Attachments</span>
              <Badge
                variant="secondary"
                className="h-4 min-w-4 px-1.5 text-[10px] font-semibold tabular-nums"
              >
                1
              </Badge>
            </h4>
            <div className="flex items-center gap-3 rounded-md border border-border bg-card/60 p-2.5 text-xs">
              <div className="flex h-11 w-16 shrink-0 items-end justify-center gap-1 rounded border border-border/60 bg-[#121217] px-2 pb-1.5 pt-2">
                {[12, 22, 16, 10, 14, 9].map((h, i) => (
                  <span
                    key={i}
                    className="block w-1.5 rounded-[1px]"
                    style={{
                      height: h,
                      backgroundColor: i === 3 ? '#8B85F9' : '#10B981',
                    }}
                  />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <FileImage className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">p99-trace.png</span>
                </div>
                <div className="mt-0.5 text-[10px] tabular-nums text-muted-foreground">
                  248 KB · PNG image
                </div>
              </div>
              <Eye className="mr-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>
          </section>

          {/* Compact Comment */}
          <div className="space-y-2 border-t border-border/50 pt-4">
            <h4 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Comments</span>
              <Badge
                variant="secondary"
                className="h-4 min-w-4 px-1.5 text-[10px] font-semibold tabular-nums"
              >
                1
              </Badge>
            </h4>
            <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-card/50 p-3">
              <Avatar className="size-6 shrink-0">
                <AvatarImage src={resolveUserAvatar(null, MAYA_USER.id)} alt={MAYA_USER.name} />
                <AvatarFallback className="text-[9px]">ML</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{MAYA_USER.name}</span>
                  <span className="text-[10px] text-muted-foreground">just now</span>
                </div>
                <p className="mt-1 leading-relaxed text-foreground/85">
                  Verified p99 stays under 11ms — ready to ship.
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </section>
  );
}
