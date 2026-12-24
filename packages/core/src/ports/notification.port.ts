export interface NotificationPayload {
  actorId: string;
  type: string;
  message: string;
  action: string;
  priority?: string;
  projectId?: string;
  ticketId?: string;
  ticketTitle?: string;
  docId?: string;
  docName?: string;
  boardId?: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationDispatchPort {
  dispatchToMembers(
    payload: NotificationPayload,
    recipientIds: string[],
  ): Promise<void>;
  hasNotification(query: {
    actorId: string;
    docId?: string;
    type: string;
  }): Promise<boolean>;
}
