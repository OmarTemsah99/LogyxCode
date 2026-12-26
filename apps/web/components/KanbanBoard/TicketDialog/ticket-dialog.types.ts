import { TicketPriority } from '@/src/gql/graphql';
import type { TicketDialogValues } from './ticket-dialog.schema';

// ── Constants ──────────────────────────────────────────────────────────────

export type OptionType = {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  color?: string;
};

export interface PriorityMeta {
  readonly label: string;
  readonly hex: string;
  readonly badgeClass: string;
  readonly dotClass: string;
}

export const PRIORITY_META: Record<string, PriorityMeta> = {
  low: {
    label: 'Low',
    hex: '#10b981',
    badgeClass:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    dotClass: 'bg-emerald-500',
  },
  medium: {
    label: 'Medium',
    hex: '#f59e0b',
    badgeClass:
      'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    dotClass: 'bg-amber-500',
  },
  high: {
    label: 'High',
    hex: '#f97316',
    badgeClass:
      'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25',
    dotClass: 'bg-orange-500',
  },
  urgent: {
    label: 'Urgent',
    hex: '#ef4444',
    badgeClass:
      'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
    dotClass: 'bg-red-500 animate-pulse',
  },
};

const DEFAULT_PRIORITY_META: PriorityMeta = {
  label: 'Medium',
  hex: '#94a3b8',
  badgeClass: 'bg-muted text-foreground border-border',
  dotClass: 'bg-muted-foreground',
};

/**
 * Returns the shared visual metadata (label, stripe hex, badge/dot classes) for a priority.
 */
export function getPriorityMeta(
  priority: TicketPriority | string,
): PriorityMeta {
  const key = priority.toLowerCase();
  return PRIORITY_META[key] ?? DEFAULT_PRIORITY_META;
}

/**
 * Returns the hex color for a given priority.
 */
export function getPriorityColor(priority: TicketPriority | string): string {
  return getPriorityMeta(priority).hex;
}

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
  /** Optional display name of the active project for breadcrumbs. */
  projectName?: string;
  /** Default status when creating a new ticket. */
  defaultStatus?: string;
  /** Available project columns. */
  columns: Array<{ id: string; name: string; color?: string | null }>;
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
  /** Optional handler for deleting a ticket from the dialog overflow menu. */
  onDelete?: (ticketId: string) => Promise<void>;
  /** Where the ticket dialog was opened from ('board' defaults to Side Peek; 'deeplink' defaults to 70/30 Center Modal). */
  openSource?: 'board' | 'deeplink';
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Parses a date string or Date into a local midnight Date without UTC day-shift bugs.
 */
export function parseLocalDate(
  date: string | Date | null | undefined,
): Date | null {
  if (!date) return null;
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) return null;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }
  const trimmed = String(date).trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.000)?Z$)/.exec(
    trimmed,
  );
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Formats a date string or Date into a local YYYY-MM-DD input value.
 */
export function toLocalDateInputValue(
  date: string | Date | null | undefined,
): string {
  const d = parseLocalDate(date);
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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
