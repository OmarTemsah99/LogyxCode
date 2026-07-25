import { TicketPriority } from '@/src/gql/graphql';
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
  defaultStatus?: string;
  /** Available project columns. */
  columns: Array<{ id: string; name: string }>;
  /** Callback to close the dialog. */
  onClose: () => void;
  /** Callback fired after a successful save. */
  onSaved?: () => void;
  /** Mutation handler for creating a ticket. */
  onCreate: (
    data: Omit<TicketDialogValues, 'dueDate'> & { dueDate?: Date | null },
  ) => Promise<unknown>;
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
export function getStatusColor(statusName: string): string {
  const name = statusName.toLowerCase();
  if (name.includes('todo') || name.includes('backlog')) return '#94a3b8';
  if (
    name.includes('progress') ||
    name.includes('active') ||
    name.includes('work')
  )
    return '#3b82f6';
  if (name.includes('review') || name.includes('qa') || name.includes('test'))
    return '#a855f7';
  if (
    name.includes('completed') ||
    name.includes('done') ||
    name.includes('finish')
  )
    return '#10b981';
  return '#6366f1';
}

export function isImageMime(mime: string) {
  return mime?.startsWith('image/');
}

export function isVideoMime(mime: string) {
  return mime?.startsWith('video/');
}
