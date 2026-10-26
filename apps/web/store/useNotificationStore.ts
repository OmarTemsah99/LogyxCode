import { create } from 'zustand';

export interface NotificationEvent {
  id: string;
  type: string;
  message: string;
  action?: string;
  priority?: string;
  projectId?: string;
  ticketId?: string;
  ticketTitle?: string;
  docId?: string;
  docName?: string;
  description?: string;
  boardId?: string;
  actorId: string;
  actorName: string;
  userId: string;
  metadata?: Record<string, unknown>;
  read: boolean;
  createdAt: string | Date;
}

interface NotificationState {
  events: NotificationEvent[];
  invitationRefreshTick: number;
  setEvents: (events: NotificationEvent[]) => void;
  addEvent: (event: NotificationEvent) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearEvents: () => void;
  triggerInvitationRefresh: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  events: [],
  invitationRefreshTick: 0,
  setEvents: (events) => set({ events }),
  addEvent: (event) =>
    set((state) => ({
      // Avoid duplicates from real-time vs load
      events: [event, ...state.events.filter((e) => e.id !== event.id)].slice(
        0,
        50,
      ),
    })),
  markAsRead: (id) =>
    set((state) => ({
      events: state.events.map((e) => (e.id === id ? { ...e, read: true } : e)),
    })),
  markAllAsRead: () =>
    set((state) => ({
      events: state.events.map((e) => ({ ...e, read: true })),
    })),
  clearEvents: () => set({ events: [] }),
  triggerInvitationRefresh: () =>
    set((state) => ({
      invitationRefreshTick: state.invitationRefreshTick + 1,
    })),
}));
