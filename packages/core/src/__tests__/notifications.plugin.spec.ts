import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  CapabilityDeniedError,
  LogyxKernel,
  UnauthorizedError,
  createNotificationsPlugin,
  createRepositoryNotificationDispatch,
  type ActorContext,
  type NotificationEntity,
  type NotificationWithActor,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const userActor: ActorContext = {
  userId: 'user_1',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};
const otherActor: ActorContext = {
  userId: 'user_2',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

describe('NotificationsPlugin & RepositoryNotificationDispatch', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    env = createInMemoryAdapters(now);
    env.state.users.set('user_1', {
      id: 'user_1',
      name: 'Alice',
      email: 'alice@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: now,
      updatedAt: now,
    });
    env.state.users.set('user_2', {
      id: 'user_2',
      name: null,
      email: 'bob@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: now,
      updatedAt: now,
    });

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createNotificationsPlugin());
    await kernel.boot();
  });

  it('creates, lists, publishes events, and marks notifications as read with user scoping', async () => {
    await expect(
      kernel.executeQuery('notifications.list', { userId: 'user_1' }, null),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeQuery('notifications.list', { userId: 'user_2' }, userActor),
    ).rejects.toThrow(UnauthorizedError);

    const created = await kernel.executeCommand<NotificationWithActor>(
      'notifications.create',
      {
        userId: 'user_1',
        actorId: 'user_2',
        type: 'DOC_UPDATED',
        message: 'Bob edited Spec',
        action: 'OPEN_DOC',
        docId: 'doc_1',
        docName: 'Spec',
      },
      otherActor,
    );
    expect(created.actorName).toBe('bob@logyx.dev');
    expect(created.metadata).toEqual({});
    expect(env.state.publishedEvents).toEqual([
      { topic: 'onNotification', payload: { onNotification: created } },
    ]);

    env.state.publishedEvents.length = 0;
    const emptyBatch = await kernel.executeCommand<NotificationWithActor[]>(
      'notifications.createMany',
      {
        commonData: {
          actorId: 'user_1',
          type: 'TICKET_UPDATED',
          message: 'Updated',
          action: 'OPEN_TICKET',
        },
        userIds: [],
      },
      userActor,
    );
    expect(emptyBatch).toEqual([]);
    expect(env.state.publishedEvents).toHaveLength(0);

    env.advanceTime(1000);
    const batch = await kernel.executeCommand<NotificationWithActor[]>(
      'notifications.createMany',
      {
        commonData: {
          actorId: 'user_1',
          type: 'TICKET_UPDATED',
          message: 'Alice updated ticket',
          action: 'OPEN_TICKET',
          ticketId: 't_1',
          metadata: { field: 'status' },
        },
        userIds: ['user_1', 'user_2'],
      },
      userActor,
    );
    expect(batch).toHaveLength(2);
    expect(batch[0]?.actorName).toBe('Alice');
    expect(env.state.publishedEvents).toHaveLength(2);

    const list = await kernel.executeQuery<NotificationWithActor[]>(
      'notifications.list',
      { userId: 'user_1', limit: 10 },
      userActor,
    );
    expect(list).toHaveLength(2);
    expect(list[0]?.ticketId).toBe('t_1');

    expect(
      await kernel.executeCommand<NotificationEntity | null>(
        'notifications.markAsRead',
        { id: created.id },
        otherActor,
      ),
    ).toBeNull();
    const deleted = await kernel.executeCommand<NotificationEntity | null>(
      'notifications.markAsRead',
      { id: created.id },
      userActor,
    );
    expect(deleted?.id).toBe(created.id);

    await expect(
      kernel.executeCommand(
        'notifications.markAllAsRead',
        { userId: 'user_2' },
        userActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    expect(
      await kernel.executeCommand<boolean>(
        'notifications.markAllAsRead',
        { userId: 'user_1' },
        userActor,
      ),
    ).toBe(true);
    expect(
      await kernel.executeQuery('notifications.list', { userId: 'user_1' }, userActor),
    ).toEqual([]);
    expect(
      await kernel.executeQuery('notifications.list', { userId: 'user_2' }, otherActor),
    ).toHaveLength(1);
  });

  it('dispatches notifications via repository dispatch helper and checks existence', async () => {
    const dispatch = createRepositoryNotificationDispatch({
      repos: env.adapters.repos,
      events: env.adapters.events,
      ids: env.adapters.ids,
      clock: env.adapters.clock,
    });

    await dispatch.dispatchToMembers(
      {
        actorId: 'user_1',
        type: 'BOARD_SHARED',
        message: 'Shared',
        action: 'OPEN_BOARD',
        docId: 'doc_empty',
      },
      [],
    );
    expect(env.state.notificationRecords.size).toBe(0);
    expect(env.state.publishedEvents).toHaveLength(0);

    await dispatch.dispatchToMembers(
      {
        actorId: 'user_1',
        type: 'DOC_SHARED',
        message: 'Alice shared a doc',
        action: 'OPEN_DOC',
        docId: 'doc_9',
        docName: 'Plan',
        priority: 'HIGH',
      },
      ['user_2'],
    );
    expect(env.state.notificationRecords.size).toBe(1);
    expect(env.state.publishedEvents).toHaveLength(1);
    expect(
      await dispatch.hasNotification({
        actorId: 'user_1',
        type: 'DOC_SHARED',
        docId: 'doc_9',
      }),
    ).toBe(true);
    expect(
      await dispatch.hasNotification({
        actorId: 'user_1',
        type: 'DOC_SHARED',
        docId: 'doc_other',
      }),
    ).toBe(false);
  });

  it('falls back to Unknown actorName for blank-profile and missing actors', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    env.state.users.set('user_blank', {
      id: 'user_blank',
      name: null,
      email: '',
      emailVerified: false,
      image: null,
      settings: null,
      createdAt: now,
      updatedAt: now,
    });

    const fromBlank = await kernel.executeCommand<NotificationWithActor>(
      'notifications.create',
      {
        userId: 'user_1',
        actorId: 'user_blank',
        type: 'SYSTEM',
        message: 'Blank actor',
        action: 'NONE',
      },
      userActor,
    );
    const fromMissing = await kernel.executeCommand<NotificationWithActor>(
      'notifications.create',
      {
        userId: 'user_1',
        actorId: 'user_nonexistent',
        type: 'SYSTEM',
        message: 'Missing actor',
        action: 'NONE',
      },
      userActor,
    );
    expect(fromBlank.actorName).toBe('Unknown');
    expect(fromMissing.actorName).toBe('Unknown');
  });

  it('enforces persistence:notifications capability guard', async () => {
    const guardedKernel = new LogyxKernel(env.adapters);
    guardedKernel.registerPlugin({
      id: 'no.notif.cap',
      name: 'No Notif Cap',
      version: '0.1.0',
      permissions: [],
      setup(ctx) {
        expect(() => ctx.adapters.repos.notifications).toThrow(CapabilityDeniedError);
      },
    });
    await guardedKernel.boot();
  });
});
