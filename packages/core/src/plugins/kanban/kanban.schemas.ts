import { z } from 'zod';
import { TicketPriority } from '../../domain/entities.js';

const dueDateSchema = z
  .union([z.date(), z.string(), z.null(), z.undefined()])
  .transform((value, ctx): Date | null | undefined => {
    if (value === undefined || value === null) {
      return value;
    }
    const parsed =
      value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: 'custom',
        message: 'Invalid dueDate',
      });
      return z.NEVER;
    }
    return parsed;
  })
  .optional();

export const emptyKanbanInputSchema = z.object({});

export const idOnlySchema = z.object({
  id: z.string().min(1),
});

export const projectIdOnlySchema = z.object({
  projectId: z.string().min(1),
});

export const listTicketsInputSchema = z.object({
  projectId: z.string().min(1),
  includeDescription: z.boolean().optional(),
  includeAuthor: z.boolean().optional(),
  includeAssignees: z.boolean().optional(),
  includeCounts: z.boolean().optional(),
});

export const getTicketInputSchema = idOnlySchema;

export const listColumnsInputSchema = projectIdOnlySchema;

export const assertTicketSubscriptionAccessInputSchema = z.object({
  ticketId: z.string().min(1),
});

export const createTicketInputSchema = z.object({
  title: z.string().min(1).max(200),
  projectId: z.string().min(1),
  description: z.unknown().nullable().optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  assigneeIds: z.array(z.string().min(1)).optional(),
  dueDate: dueDateSchema,
  status: z.string().min(1).optional(),
});

export const updateTicketInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200).optional(),
  description: z.unknown().nullable().optional(),
  status: z.string().min(1).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  assigneeIds: z.array(z.string().min(1)).nullable().optional(),
  dueDate: dueDateSchema,
});

export const moveTicketInputSchema = z.object({
  id: z.string().min(1),
  status: z.string().min(1),
  position: z.number().int().min(0),
});

export const createColumnInputSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(1),
});

export const updateColumnInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: z.string().nullable().optional(),
});

export const moveColumnInputSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().min(0),
});

export const addCommentInputSchema = z.object({
  ticketId: z.string().min(1),
  content: z.string().min(1),
});

export const documentLinkInputSchema = z.object({
  ticketId: z.string().min(1),
  documentId: z.string().min(1),
});

export const fokeraLinkInputSchema = z.object({
  ticketId: z.string().min(1),
  fokeraId: z.string().min(1),
});

export const attachmentInputSchema = z.object({
  ticketId: z.string().min(1),
  uploadId: z.string().min(1),
});

export const toggleWatcherInputSchema = z.object({
  ticketId: z.string().min(1),
  userId: z.string().min(1),
});
