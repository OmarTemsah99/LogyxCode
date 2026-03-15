import { create } from 'zustand';

export interface NotificationEvent {
  id: string;
  type: 'board_update' | 'document_update';
  message: string;
  description?: string;
  timestamp: Date;
  docId?: string;
  docName?: string;
  userId?: string;
  userName?: string;
}

interface NotificationState {
  events: NotificationEvent[];
  addEvent: (event: Omit<NotificationEvent, 'id' | 'timestamp'>) => void;
  clearEvents: () => void;
  removeEvent: (id: string) => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  events: [],
  addEvent: (event) => set((state) => ({
    events: [
      {
        ...event,
        id: Math.random().toString(36).substring(7),
        timestamp: new Date(),
      },
      ...state.events,
    ].slice(0, 50), // Keep last 50
  })),
  clearEvents: () => set({ events: [] }),
  removeEvent: (id) => set((state) => ({
    events: state.events.filter((e) => e.id !== id),
  })),
}));
