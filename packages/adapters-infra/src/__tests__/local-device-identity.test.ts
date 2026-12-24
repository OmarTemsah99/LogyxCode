import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { LocalDeviceIdentityAdapter } from '../identity/local-device.js';

describe('LocalDeviceIdentityAdapter', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'logyx-identity-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('creates, persists, reloads, and updates a deterministic local owner identity', async () => {
    const filePath = path.join(tempRoot, 'config', 'identity.json');
    const adapter = new LocalDeviceIdentityAdapter({
      filePath,
      defaultEmail: 'owner@local.device',
    });

    expect(await adapter.load()).toBeNull();

    const created = await adapter.loadOrCreate();
    expect(created).toEqual({
      userId: 'local-owner',
      name: 'Local Owner',
      email: 'owner@local.device',
      emailVerified: true,
      activeOrganizationId: 'local-workspace',
      mode: 'local',
    });

    // Fresh instance reloads identical identity
    const reloaded = await new LocalDeviceIdentityAdapter({ filePath }).loadOrCreate();
    expect(reloaded).toEqual(created);

    const updated = await reloadedAdapterUpdate(filePath);
    expect(updated.name).toBe('Omar');
    expect(updated.email).toBe('owner@local.device');
    expect(updated.activeOrganizationId).toBe('ws-custom');
    expect(updated.mode).toBe('local');

    const fileStats = await stat(filePath);
    expect(fileStats.mode & 0o777).toBe(0o600);
  });

  it('returns null for malformed identity JSON', async () => {
    const filePath = path.join(tempRoot, 'bad.json');
    await writeFile(filePath, JSON.stringify({ nope: true }), 'utf8');
    const adapter = new LocalDeviceIdentityAdapter({ filePath });
    expect(await adapter.load()).toBeNull();
  });
});

async function reloadedAdapterUpdate(filePath: string) {
  const adapter = new LocalDeviceIdentityAdapter({ filePath });
  return adapter.update({ name: 'Omar', activeOrganizationId: 'ws-custom' });
}
