import { TicketPriority, TicketStatus } from '@/src/gql/graphql';
import type { TicketDialogValues } from './ticket-dialog.schema';

// ── Constants ──────────────────────────────────────────────────────────────

export type OptionType = {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  color?: string;
};

/**
 * Standard priority options for tickets.
 */
export const PRIORITY_OPTIONS: OptionType[] = [
  {
    label: 'Low',
    value: TicketPriority.Low,
    color: getPriorityColor(TicketPriority.Low),
  },
  {
    label: 'Medium',
    value: TicketPriority.Medium,
    color: getPriorityColor(TicketPriority.Medium),
  },
  {
    label: 'High',
    value: TicketPriority.High,
    color: getPriorityColor(TicketPriority.High),
  },
  {
    label: 'Urgent',
    value: TicketPriority.Urgent,
    color: getPriorityColor(TicketPriority.Urgent),
  },
];

/**
 * Standard status options for tickets.
 */
export const STATUS_OPTIONS = [
  {
    label: 'Todo',
    value: TicketStatus.Todo,
    color: getStatusColor(TicketStatus.Todo),
  },
  {
    label: 'In Progress',
    value: TicketStatus.InProgress,
    color: getStatusColor(TicketStatus.InProgress),
  },
  {
    label: 'In Review',
    value: TicketStatus.InReview,
    color: getStatusColor(TicketStatus.InReview),
  },
  {
    label: 'Completed',
    value: TicketStatus.Completed,
    color: getStatusColor(TicketStatus.Completed),
  },
];

/**
 * Props for the TicketDialog component.
 * Form state is managed internally via react-hook-form using ticketDialogSchema.
 */
export interface TicketDialogProps {
  /** The ID of the ticket to edit, or undefined when creating a new ticket. */
  ticketId?: string;
  /** Whether the dialog is currently open. */
  open: boolean;
  /** Current project ID context. */
  projectId: string;
  /** Default status when creating a new ticket. */
  defaultStatus?: TicketStatus;
  /** Callback to close the dialog. */
  onClose: () => void;
  /** Callback fired after a successful save. */
  onSaved?: () => void;
  /** Mutation handler for creating a ticket. */
  onCreate: (
    data: Omit<TicketDialogValues, 'dueDate'> & { dueDate?: Date | null },
  ) => Promise<void>;
  /** Mutation handler for updating a ticket. */
  onUpdate: (
    data: Omit<TicketDialogValues, 'dueDate'> & {
      dueDate?: Date | null;
      id: string;
    },
  ) => Promise<void>;
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Returns the hex color for a given priority.
 */
export function getPriorityColor(priority: TicketPriority | string): string {
  const p = priority.toLowerCase();
  switch (p) {
    case 'low':
      return '#10b981';
    case 'medium':
      return '#f59e0b';
    case 'high':
      return '#f97316';
    case 'urgent':
      return '#ef4444';
    default:
      return '#94a3b8';
  }
}

/**
 * Returns the hex color for a given status.
 */
export function getStatusColor(status: TicketStatus | string): string {
  switch (status) {
    case TicketStatus.Todo:
      return '#94a3b8';
    case TicketStatus.InProgress:
      return '#3b82f6';
    case TicketStatus.InReview:
      return '#a855f7';
    case TicketStatus.Completed:
      return '#10b981';
    default:
      return '#94a3b8';
  }
}

export function isImageMime(mime: string) {
  return mime?.startsWith('image/');
}

export function isVideoMime(mime: string) {
  return mime?.startsWith('video/');
}
