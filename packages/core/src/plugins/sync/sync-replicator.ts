import type {
  SyncChangeEntity,
  SyncOutboxEntry,
  SyncPullResult,
  SyncPushItemResult,
  SyncPushMutationInput,
  SyncPushResult,
} from '../../domain/entities.js';
import type { OutboxPort } from '../../ports/outbox.port.js';
import type { CryptoPort } from '../../ports/crypto.port.js';
import type { UnitOfWork } from '../../ports/persistence.port.js';
import type { ClockPort } from '../../ports/runtime.port.js';
import type { SyncRepository } from '../../ports/sync.repository.js';
import { applySyncChangeToRepositories } from './sync-applier.js';

export interface SyncRemoteTransport {
  push(input: {
    workspaceId: string;
    deviceId: string;
    mutations: SyncPushMutationInput[];
  }): Promise<SyncPushResult>;
  pull(input: {
    workspaceId: string;
    deviceId: string;
    sinceSeq: number;
    limit?: number;
  }): Promise<SyncPullResult>;
}

export interface OutboundMutationTransformResult {
  readonly mutations: SyncPushMutationInput[];
  readonly prePushedCount: number;
  readonly prePushedConflicts?: ReadonlyMap<string, SyncPushItemResult>;
}

export interface SyncReplicatorDeps {
  readonly workspaceId: string;
  readonly deviceId: string;
  readonly userId: string;
  readonly outbox: OutboxPort;
  readonly unitOfWork: UnitOfWork;
  readonly syncRepo: SyncRepository;
  readonly remote: SyncRemoteTransport;
  readonly crypto?: CryptoPort;
  readonly clock?: ClockPort;
  readonly batchSize?: number;
  readonly transformOutboundMutations?: (
    mutations: readonly SyncPushMutationInput[],
    pushSubset: (subset: SyncPushMutationInput[]) => Promise<SyncPushResult>,
  ) => Promise<OutboundMutationTransformResult>;
  readonly transformInboundChanges?: (
    changes: readonly SyncChangeEntity[],
  ) => Promise<SyncChangeEntity[]>;
}

export interface SyncOnceResult {
  readonly pushedCount: number;
  readonly failedCount: number;
  readonly pulledCount: number;
  readonly appliedCount: number;
  readonly cursorSeq: number;
}

function expandOutboxEntry(entry: SyncOutboxEntry): SyncPushMutationInput[] {
  if (
    entry.entityType === 'boardElement' &&
    Array.isArray(entry.payload.elements)
  ) {
    const mutations: SyncPushMutationInput[] = [];
    for (const raw of entry.payload.elements) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        continue;
      }
      const el = raw as Record<string, unknown>;
      if (typeof el.id !== 'string' || el.id.length === 0) {
        continue;
      }
      mutations.push({
        mutationId: `${entry.id}:${el.id}`,
        entityType: 'boardElement',
        entityId: el.id,
        operation: el.isDeleted === true ? 'delete' : 'upsert',
        payload: el,
        clientUpdatedAt: entry.createdAt.toISOString(),
      });
    }
    return mutations;
  }

  return [
    {
      mutationId: entry.id,
      entityType: entry.entityType,
      entityId: entry.entityId,
      operation: entry.operation,
      payload: entry.payload,
      clientUpdatedAt: entry.createdAt.toISOString(),
    },
  ];
}

function inferResolvedOperation(
  item: SyncPushItemResult,
): 'upsert' | 'delete' {
  const payload = item.resolvedPayload;
  if (!payload) {
    return 'upsert';
  }
  if (item.entityType === 'boardElement' && payload.isDeleted === true) {
    return 'delete';
  }
  if (payload.deletedAt !== undefined && payload.deletedAt !== null) {
    return 'delete';
  }
  return 'upsert';
}

function entityKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function collectLatestConflicts(
  results: readonly SyncPushItemResult[],
): Map<string, SyncPushItemResult> {
  const latestByEntity = new Map<string, SyncPushItemResult>();
  for (const item of results) {
    if (item.status !== 'conflict_resolved' || !item.resolvedPayload) {
      continue;
    }
    const key = entityKey(item.entityType, item.entityId);
    const prev = latestByEntity.get(key);
    if (!prev || item.seq >= prev.seq) {
      latestByEntity.set(key, item);
    }
  }
  return latestByEntity;
}

export class SyncReplicator {
  constructor(private readonly deps: SyncReplicatorDeps) {}

  public async syncOnce(): Promise<SyncOnceResult> {
    const batchSize = this.deps.batchSize ?? 100;
    const now = this.deps.clock?.now() ?? new Date();
    const pushOutcome = await this.pushPending(batchSize, now);
    if (pushOutcome.failedCount > 0) {
      const cursor = await this.deps.syncRepo.getCursor(
        this.deps.workspaceId,
        this.deps.deviceId,
      );
      return {
        pushedCount: 0,
        failedCount: pushOutcome.failedCount,
        pulledCount: 0,
        appliedCount: 0,
        cursorSeq: cursor?.lastSeq ?? 0,
      };
    }

    const pullOutcome = await this.pullRemote(
      batchSize,
      now,
      pushOutcome.conflictsByEntity,
    );
    await this.reconcileResolvedConflicts(
      pushOutcome.conflictsByEntity,
      pullOutcome.maxPulledSeqByEntity,
    );
    return {
      pushedCount: pushOutcome.pushedCount,
      failedCount: 0,
      pulledCount: pullOutcome.pulledCount,
      appliedCount: pullOutcome.appliedCount,
      cursorSeq: pullOutcome.cursorSeq,
    };
  }

