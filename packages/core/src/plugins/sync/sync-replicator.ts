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
import {
  applySyncChangeToRepositories,
  createSyncApplyContext,
} from './sync-applier.js';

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
  readonly maxMutationsPerPush?: number;
  readonly onPushProgress?: (progress: {
    readonly pushedCount: number;
    readonly remainingInBatch: number;
  }) => void;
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
  readonly appliedEntityTypes: readonly string[];
  readonly cursorSeq: number;
  readonly errorMessage?: string;
}

const DEFAULT_MAX_MUTATIONS_PER_PUSH = 40;

const TRANSIENT_ERROR_PATTERNS = [
  'timeout',
  'http transport error',
  'load failed',
  'failed to fetch',
  'networkerror',
  'network down',
  'econnrefused',
  'econnreset',
  'etimedout',
  'enotfound',
  'aborted',
  'http 401',
  'http 403',
  'http 408',
  'http 429',
  'http 500',
  'http 502',
  'http 503',
  'http 504',
] as const;

export function isTransientSyncError(error: unknown): boolean {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return TRANSIENT_ERROR_PATTERNS.some((pattern) => message.includes(pattern));
}

export interface CompactedOutboxChunk {
  readonly entryIds: string[];
  readonly mutations: SyncPushMutationInput[];
}

export interface CompactedOutboxPlan {
  readonly emptyEntryIds: string[];
  readonly chunks: CompactedOutboxChunk[];
}

function isPartialDocumentDiffMutation(mutation: SyncPushMutationInput): boolean {
  return (
    mutation.entityType === 'document' &&
    mutation.operation !== 'delete' &&
    Array.isArray(mutation.payload.changes) &&
    mutation.payload.content === undefined
  );
}

/**
 * Deduplicates expanded pending outbox mutations per `(entityType, entityId)`
 * keeping the newest state (while preserving partial `document` block diffs),
 * and binds superseded entry IDs to the chunk that pushes their winning mutation.
 */
