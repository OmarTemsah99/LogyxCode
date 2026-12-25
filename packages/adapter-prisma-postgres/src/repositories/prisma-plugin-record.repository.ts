import type { PluginRecordEntity } from '@logyx/core/domain';
import type {
  ListPluginRecordKeysInput,
  ListPluginRecordsByWorkspaceOptions,
  PluginRecordKeyInput,
  PluginRecordRepository,
  UpsertPluginRecordInput,
} from '@logyx/core/ports';
import {
  mapPluginRecordEntity,
  toCount,
  toNumber,
  toString,
} from '../types/mappers.js';
import {
  updateOne,
  type Prisma8ClientLike,
  type Prisma8QueryChain,
} from '../types/prisma8-client.js';

function scopeKeyQuery(
  chain: Prisma8QueryChain,
  input: PluginRecordKeyInput,
): Prisma8QueryChain {
  return chain
    .where((r) => r.workspaceId.eq(input.workspaceId))
    .where((r) => r.pluginId.eq(input.pluginId))
    .where((r) => r.namespace.eq(input.namespace))
    .where((r) => r.key.eq(input.key));
}

export function createPrismaPluginRecordRepository(
  client: Prisma8ClientLike,
): PluginRecordRepository {
  const records = (): Prisma8ClientLike['orm']['public']['PluginRecord'] =>
    client.orm.public.PluginRecord;

  return {
    async get(input: PluginRecordKeyInput): Promise<PluginRecordEntity | null> {
      const row = await scopeKeyQuery(records(), input)
        .where((r) => r.deletedAt.isNull())
        .first();
      return row ? mapPluginRecordEntity(row) : null;
    },

    async upsert(input: UpsertPluginRecordInput): Promise<PluginRecordEntity> {
      const existing = await scopeKeyQuery(records(), input).first();
      const updatedAtIso = (input.updatedAt ?? new Date()).toISOString();

      if (existing) {
        const row = await updateOne(scopeKeyQuery(records(), input), {
          value: input.value,
          version: toNumber(existing.version, 0) + 1,
          updatedAt: updatedAtIso,
          deletedAt: null,
        });
        return mapPluginRecordEntity(row);
      }

      const row = await records().create({
        workspaceId: input.workspaceId,
        pluginId: input.pluginId,
        namespace: input.namespace,
        key: input.key,
        value: input.value,
        version: 1,
        updatedAt: updatedAtIso,
        deletedAt: null,
      });
      return mapPluginRecordEntity(row);
    },

    async softDelete(
      input: PluginRecordKeyInput,
      deletedAt?: Date,
    ): Promise<boolean> {
      const existing = await scopeKeyQuery(records(), input)
        .where((r) => r.deletedAt.isNull())
        .first();
      if (!existing) {
        return false;
      }

      const deletedAtIso = (deletedAt ?? new Date()).toISOString();
      await updateOne(scopeKeyQuery(records(), input), {
        version: toNumber(existing.version, 0) + 1,
        updatedAt: deletedAtIso,
        deletedAt: deletedAtIso,
      });
      return true;
    },

    async listKeys(input: ListPluginRecordKeysInput): Promise<string[]> {
      const rows =
        (await records()
          .where((r) => r.workspaceId.eq(input.workspaceId))
          .where((r) => r.pluginId.eq(input.pluginId))
          .where((r) => r.namespace.eq(input.namespace))
          .where((r) => r.deletedAt.isNull())
          .orderBy((r) => r.key.asc())
          .select('key')
          .all()) ?? [];
      const keys = rows.map((row) => toString(row.key));
      if (!input.prefix) {
        return keys;
      }
      return keys.filter((key) => key.startsWith(input.prefix!));
    },

    async listByWorkspace(
      workspaceId: string,
      options?: ListPluginRecordsByWorkspaceOptions,
    ): Promise<PluginRecordEntity[]> {
      let query = records().where((r) => r.workspaceId.eq(workspaceId));
      if (!options?.includeDeleted) {
        query = query.where((r) => r.deletedAt.isNull());
      }
      const rows = (await query.all()) ?? [];
      return rows.map(mapPluginRecordEntity);
    },

    async hardDeleteByWorkspace(workspaceId: string): Promise<number> {
      const result = await records()
        .where((r) => r.workspaceId.eq(workspaceId))
        .deleteAll();
      return toCount(result);
    },
  };
}
