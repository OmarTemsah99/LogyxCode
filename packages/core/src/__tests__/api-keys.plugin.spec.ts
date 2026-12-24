import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  LogyxKernel,
  NotFoundError,
  ValidationError,
  createApiKeysPlugin,
  sha256Hex,
  type ActorContext,
  type ApiKeyEntity,
  type ApiKeyWithUser,
  type CreatedApiKeyResult,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const ownerActor: ActorContext = { userId: 'u_owner', mode: 'cloud' };
const otherActor: ActorContext = { userId: 'u_other', mode: 'cloud' };

describe('ApiKeysPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;

  beforeEach(async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    env = createInMemoryAdapters(now);
    env.state.users.set('u_owner', {
      id: 'u_owner',
      name: 'Owner',
      email: 'owner@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: now,
      updatedAt: now,
    });
    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(createApiKeysPlugin());
    await kernel.boot();
  });

  it('creates standard and read-only keys without persisting plaintext and verifies anonymously', async () => {
    const rw = await kernel.executeCommand<CreatedApiKeyResult>(
      'apiKeys.create',
      { name: 'CLI RW' },
      ownerActor,
    );
    expect(rw.key.startsWith('lyx_live_')).toBe(true);
    expect(rw.key.startsWith('lyx_live_ro_')).toBe(false);
    expect(rw.prefix).toBe(rw.key.slice(0, 16));
    expect(rw.keyHash).toBe(await sha256Hex(rw.key));

    const stored = env.state.apiKeys.get(rw.id);
    expect(stored).toBeDefined();
    expect(JSON.stringify(stored)).not.toContain(rw.key);

    env.advanceTime(1000);
    const ro = await kernel.executeCommand<CreatedApiKeyResult>(
      'apiKeys.create',
      {
        name: 'CI RO',
        readOnly: true,
        expiresAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      ownerActor,
    );
    expect(ro.key.startsWith('lyx_live_ro_')).toBe(true);

    const mine = await kernel.executeQuery<ApiKeyEntity[]>('apiKeys.listMine', {}, ownerActor);
    expect(mine.map((k) => k.id)).toEqual([ro.id, rw.id]);

    const verified = await kernel.executeQuery<ApiKeyWithUser | null>(
      'apiKeys.verify',
      { rawKey: ro.key },
      null,
    );
    expect(verified?.id).toBe(ro.id);
    expect(verified?.user?.emailVerified).toBe(true);

    expect(
      await kernel.executeQuery<ApiKeyWithUser | null>(
        'apiKeys.verify',
        { rawKey: 'lyx_live_invalid' },
        null,
      ),
    ).toBeNull();

    // Advance past expiration
    env.advanceTime(2 * 24 * 60 * 60 * 1000);
    expect(
      await kernel.executeQuery<ApiKeyWithUser | null>(
        'apiKeys.verify',
        { rawKey: ro.key },
        null,
      ),
    ).toBeNull();
  });

  it('rejects invalid expiresAt and enforces ownership on revoke', async () => {
    await expect(
      kernel.executeCommand(
        'apiKeys.create',
        { name: 'Bad Date', expiresAt: 'not-a-date' },
        ownerActor,
      ),
    ).rejects.toThrow(ValidationError);

    const created = await kernel.executeCommand<CreatedApiKeyResult>(
      'apiKeys.create',
      { name: 'Revokable' },
      ownerActor,
    );

    await expect(
      kernel.executeCommand('apiKeys.revoke', { id: created.id }, otherActor),
    ).rejects.toThrow(NotFoundError);

    const revoked = await kernel.executeCommand<boolean>(
      'apiKeys.revoke',
      { id: created.id },
      ownerActor,
    );
    expect(revoked).toBe(true);
    expect(env.state.apiKeys.has(created.id)).toBe(false);
  });
});
