import type { SyncOutboxEntry } from '@logyx/core/domain';
import type {
  ClockPort,
  IdGeneratorPort,
  OutboxAppendInput,
  OutboxPort,
} from '@logyx/core/ports';
import { createId } from '@paralleldrive/cuid2';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import { mapOutboxDoc, sessionOptions, type SyncOutboxDoc } from './types.js';

const defaultIds: IdGeneratorPort = {
  cuid: () => createId(),
  uuid: () => globalThis.crypto.randomUUID(),
};

export class MongoOutboxAdapter implements OutboxPort {
  constructor(
    private readonly db: Db,
    private readonly clock: ClockPort = { now: () => new Date() },
    private readonly ids: IdGeneratorPort = defaultIds,
    private readonly session?: ClientSession,
  ) {}

  private collection() {
    return this.db.collection<SyncOutboxDoc>(MONGO_COLLECTIONS.syncOutbox);
  }

  public async append(entry: OutboxAppendInput): Promise<SyncOutboxEntry> {
    const doc: SyncOutboxDoc = {
      _id: this.ids.cuid(),
      workspaceId: entry.workspaceId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      operation: entry.operation,
      payload: entry.payload,
      status: 'pending',
      createdAt: this.clock.now(),
      syncedAt: null,
      error: null,
    };
    await this.collection().insertOne(doc, sessionOptions(this.session));
    return mapOutboxDoc(doc);
  }

  public async listPending(
    workspaceId: string,
    limit = 100,
  ): Promise<SyncOutboxEntry[]> {
    const docs = await this.collection()
      .find({ workspaceId, status: 'pending' }, sessionOptions(this.session))
      .sort({ createdAt: 1 })
      .limit(limit)
      .toArray();
    return docs.map(mapOutboxDoc);
  }

  public async markSynced(ids: string[], syncedAt?: Date): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.collection().updateMany(
      { _id: { $in: ids } },
      { $set: { status: 'synced', syncedAt: syncedAt ?? this.clock.now() } },
      sessionOptions(this.session),
    );
  }

  public async markFailed(ids: string[], error: string): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.collection().updateMany(
      { _id: { $in: ids } },
      { $set: { status: 'failed', error } },
      sessionOptions(this.session),
    );
  }

  public async countPending(workspaceId: string): Promise<number> {
    return this.collection().countDocuments(
      { workspaceId, status: 'pending' },
      sessionOptions(this.session),
    );
  }
}
