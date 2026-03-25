'use client';

import { TicketPriority, TicketStatus } from '@/src/gql/graphql';

// ── Constants ──────────────────────────────────────────────────────────────

export const PRIORITY_OPTIONS = [
  { value: TicketPriority.Low, label: 'Low', color: '#22c55e' },
  { value: TicketPriority.Medium, label: 'Medium', color: '#f59e0b' },
  { value: TicketPriority.High, label: 'High', color: '#ef4444' },
  { value: TicketPriority.Urgent, label: 'Urgent', color: '#b91c1c' },
];

export const STATUS_OPTIONS = [
  { value: TicketStatus.Todo, label: 'Todo', color: '#94a3b8' },
  { value: TicketStatus.InProgress, label: 'In Progress', color: '#3b82f6' },
  { value: TicketStatus.InReview, label: 'In Review', color: '#f59e0b' },
  { value: TicketStatus.Completed, label: 'Completed', color: '#22c55e' },
];

// ── Types ──────────────────────────────────────────────────────────────────

export interface TicketDialogProps {
  open: boolean;
  /** undefined → create mode */
  ticketId?: string;
  projectId: string;
  defaultStatus?: TicketStatus;
  onClose: () => void;
  onSaved?: () => void;
  onCreate: (data: {
    title: string;
    description?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: Date;
  }) => Promise<void>;
  onUpdate: (data: {
    id: string;
    title: string;
    description?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: Date;
    status?: TicketStatus;
  }) => Promise<void>;
}

// ── Helpers ────────────────────────────────────────────────────────────────

export function isImageMime(mime: string) {
  return mime?.startsWith('image/');
}

export function isVideoMime(mime: string) {
  return mime?.startsWith('video/');
}
