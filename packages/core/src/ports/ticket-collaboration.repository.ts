import type {
  TicketAssigneeEntity,
  TicketAssigneeWithUser,
  TicketCommentEntity,
  TicketCommentWithAuthor,
} from '../domain/entities.js';

export interface CreateTicketCommentRecordInput {
  id?: string;
  ticketId: string;
  authorId: string;
  content: string;
}

export interface TicketCollaborationRepository {
  replaceAssignees(
    ticketId: string,
    userIds: string[],
  ): Promise<TicketAssigneeEntity[]>;
  findAssigneesByTicketIds(
    ticketIds: string[],
  ): Promise<TicketAssigneeWithUser[]>;
  findWatcherUserIds(ticketId: string): Promise<string[]>;
  toggleWatcher(
    ticketId: string,
    userId: string,
  ): Promise<{ added: boolean }>;
  addComment(
    input: CreateTicketCommentRecordInput,
  ): Promise<TicketCommentWithAuthor>;
  findCommentById(id: string): Promise<TicketCommentEntity | null>;
  deleteComment(id: string): Promise<boolean>;
}
