import type { PluginRecordEntity } from '../domain/entities.js';
import type { PluginStoragePort, PluginStorageScope } from './plugin-storage.port.js';
import type { ClockPort } from './runtime.port.js';

export interface PluginRecordKeyInput {
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
}

export interface UpsertPluginRecordInput extends PluginRecordKeyInput {
  value: unknown;
  updatedAt?: Date;
}

export interface ListPluginRecordKeysInput {
  workspaceId: string;
  pluginId: string;
  namespace: string;
  prefix?: string;
}

export interface ListPluginRecordsByWorkspaceOptions {
  includeDeleted?: boolean;
}

export interface PluginRecordRepository {
  get(input: PluginRecordKeyInput): Promise<PluginRecordEntity | null>;
  upsert(input: UpsertPluginRecordInput): Promise<PluginRecordEntity>;
  softDelete(input: PluginRecordKeyInput, deletedAt?: Date): Promise<boolean>;
  listKeys(input: ListPluginRecordKeysInput): Promise<string[]>;
  listByWorkspace(
    workspaceId: string,
    options?: ListPluginRecordsByWorkspaceOptions,
  ): Promise<PluginRecordEntity[]>;
  hardDeleteByWorkspace(workspaceId: string): Promise<number>;
}

export function createRepositoryPluginStorage(
  repo: PluginRecordRepository,
  clock?: ClockPort,
): PluginStoragePort {
  return {
    async get<T = unknown>(
      scope: PluginStorageScope,
      key: string,
    ): Promise<T | null> {
      const record = await repo.get({ ...scope, key });
      return record ? (record.value as T) : null;
    },
    async set<T = unknown>(
      scope: PluginStorageScope,
      key: string,
      value: T,
    ): Promise<void> {
      await repo.upsert({
        ...scope,
        key,
        value,
        updatedAt: clock?.now(),
      });
    },
    async delete(scope: PluginStorageScope, key: string): Promise<void> {
      await repo.softDelete({ ...scope, key }, clock?.now());
    },
    async list(scope: PluginStorageScope, prefix?: string): Promise<string[]> {
      return repo.listKeys({ ...scope, prefix });
    },
  };
}
