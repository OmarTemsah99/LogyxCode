import type {
  NotificationEntity,
  NotificationWithActor,
} from '../domain/entities.js';

export interface CreateNotificationRecordInput {
  id?: string;
  userId: string;
  actorId: string;
  type: string;
  message: string;
  action: string;
  priority?: string | null;
  projectId?: string | null;
  ticketId?: string | null;
  ticketTitle?: string | null;
  docId?: string | null;
  docName?: string | null;
  boardId?: string | null;
  metadata?: Record<string, unknown> | null;
  read?: boolean;
  createdAt?: Date;
}

export interface NotificationExistsQuery {
  actorId: string;
  docId?: string;
  type: string;
}

export interface NotificationRepository {
  create(input: CreateNotificationRecordInput): Promise<NotificationWithActor>;
  createMany(
    inputs: CreateNotificationRecordInput[],
  ): Promise<NotificationWithActor[]>;
  listByUser(userId: string, limit?: number): Promise<NotificationWithActor[]>;
  exists(query: NotificationExistsQuery): Promise<boolean>;
  deleteByIdForUser(
    id: string,
    userId: string,
  ): Promise<NotificationEntity | null>;
  deleteAllByUser(userId: string): Promise<number>;
}