export function compactOutboxEntries(
  entries: readonly SyncOutboxEntry[],
  maxMutationsPerPush: number,
): CompactedOutboxPlan {
  const emptyEntryIds: string[] = [];
  const expandedItems: Array<{
    readonly mutation: SyncPushMutationInput;
    readonly entryId: string;
    readonly entityKey: string;
    readonly keepAlways: boolean;
  }> = [];

  for (const entry of entries) {
    const mutations = expandOutboxEntry(entry);
    if (mutations.length === 0) {
      emptyEntryIds.push(entry.id);
      continue;
    }
    for (const mutation of mutations) {
      expandedItems.push({
        mutation,
        entryId: entry.id,
        entityKey: entityKey(mutation.entityType, mutation.entityId),
        keepAlways: isPartialDocumentDiffMutation(mutation),
      });
    }
  }

  const winningIndexByEntity = new Map<string, number>();
  const supersededByWinner = new Map<number, Set<string>>();
  for (let i = 0; i < expandedItems.length; i += 1) {
    const item = expandedItems[i]!;
    if (item.keepAlways) continue;
    const prevIdx = winningIndexByEntity.get(item.entityKey);
    if (prevIdx !== undefined) {
      const winnerSet = supersededByWinner.get(i) ?? new Set<string>();
      const prevSet = supersededByWinner.get(prevIdx);
      if (prevSet) {
        for (const id of prevSet) winnerSet.add(id);
        supersededByWinner.delete(prevIdx);
      }
      winnerSet.add(expandedItems[prevIdx]!.entryId);
      supersededByWinner.set(i, winnerSet);
    }
    winningIndexByEntity.set(item.entityKey, i);
  }

  const chunks: CompactedOutboxChunk[] = [];
  const ownedCountByEntry = new Map<string, number>();
  const winningRecords: Array<{
    readonly mutation: SyncPushMutationInput;
    readonly entryIds: string[];
  }> = [];

  for (let i = 0; i < expandedItems.length; i += 1) {
    const item = expandedItems[i]!;
    if (!item.keepAlways && winningIndexByEntity.get(item.entityKey) !== i) {
      continue;
    }
    const ids = new Set<string>([item.entryId]);
    const superseded = supersededByWinner.get(i);
    if (superseded) {
      for (const id of superseded) ids.add(id);
    }
    const entryIds = Array.from(ids);
    winningRecords.push({ mutation: item.mutation, entryIds });
    for (const id of entryIds) {
      ownedCountByEntry.set(id, (ownedCountByEntry.get(id) ?? 0) + 1);
    }
  }

  // Group winning mutations into chunks capped at maxMutationsPerPush,
  // marking an entry synced only in the LAST chunk that carries its mutations.
  const seenCountByEntry = new Map<string, number>();
  let currentMutations: SyncPushMutationInput[] = [];
  let currentEntryIds = new Set<string>();

  for (const record of winningRecords) {
    if (currentMutations.length >= maxMutationsPerPush) {
      chunks.push({
        entryIds: Array.from(currentEntryIds),
        mutations: currentMutations,
      });
      currentMutations = [];
      currentEntryIds = new Set<string>();
    }
    currentMutations.push(record.mutation);
    for (const id of record.entryIds) {
      const nextSeen = (seenCountByEntry.get(id) ?? 0) + 1;
      seenCountByEntry.set(id, nextSeen);
      if (nextSeen === ownedCountByEntry.get(id)) {
        currentEntryIds.add(id);
      }
    }
  }
  if (currentMutations.length > 0 || currentEntryIds.size > 0) {
    chunks.push({
      entryIds: Array.from(currentEntryIds),
      mutations: currentMutations,
    });
  }

  return { emptyEntryIds, chunks };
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
        pushedCount: pushOutcome.pushedCount,
        failedCount: pushOutcome.failedCount,
        pulledCount: 0,
        appliedCount: 0,
        appliedEntityTypes: [],
        cursorSeq: cursor?.lastSeq ?? 0,
        ...(pushOutcome.errorMessage !== undefined
          ? { errorMessage: pushOutcome.errorMessage }
          : {}),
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
      appliedEntityTypes: Array.from(pullOutcome.appliedEntityTypes),
      cursorSeq: pullOutcome.cursorSeq,
    };
  }

  private async pushSingleSlice(
    mutations: SyncPushMutationInput[],
    pushSubset: (subset: SyncPushMutationInput[]) => Promise<SyncPushResult>,
    mergedConflicts: Map<string, SyncPushItemResult>,
  ): Promise<number> {
    let outboundMutations = mutations;
    let prePushedCount = 0;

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

    return prePushedCount + outboundMutations.length;
  }

  private async pushPending(
    batchSize: number,
    now: Date,
  ): Promise<{
    pushedCount: number;
    failedCount: number;
    errorMessage?: string;
    conflictsByEntity: Map<string, SyncPushItemResult>;
  }> {
    const maxMutationsPerPush = Math.max(
      1,
      this.deps.maxMutationsPerPush ?? DEFAULT_MAX_MUTATIONS_PER_PUSH,
    );
    const pushSubset = (subset: SyncPushMutationInput[]): Promise<SyncPushResult> =>
      this.deps.remote.push({
        workspaceId: this.deps.workspaceId,
        deviceId: this.deps.deviceId,
        mutations: subset,
      });

    const processedEntryIds = new Set<string>();
    const mergedConflicts = new Map<string, SyncPushItemResult>();
    let totalPushedCount = 0;

    while (true) {
      const pending = await this.deps.outbox.listPending(
        this.deps.workspaceId,
        batchSize,
      );
      if (pending.length === 0) {
        break;
      }

      const freshEntries = pending.filter((entry) => !processedEntryIds.has(entry.id));
      if (freshEntries.length === 0) {
        break;
      }
      for (const entry of freshEntries) {
        processedEntryIds.add(entry.id);
      }

      const plan = compactOutboxEntries(freshEntries, maxMutationsPerPush);
      if (plan.emptyEntryIds.length > 0) {
        await this.deps.outbox.markSynced(plan.emptyEntryIds, now);
      }

      const chunks = plan.chunks;
      let remainingEntriesCount = chunks.reduce(
        (sum, chunk) => sum + chunk.entryIds.length,
        0,
      );
      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
        const chunk = chunks[chunkIndex]!;
        const chunkIds = chunk.entryIds;

        if (chunk.mutations.length === 0) {
          if (chunkIds.length > 0) {
            await this.deps.outbox.markSynced(chunkIds, now);
            remainingEntriesCount = Math.max(0, remainingEntriesCount - chunkIds.length);
          }
          continue;
        }

        try {
          totalPushedCount += await this.pushSingleSlice(
            chunk.mutations,
            pushSubset,
            mergedConflicts,
          );

          if (chunkIds.length > 0) {
            await this.deps.outbox.markSynced(chunkIds, now);
            remainingEntriesCount = Math.max(0, remainingEntriesCount - chunkIds.length);
          }
          this.deps.onPushProgress?.({
            pushedCount: totalPushedCount,
            remainingInBatch: remainingEntriesCount,
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (!isTransientSyncError(error) && chunkIds.length > 0) {
            await this.deps.outbox.markFailed(chunkIds, message);
          }
          const failedEntryIds = new Set<string>();
          for (let j = chunkIndex; j < chunks.length; j += 1) {
            for (const id of chunks[j]!.entryIds) {
              failedEntryIds.add(id);
            }
          }
          return {
            pushedCount: totalPushedCount,
            failedCount: Math.max(failedEntryIds.size, 1),
            errorMessage: message,
            conflictsByEntity: mergedConflicts,
          };
        }
      }

      if (pending.length < batchSize) {
        break;
      }
    }

    return {
      pushedCount: totalPushedCount,
      failedCount: 0,
      conflictsByEntity: mergedConflicts,
    };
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
    appliedEntityTypes: Set<string>;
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
    const appliedEntityTypes = new Set<string>();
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
        appliedEntityTypes,
      );
      pulledCount += page.changes.length;
      appliedCount += appliedInPage;
      sinceSeq = page.nextSeq;

      if (!page.hasMore || page.changes.length === 0) {
        break;
      }
    }

    return {
      pulledCount,
      appliedCount,
      appliedEntityTypes,
      cursorSeq: sinceSeq,
      maxPulledSeqByEntity,
    };
  }

  private async applyPulledPage(
    page: SyncPullResult,
    now: Date,
    conflictsByEntity: ReadonlyMap<string, SyncPushItemResult>,
    maxPulledSeqByEntity: Map<string, number>,
    appliedEntityTypes: Set<string>,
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
      const applyCache = createSyncApplyContext();
      for (const change of transformedChanges) {
        const key = entityKey(change.entityType, change.entityId);
        const ok = await applySyncChangeToRepositories(
          tx,
          this.deps.workspaceId,
          change.actorId,
          change,
          { ensureMissingUsers: true, crypto: this.deps.crypto, cache: applyCache },
        );
        if (ok) {
          applied += 1;
          appliedEntityTypes.add(change.entityType);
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
