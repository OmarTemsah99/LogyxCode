import { useNotificationStore, NotificationEvent } from './useNotificationStore';

const mockEvent: NotificationEvent = {
  id: '1',
  type: 'test',
  message: 'test message',
  actorId: 'actor-1',
  actorName: 'Actor One',
  userId: 'user-1',
  read: false,
  createdAt: new Date().toISOString(),
};

describe('useNotificationStore', () => {
  beforeEach(() => {
    useNotificationStore.getState().clearEvents();
  });

  it('should have initial empty events list', () => {
    const state = useNotificationStore.getState();
    expect(state.events).toEqual([]);
  });

  it('should set events', () => {
    const events = [mockEvent];
    useNotificationStore.getState().setEvents(events);
    expect(useNotificationStore.getState().events).toEqual(events);
  });

  it('should add an event to the beginning', () => {
    const event1 = { ...mockEvent, id: '1' };
    const event2 = { ...mockEvent, id: '2' };

    useNotificationStore.getState().addEvent(event1);
    useNotificationStore.getState().addEvent(event2);

    const events = useNotificationStore.getState().events;
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual(event2);
    expect(events[1]).toEqual(event1);
  });

  it('should avoid duplicate events and keep the latest at top', () => {
    const event1 = { ...mockEvent, id: '1', message: 'original' };
    const event1Updated = { ...mockEvent, id: '1', message: 'updated' };

    useNotificationStore.getState().addEvent(event1);
    useNotificationStore.getState().addEvent(event1Updated);

    const events = useNotificationStore.getState().events;
    expect(events).toHaveLength(1);
    expect(events[0]!.message).toBe('updated');
  });

  it('should limit events to 50', () => {
    for (let i = 0; i < 60; i++) {
      useNotificationStore.getState().addEvent({
        ...mockEvent,
        id: i.toString(),
      });
    }

    expect(useNotificationStore.getState().events).toHaveLength(50);
    // The most recently added should be first
    expect(useNotificationStore.getState().events[0]!.id).toBe('59');
  });

  it('should mark an event as read', () => {
    useNotificationStore.getState().addEvent(mockEvent);
    useNotificationStore.getState().markAsRead(mockEvent.id);

    expect(useNotificationStore.getState().events[0]!.read).toBe(true);
  });

  it('should mark all events as read', () => {
    useNotificationStore.getState().addEvent({ ...mockEvent, id: '1', read: false });
    useNotificationStore.getState().addEvent({ ...mockEvent, id: '2', read: false });

    useNotificationStore.getState().markAllAsRead();

    const events = useNotificationStore.getState().events;
    expect(events.every(e => e.read)).toBe(true);
  });

  it('should clear all events', () => {
    useNotificationStore.getState().addEvent(mockEvent);
    useNotificationStore.getState().clearEvents();

    expect(useNotificationStore.getState().events).toEqual([]);
  });

  it('should increment invitationRefreshTick when triggerInvitationRefresh is called', () => {
    const before = useNotificationStore.getState().invitationRefreshTick;
    useNotificationStore.getState().triggerInvitationRefresh();
    expect(useNotificationStore.getState().invitationRefreshTick).toBe(before + 1);
  });
});