  private async pushPending(
    batchSize: number,
    now: Date,
  ): Promise<{
    pushedCount: number;
    failedCount: number;
    conflictsByEntity: Map<string, SyncPushItemResult>;
  }> {
    const pending = await this.deps.outbox.listPending(
      this.deps.workspaceId,
      batchSize,
    );
    if (pending.length === 0) {
      return {
        pushedCount: 0,
        failedCount: 0,
        conflictsByEntity: new Map(),
      };
    }

    const pendingIds = pending.map((entry) => entry.id);
    const mutations = pending.flatMap(expandOutboxEntry);
    if (mutations.length === 0) {
      await this.deps.outbox.markSynced(pendingIds, now);
      return {
        pushedCount: 0,
        failedCount: 0,
        conflictsByEntity: new Map(),
      };
    }

    try {
      const pushSubset = (subset: SyncPushMutationInput[]): Promise<SyncPushResult> =>
        this.deps.remote.push({
          workspaceId: this.deps.workspaceId,
          deviceId: this.deps.deviceId,
          mutations: subset,
        });

      let outboundMutations = mutations;
      let prePushedCount = 0;
      const mergedConflicts = new Map<string, SyncPushItemResult>();

      if (this.deps.transformOutboundMutations) {
        const transformed = await this.deps.transformOutboundMutations(
          mutations,
          pushSubset,
        );
        outboundMutations = transformed.mutations;
        prePushedCount = transformed.prePushedCount;
        if (transformed.prePushedConflicts) {
          for (const [key, item] of transformed.prePushedConflicts.entries()) {
            mergedConflicts.set(key, item);
          }
        }
      }

      if (outboundMutations.length > 0) {
        const result = await pushSubset(outboundMutations);
        for (const [key, item] of collectLatestConflicts(result.results).entries()) {
          const prev = mergedConflicts.get(key);
          if (!prev || item.seq >= prev.seq) {
            mergedConflicts.set(key, item);
          }
        }
      }

      await this.deps.outbox.markSynced(pendingIds, now);
      return {
        pushedCount: prePushedCount + outboundMutations.length,
        failedCount: 0,
        conflictsByEntity: mergedConflicts,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.deps.outbox.markFailed(pendingIds, message);
      return {
        pushedCount: 0,
        failedCount: pendingIds.length,
        conflictsByEntity: new Map(),
      };
    }
  }

  private async reconcileResolvedConflicts(
    conflictsByEntity: ReadonlyMap<string, SyncPushItemResult>,
    maxPulledSeqByEntity: ReadonlyMap<string, number>,
  ): Promise<void> {
    const toApply: SyncPushItemResult[] = [];
    for (const [key, item] of conflictsByEntity.entries()) {
      const newerPulledSeq = maxPulledSeqByEntity.get(key) ?? 0;
      if (newerPulledSeq > item.seq) {
        continue;
      }
      toApply.push(item);
    }
    if (toApply.length === 0) {
      return;
    }
    await this.deps.unitOfWork.run(async (tx) => {
      for (const item of toApply) {
        await applySyncChangeToRepositories(
          tx,
          this.deps.workspaceId,
          this.deps.userId,
          {
            entityType: item.entityType,
            entityId: item.entityId,
            operation: inferResolvedOperation(item),
            payload: item.resolvedPayload!,
          },
          { ensureMissingUsers: true, crypto: this.deps.crypto },
        );
      }
    });
  }

  private async pullRemote(
    batchSize: number,
    now: Date,
    conflictsByEntity: ReadonlyMap<string, SyncPushItemResult>,
  ): Promise<{
    pulledCount: number;
    appliedCount: number;
    cursorSeq: number;
    maxPulledSeqByEntity: Map<string, number>;
  }> {
    const initialCursor = await this.deps.syncRepo.getCursor(
      this.deps.workspaceId,
      this.deps.deviceId,
    );
    let sinceSeq = initialCursor?.lastSeq ?? 0;
    let pulledCount = 0;
    let appliedCount = 0;
    const maxPulledSeqByEntity = new Map<string, number>();

    while (true) {
      const page = await this.deps.remote.pull({
        workspaceId: this.deps.workspaceId,
        deviceId: this.deps.deviceId,
        sinceSeq,
        limit: batchSize,
      });

      const appliedInPage = await this.applyPulledPage(
        page,
        now,
        conflictsByEntity,
        maxPulledSeqByEntity,
      );
      pulledCount += page.changes.length;
      appliedCount += appliedInPage;
      sinceSeq = page.nextSeq;

      if (!page.hasMore || page.changes.length === 0) {
        break;
      }
    }

    return { pulledCount, appliedCount, cursorSeq: sinceSeq, maxPulledSeqByEntity };
  }

  private async applyPulledPage(
    page: SyncPullResult,
    now: Date,
    conflictsByEntity: ReadonlyMap<string, SyncPushItemResult>,
    maxPulledSeqByEntity: Map<string, number>,
  ): Promise<number> {
    const applicableChanges = page.changes.filter((change) => {
      if (change.deviceId === this.deps.deviceId) {
        return false;
      }
      const key = entityKey(change.entityType, change.entityId);
      const resolvedSeq = conflictsByEntity.get(key)?.seq;
      if (resolvedSeq !== undefined && change.seq <= resolvedSeq) {
        return false;
      }
      return true;
    });

    const transformedChanges =
      this.deps.transformInboundChanges && applicableChanges.length > 0
        ? await this.deps.transformInboundChanges(applicableChanges)
        : applicableChanges;

    let applied = 0;
    await this.deps.unitOfWork.run(async (tx) => {
      for (const change of transformedChanges) {
        const key = entityKey(change.entityType, change.entityId);
        const ok = await applySyncChangeToRepositories(
          tx,
          this.deps.workspaceId,
          change.actorId,
          change,
          { ensureMissingUsers: true, crypto: this.deps.crypto },
        );
        if (ok) {
          applied += 1;
          const prev = maxPulledSeqByEntity.get(key) ?? 0;
          if (change.seq > prev) {
            maxPulledSeqByEntity.set(key, change.seq);
          }
        }
      }
      await tx.sync.upsertCursor({
        workspaceId: this.deps.workspaceId,
        deviceId: this.deps.deviceId,
        userId: this.deps.userId,
        lastSeq: page.nextSeq,
        lastPulledAt: now,
      });
    });
    return applied;
  }
}
