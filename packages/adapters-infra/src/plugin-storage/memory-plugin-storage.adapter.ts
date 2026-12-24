import type { PluginStoragePort, PluginStorageScope } from '@logyx/core';

function formatScopeKey(scope: PluginStorageScope): string {
  return JSON.stringify([scope.workspaceId, scope.pluginId, scope.namespace]);
}

export class MemoryPluginStorageAdapter implements PluginStoragePort {
  private readonly buckets = new Map<string, Map<string, string>>();

  public async get<T = unknown>(
    scope: PluginStorageScope,
    key: string,
  ): Promise<T | null> {
    const raw = this.buckets.get(formatScopeKey(scope))?.get(key);
    if (raw === undefined) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  public async set<T = unknown>(
    scope: PluginStorageScope,
    key: string,
    value: T,
  ): Promise<void> {
    const scopeKey = formatScopeKey(scope);
    let bucket = this.buckets.get(scopeKey);
    if (!bucket) {
      bucket = new Map<string, string>();
      this.buckets.set(scopeKey, bucket);
    }
    bucket.set(key, JSON.stringify(value ?? null));
  }

  public async delete(scope: PluginStorageScope, key: string): Promise<void> {
    const scopeKey = formatScopeKey(scope);
    const bucket = this.buckets.get(scopeKey);
    if (!bucket) {
      return;
    }
    bucket.delete(key);
    if (bucket.size === 0) {
      this.buckets.delete(scopeKey);
    }
  }

  public async list(
    scope: PluginStorageScope,
    prefix?: string,
  ): Promise<string[]> {
    const bucket = this.buckets.get(formatScopeKey(scope));
    if (!bucket) {
      return [];
    }
    const keys = Array.from(bucket.keys());
    const filtered = prefix ? keys.filter((k) => k.startsWith(prefix)) : keys;
    return filtered.sort();
  }
}
