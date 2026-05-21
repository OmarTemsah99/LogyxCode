import { z } from 'zod';
import { TicketPriority, TicketStatus } from '@/src/gql/graphql';

/**
 * Zod schema for validating the TicketDialog form data.
 * Used by react-hook-form to enforce data integrity on the client side.
 */
export const getTicketDialogSchema = (originalDueDate?: string | null) =>
  z.object({
    /** The title of the ticket (3-100 characters) */
    title: z
      .string()
      .min(3, 'Title must be at least 3 characters.')
      .max(100, 'Title must be at most 100 characters.'),
    /** Optional detailed description (max 2000 characters) */
    description: z
      .string()
      .max(2000, 'Description must be at most 2000 characters.')
      .optional(),
    /** The current status of the ticket */
    status: z.nativeEnum(TicketStatus),
    /** The priority level of the ticket */
    priority: z.nativeEnum(TicketPriority),
    /** IDs of users assigned to the ticket */
    assigneeIds: z.array(z.string()).optional(),
    /** The due date of the ticket in YYYY-MM-DD format */
    dueDate: z
      .string()
      .optional()
      .refine((val) => {
        if (!val) return true;
        if (originalDueDate && val === originalDueDate) return true;
        const date = new Date(val + 'T00:00:00');
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return date >= today;
      }, 'Due date cannot be in the past.'),
  });

/**
 * Type inferred from the ticketDialogSchema.
 */
export const ticketDialogSchema = getTicketDialogSchema();
export type TicketDialogValues = z.infer<typeof ticketDialogSchema>;

