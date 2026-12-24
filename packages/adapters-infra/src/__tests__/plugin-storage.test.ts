import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { ValidationError, type PluginStorageScope } from '@logyx/core';
import { LocalFsPluginStorageAdapter } from '../plugin-storage/local-fs.js';
import { MemoryPluginStorageAdapter } from '../plugin-storage/memory.js';

const scopeA: PluginStorageScope = { workspaceId: 'ws-1', pluginId: 'notes', namespace: 'prefs' };
const scopeB: PluginStorageScope = { workspaceId: 'ws-1', pluginId: 'notes', namespace: 'cache' };
const scopeOtherWs: PluginStorageScope = { workspaceId: 'ws-2', pluginId: 'notes', namespace: 'prefs' };

describe('MemoryPluginStorageAdapter', () => {
  it('isolates data by scope, clones JSON, lists with prefix, and deletes cleanly', async () => {
    const storage = new MemoryPluginStorageAdapter();
    const value = { theme: 'dark' };

    await storage.set(scopeA, 'ui.theme', value);
    value.theme = 'light';
    await storage.set(scopeA, 'ui.font', 'mono');
    await storage.set(scopeA, 'sync.last', 123);
    await storage.set(scopeB, 'ui.theme', { theme: 'solarized' });
    await storage.set(scopeOtherWs, 'ui.theme', { theme: 'high-contrast' });

    expect(await storage.get(scopeA, 'ui.theme')).toEqual({ theme: 'dark' });
    expect(await storage.get(scopeB, 'ui.theme')).toEqual({ theme: 'solarized' });
    expect(await storage.get(scopeOtherWs, 'ui.theme')).toEqual({ theme: 'high-contrast' });
    expect(await storage.get(scopeA, 'missing')).toBeNull();

    expect(await storage.list(scopeA)).toEqual(['sync.last', 'ui.font', 'ui.theme']);
    expect(await storage.list(scopeA, 'ui.')).toEqual(['ui.font', 'ui.theme']);

    await storage.delete(scopeA, 'ui.theme');
    expect(await storage.get(scopeA, 'ui.theme')).toBeNull();
    expect(await storage.list(scopeA, 'ui.')).toEqual(['ui.font']);
    await storage.delete(scopeA, 'ui.font');
    await storage.delete(scopeA, 'sync.last');
    expect(await storage.list(scopeA)).toEqual([]);
  });
});

describe('LocalFsPluginStorageAdapter', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'logyx-plugin-storage-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('persists scoped JSON atomically across concurrent writes and fresh instances', async () => {
    const writer = new LocalFsPluginStorageAdapter({ rootDir: tempRoot });

    await Promise.all([
      writer.set(scopeA, 'k.c', 3),
      writer.set(scopeA, 'k.a', 1),
      writer.set(scopeA, 'k.b', 2),
      writer.set(scopeB, 'k.a', 99),
    ]);

    const reader = new LocalFsPluginStorageAdapter({ rootDir: tempRoot });
    expect(await reader.list(scopeA)).toEqual(['k.a', 'k.b', 'k.c']);
    expect(await reader.list(scopeA, 'k.b')).toEqual(['k.b']);
    expect(await reader.get(scopeA, 'k.a')).toBe(1);
    expect(await reader.get(scopeB, 'k.a')).toBe(99);
    expect(await reader.get(scopeOtherWs, 'k.a')).toBeNull();

    await reader.delete(scopeA, 'k.a');
    await reader.delete(scopeA, 'k.b');
    await reader.delete(scopeA, 'k.c');
    expect(await reader.list(scopeA)).toEqual([]);
  });

  it('rejects path-traversal scope segments', async () => {
    const storage = new LocalFsPluginStorageAdapter({ rootDir: tempRoot });
    const badScopes: PluginStorageScope[] = [
      { workspaceId: '../evil', pluginId: 'p', namespace: 'n' },
      { workspaceId: 'ws', pluginId: 'a/b', namespace: 'n' },
      { workspaceId: 'ws', pluginId: 'p', namespace: '..' },
      { workspaceId: 'ws', pluginId: 'p', namespace: 'bad\0ns' },
    ];

    for (const badScope of badScopes) {
      await expect(storage.set(badScope, 'k', 1)).rejects.toBeInstanceOf(ValidationError);
      await expect(storage.get(badScope, 'k')).rejects.toBeInstanceOf(ValidationError);
      await expect(storage.list(badScope)).rejects.toBeInstanceOf(ValidationError);
      await expect(storage.delete(badScope, 'k')).rejects.toBeInstanceOf(ValidationError);
    }
  });
});
