import type {
  ClockPort,
  PluginStoragePort,
  PluginStorageScope,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import { escapeRegex, sessionOptions, type PluginRecordDoc } from './types.js';

export class MongoPluginStorageAdapter implements PluginStoragePort {
  constructor(
    private readonly db: Db,
    private readonly clock: ClockPort = { now: () => new Date() },
    private readonly session?: ClientSession,
  ) {}

  private collection() {
    return this.db.collection<PluginRecordDoc>(MONGO_COLLECTIONS.pluginRecords);
  }

  public async get<T = unknown>(
    scope: PluginStorageScope,
    key: string,
  ): Promise<T | null> {
    const doc = await this.collection().findOne(
      {
        workspaceId: scope.workspaceId,
        pluginId: scope.pluginId,
        namespace: scope.namespace,
        key,
      },
      sessionOptions(this.session),
    );
    if (!doc || doc.value === undefined) {
      return null;
    }
    return doc.value as T;
  }

  public async set<T = unknown>(
    scope: PluginStorageScope,
    key: string,
    value: T,
  ): Promise<void> {
    await this.collection().updateOne(
      {
        workspaceId: scope.workspaceId,
        pluginId: scope.pluginId,
        namespace: scope.namespace,
        key,
      },
      {
        $set: {
          value,
          updatedAt: this.clock.now(),
        },
      },
      { upsert: true, ...sessionOptions(this.session) },
    );
  }

  public async delete(scope: PluginStorageScope, key: string): Promise<void> {
    await this.collection().deleteOne(
      {
        workspaceId: scope.workspaceId,
        pluginId: scope.pluginId,
        namespace: scope.namespace,
        key,
      },
      sessionOptions(this.session),
    );
  }

  public async list(
    scope: PluginStorageScope,
    prefix?: string,
  ): Promise<string[]> {
    const filter: Filter<PluginRecordDoc> = {
      workspaceId: scope.workspaceId,
      pluginId: scope.pluginId,
      namespace: scope.namespace,
    };
    if (prefix) {
      filter.key = { $regex: `^${escapeRegex(prefix)}` };
    }
    const docs = await this.collection()
      .find(filter, { projection: { key: 1, _id: 0 }, ...sessionOptions(this.session) })
      .sort({ key: 1 })
      .toArray();
    return docs.map((doc) => doc.key);
  }
}
