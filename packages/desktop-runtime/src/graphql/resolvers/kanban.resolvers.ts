import type {
  DocumentEntity,
  FokeraEntity,
  KanbanColumnEntity,
  KanbanTicketDetails,
  KanbanTicketEntity,
  KanbanTicketListItem,
  TicketAttachmentWithUpload,
  TicketCommentWithAuthor,
  TicketDocumentLinkWithDocument,
  TicketFokeraLinkWithFokera,
  TicketWatcherWithUser,
  UploadEntity,
  UserEntity,
} from '@logyx/core';
import {
  createEventSubscription,
  runKernelCommand,
  runKernelQuery,
  type LocalGraphQLContext,
  type ResolverModule,
} from '../context.js';

type HydratedTicket = Partial<KanbanTicketDetails> & KanbanTicketListItem;

interface CreateTicketInputShape {
  readonly title: string;
  readonly projectId: string;
  readonly description?: string | null;
  readonly priority?: string;
  readonly assigneeIds?: string[];
  readonly dueDate?: Date | null;
  readonly status?: string;
}

interface UpdateTicketInputShape {
  readonly id: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly status?: string;
  readonly priority?: string;
  readonly assigneeIds?: string[];
  readonly dueDate?: Date | null;
}

interface MoveTicketInputShape {
  readonly id: string;
  readonly status: string;
  readonly position: number;
}

interface CreateCommentInputShape {
  readonly ticketId: string;
  readonly content: string;
}

function optionalField<T>(
  key: string,
  value: T | undefined,
): Record<string, T> {
  return value !== undefined ? { [key]: value } : {};
}

async function loadHydratedTicket(
  ticket: HydratedTicket,
  context: LocalGraphQLContext,
): Promise<KanbanTicketDetails | null> {
  return context.runtime.persistence.repositories.kanbanTickets.findByIdHydrated(
    ticket.id,
  );
}

