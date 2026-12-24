import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  createUsersPlugin,
  type ActorContext,
  type UserEntity,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const aliceActor: ActorContext = {
  userId: 'u_alice',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};
const bobActor: ActorContext = {
  userId: 'u_bob',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

describe('UsersPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    env = createInMemoryAdapters(new Date('2026-01-01T00:00:00.000Z'));
    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createUsersPlugin());
    await kernel.boot();
  });

  it('creates, gets, lists, updates, and deletes users while emitting outbox events on create', async () => {
    const alice = await kernel.executeCommand<UserEntity>(
      'users.create',
      { id: 'u_alice', name: 'Alice', email: 'alice@logyx.dev', emailVerified: true },
      aliceActor,
    );
    expect(alice.email).toBe('alice@logyx.dev');
    expect(env.state.outbox).toHaveLength(1);
    expect(env.state.outbox[0]?.entityType).toBe('user');
    expect(env.state.outbox[0]?.entityId).toBe('u_alice');

    env.advanceTime(1000);
    await kernel.executeCommand<UserEntity>(
      'users.create',
      { id: 'u_bob', name: 'Bob', email: 'bob@logyx.dev' },
      bobActor,
    );

    expect(
      (await kernel.executeQuery<UserEntity | null>('users.get', { id: 'u_alice' }, aliceActor))?.name,
    ).toBe('Alice');
    expect(
      (await kernel.executeQuery<UserEntity | null>('users.get', { email: 'bob@logyx.dev' }, aliceActor))?.id,
    ).toBe('u_bob');
    expect(
      await kernel.executeQuery<UserEntity | null>('users.get', {}, aliceActor),
    ).toBeNull();

    const orderedDesc = await kernel.executeQuery<UserEntity[]>(
      'users.list',
      { orderByCreatedAt: 'desc' },
      aliceActor,
    );
    expect(orderedDesc.map((u) => u.id)).toEqual(['u_bob', 'u_alice']);

    const updated = await kernel.executeCommand<UserEntity>(
      'users.update',
      { id: 'u_bob', name: 'Bobby', settings: '{"compact":true}' },
      aliceActor,
    );
    expect(updated.name).toBe('Bobby');
    expect(updated.settings).toBe('{"compact":true}');

    const deleted = await kernel.executeCommand<UserEntity>(
      'users.delete',
      { id: 'u_bob' },
      aliceActor,
    );
    expect(deleted.id).toBe('u_bob');

    await expect(
      kernel.executeCommand('users.delete', { id: 'u_missing' }, aliceActor),
    ).rejects.toThrow(NotFoundError);
  });

  it('enforces self-only guards on updateSelf and deleteSelf', async () => {
    await kernel.executeCommand(
      'users.create',
      { id: 'u_alice', name: 'Alice', email: 'alice@logyx.dev' },
      aliceActor,
    );

    await expect(
      kernel.executeCommand('users.updateSelf', { id: 'u_alice', name: 'Hacked' }, bobActor),
    ).rejects.toThrow('Unauthorized: You can only update your own user profile');

    await expect(
      kernel.executeCommand('users.deleteSelf', { id: 'u_alice' }, bobActor),
    ).rejects.toThrow('Unauthorized: You can only delete your own user profile');

    const selfUpdated = await kernel.executeCommand<UserEntity>(
      'users.updateSelf',
      { id: 'u_alice', name: 'Alice Self' },
      aliceActor,
    );
    expect(selfUpdated.name).toBe('Alice Self');

    const selfDeleted = await kernel.executeCommand<UserEntity>(
      'users.deleteSelf',
      { id: 'u_alice' },
      aliceActor,
    );
    expect(selfDeleted.id).toBe('u_alice');

    await expect(
      kernel.executeCommand('users.deleteSelf', { id: 'u_alice' }, aliceActor),
    ).rejects.toThrow(NotFoundError);

    await expect(
      kernel.executeCommand('users.updateSelf', { id: 'u_bob', name: 'No' }, aliceActor),
    ).rejects.toThrow(UnauthorizedError);
  });
});