export const kanbanResolvers: ResolverModule = {
  Query: {
    kanbanColumns: (_parent, args, context): Promise<KanbanColumnEntity[]> =>
      runKernelQuery<KanbanColumnEntity[]>(context, 'kanban.listColumns', {
        projectId: String(args.projectId),
      }),
    kanbanTickets: (_parent, args, context): Promise<KanbanTicketListItem[]> =>
      runKernelQuery<KanbanTicketListItem[]>(context, 'kanban.listTickets', {
        projectId: String(args.projectId),
        includeDescription: false,
        includeAuthor: true,
        includeAssignees: false,
        includeCounts: true,
      }),
    kanbanTicket: (
      _parent,
      args,
      context,
    ): Promise<KanbanTicketDetails | null> =>
      runKernelQuery<KanbanTicketDetails | null>(context, 'kanban.getTicket', {
        id: String(args.id),
      }),
  },
  Mutation: {
    createKanbanColumn: (
      _parent,
      args,
      context,
    ): Promise<KanbanColumnEntity> =>
      runKernelCommand<KanbanColumnEntity>(context, 'kanban.createColumn', {
        name: String(args.name),
        projectId: String(args.projectId),
      }),
    updateKanbanColumn: (
      _parent,
      args,
      context,
    ): Promise<KanbanColumnEntity> =>
      runKernelCommand<KanbanColumnEntity>(context, 'kanban.updateColumn', {
        id: String(args.id),
        name: String(args.name),
        ...optionalField('color', args.color as string | null | undefined),
      }),
    deleteKanbanColumn: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.deleteColumn', {
        id: String(args.id),
      }),
    moveKanbanColumn: (_parent, args, context): Promise<KanbanColumnEntity> =>
      runKernelCommand<KanbanColumnEntity>(context, 'kanban.moveColumn', {
        id: String(args.id),
        position: Number(args.position),
      }),
    createKanbanTicket: (
      _parent,
      args,
      context,
    ): Promise<KanbanTicketEntity> => {
      const input = args.input as CreateTicketInputShape;
      return runKernelCommand<KanbanTicketEntity>(
        context,
        'kanban.createTicket',
        {
          title: input.title,
          projectId: input.projectId,
          ...optionalField('description', input.description),
          ...optionalField('priority', input.priority),
          ...optionalField('assigneeIds', input.assigneeIds),
          ...optionalField('dueDate', input.dueDate),
          ...optionalField('status', input.status),
        },
      );
    },
    updateKanbanTicket: (
      _parent,
      args,
      context,
    ): Promise<KanbanTicketEntity> => {
      const input = args.input as UpdateTicketInputShape;
      return runKernelCommand<KanbanTicketEntity>(
        context,
        'kanban.updateTicket',
        {
          id: input.id,
          ...optionalField('title', input.title),
          ...optionalField('description', input.description),
          ...optionalField('status', input.status),
          ...optionalField('priority', input.priority),
          ...optionalField('assigneeIds', input.assigneeIds),
          ...optionalField('dueDate', input.dueDate),
        },
      );
    },
    moveKanbanTicket: (_parent, args, context): Promise<KanbanTicketEntity> => {
      const input = args.input as MoveTicketInputShape;
      return runKernelCommand<KanbanTicketEntity>(context, 'kanban.moveTicket', {
        id: input.id,
        status: input.status,
        position: input.position,
      });
    },
    deleteKanbanTicket: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.deleteTicket', {
        id: String(args.id),
      }),
    clearCompletedTickets: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.clearCompletedTickets', {
        projectId: String(args.projectId),
      }),
    addTicketComment: (
      _parent,
      args,
      context,
    ): Promise<TicketCommentWithAuthor> => {
      const input = args.input as CreateCommentInputShape;
      return runKernelCommand<TicketCommentWithAuthor>(
        context,
        'kanban.addComment',
        { ticketId: input.ticketId, content: input.content },
      );
    },
    deleteTicketComment: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.deleteComment', {
        id: String(args.id),
      }),
    linkDocumentToTicket: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.linkDocument', {
        ticketId: String(args.ticketId),
        documentId: String(args.documentId),
      }),
    unlinkDocumentFromTicket: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.unlinkDocument', {
        ticketId: String(args.ticketId),
        documentId: String(args.documentId),
      }),
    linkFokeraToTicket: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.linkFokera', {
        ticketId: String(args.ticketId),
        fokeraId: String(args.fokeraId),
      }),
    unlinkFokeraFromTicket: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.unlinkFokera', {
        ticketId: String(args.ticketId),
        fokeraId: String(args.fokeraId),
      }),
    addTicketAttachment: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.addAttachment', {
        ticketId: String(args.ticketId),
        uploadId: String(args.uploadId),
      }),
    removeTicketAttachment: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.removeAttachment', {
        ticketId: String(args.ticketId),
        uploadId: String(args.uploadId),
      }),
    toggleTicketWatcher: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'kanban.toggleWatcher', {
        ticketId: String(args.ticketId),
        userId: String(args.userId),
      }),
  },
  Subscription: {
    ticketUpdated: {
      subscribe: async (
        _parent,
        args,
        context,
      ): Promise<AsyncIterableIterator<unknown>> => {
        const ticketId = String(args.ticketId);
        await runKernelQuery(
          context,
          'kanban.assertTicketSubscriptionAccess',
          { ticketId },
        );
        return createEventSubscription<{
          readonly ticketUpdated?: { readonly ticketId: string };
        }>(
          context.runtime.events,
          'ticketUpdated',
          (payload) => payload.ticketUpdated?.ticketId === ticketId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly ticketUpdated?: unknown }).ticketUpdated,
    },
  },
  Types: {
    KanbanColumn: {
      tickets: async (
        parent,
        _args,
        context,
      ): Promise<KanbanTicketListItem[]> => {
        const column = parent as KanbanColumnEntity;
        const rows = await runKernelQuery<KanbanTicketListItem[]>(
          context,
          'kanban.listTickets',
          {
            projectId: column.projectId,
            includeDescription: false,
            includeAuthor: true,
            includeAssignees: false,
            includeCounts: true,
          },
        );
        return rows.filter(
          (row) => row.status === column.id || row.status === column.name,
        );
      },
    },
    KanbanTicket: {
      author: (parent, _args, context): Promise<UserEntity | null> => {
        const ticket = parent as HydratedTicket;
        if (ticket.author) {
          return Promise.resolve(ticket.author);
        }
        return context.runtime.persistence.repositories.users.findById(
          ticket.authorId,
        );
      },
      commentCount: (parent): number => {
        const ticket = parent as HydratedTicket;
        return ticket._count?.comments ?? ticket.comments?.length ?? 0;
      },
      attachmentCount: (parent): number => {
        const ticket = parent as HydratedTicket;
        return ticket._count?.attachments ?? ticket.attachments?.length ?? 0;
      },
      assigneeIds: async (parent, _args, context): Promise<string[]> => {
        const ticket = parent as HydratedTicket;
        if (ticket.assignees) {
          return ticket.assignees.map((item) => item.userId);
        }
        const assignees =
          await context.runtime.persistence.repositories.ticketCollaboration.findAssigneesByTicketIds(
            [ticket.id],
          );
        return assignees.map((item) => item.userId);
      },
      assignees: async (parent, _args, context): Promise<UserEntity[]> => {
        const ticket = parent as HydratedTicket;
        const list =
          ticket.assignees ??
          (await context.runtime.persistence.repositories.ticketCollaboration.findAssigneesByTicketIds(
            [ticket.id],
          ));
        return list.map((item) => item.user).filter(Boolean);
      },
      comments: async (
        parent,
        _args,
        context,
      ): Promise<TicketCommentWithAuthor[]> => {
        const ticket = parent as HydratedTicket;
        if (ticket.comments) {
          return ticket.comments;
        }
        return (await loadHydratedTicket(ticket, context))?.comments ?? [];
      },
      attachments: async (
        parent,
        _args,
        context,
      ): Promise<TicketAttachmentWithUpload[]> => {
        const ticket = parent as HydratedTicket;
        if (ticket.attachments) {
          return ticket.attachments;
        }
        return (await loadHydratedTicket(ticket, context))?.attachments ?? [];
      },
      documentLinks: async (
        parent,
        _args,
        context,
      ): Promise<TicketDocumentLinkWithDocument[]> => {
        const ticket = parent as HydratedTicket;
        if (ticket.documentLinks) {
          return ticket.documentLinks;
        }
        return (await loadHydratedTicket(ticket, context))?.documentLinks ?? [];
      },
      fokeraLinks: async (
        parent,
        _args,
        context,
      ): Promise<TicketFokeraLinkWithFokera[]> => {
        const ticket = parent as HydratedTicket;
        if (ticket.fokeraLinks) {
          return ticket.fokeraLinks;
        }
        return (await loadHydratedTicket(ticket, context))?.fokeraLinks ?? [];
      },
      watchers: async (
        parent,
        _args,
        context,
      ): Promise<TicketWatcherWithUser[]> => {
        const ticket = parent as HydratedTicket;
        if (ticket.watchers) {
          return ticket.watchers;
        }
        return (await loadHydratedTicket(ticket, context))?.watchers ?? [];
      },
    },
    TicketComment: {
      author: (parent, _args, context): Promise<UserEntity | null> => {
        const comment = parent as TicketCommentWithAuthor;
        if (comment.author) {
          return Promise.resolve(comment.author);
        }
        return context.runtime.persistence.repositories.users.findById(
          comment.authorId,
        );
      },
    },
    TicketAttachment: {
      upload: (parent, _args, context): Promise<UploadEntity | null> => {
        const attachment = parent as TicketAttachmentWithUpload;
        if (attachment.upload) {
          return Promise.resolve(attachment.upload);
        }
        return context.runtime.persistence.repositories.uploads.findById(
          attachment.uploadId,
          { includeDeleted: true },
        );
      },
    },
    TicketDocumentLink: {
      document: (parent, _args, context): Promise<DocumentEntity | null> => {
        const link = parent as TicketDocumentLinkWithDocument;
        if (link.document) {
          return Promise.resolve(link.document);
        }
        return context.runtime.persistence.repositories.documents.findById(
          link.documentId,
          { includeDeleted: true },
        );
      },
    },
    TicketFokeraLink: {
      fokera: (parent, _args, context): Promise<FokeraEntity | null> => {
        const link = parent as TicketFokeraLinkWithFokera;
        if (link.fokera) {
          return Promise.resolve(link.fokera);
        }
        return context.runtime.persistence.repositories.fokeras.findById(
          link.fokeraId,
        );
      },
    },
    TicketWatcher: {
      user: (parent, _args, context): Promise<UserEntity | null> => {
        const watcher = parent as TicketWatcherWithUser;
        if (watcher.user) {
          return Promise.resolve(watcher.user);
        }
        return context.runtime.persistence.repositories.users.findById(
          watcher.userId,
        );
      },
    },
  },
};
