import {
  SyncReplicator,
  importWorkspaceSnapshotToRepositories,
  type ClockPort,
  type CryptoPort,
  type OutboxPort,
  type SyncOnceResult,
  type SyncRemoteTransport,
  type SyncRepository,
  type SyncStatusResult,
  type UnitOfWork,
  type WorkspaceClaimResult,
  type WorkspaceClaimSnapshot,
} from '@logyx/core';
import type { DesktopBlobSyncBridge } from './desktop-blob-sync.js';
import { rewriteUrlsInValue } from './desktop-blob-sync.js';
import type {
  ClaimLocalWorkspaceParams,
  GetRemoteUploadUrlInput,
  RemoteSignedUploadResult,
} from './graphql-sync.transport.js';

export type DesktopSyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

export interface DesktopSyncProgress {
  readonly pushedCount: number;
  readonly remainingInBatch: number;
}

export interface DesktopSyncState {
  readonly status: DesktopSyncStatus;
  readonly online: boolean;
  readonly running: boolean;
  readonly consecutiveFailures: number;
  readonly nextRetryAt: Date | null;
  readonly lastSyncedAt: Date | null;
  readonly lastError: string | null;
  readonly lastResult: SyncOnceResult | null;
  readonly syncProgress?: DesktopSyncProgress | null;
}

export interface SyncTransportWithClaim extends SyncRemoteTransport {
  claimLocalWorkspace(
    input: ClaimLocalWorkspaceParams,
  ): Promise<WorkspaceClaimResult>;
  exportWorkspaceSnapshot?(
    workspaceId: string,
  ): Promise<WorkspaceClaimSnapshot>;
  getUploadUrl?(
    input: GetRemoteUploadUrlInput,
  ): Promise<RemoteSignedUploadResult>;
  syncStatus?(input: {
    workspaceId: string;
    deviceId: string;
  }): Promise<SyncStatusResult>;
}

export interface ConnectivityEventTarget {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface DesktopSyncControllerOptions {
  readonly workspaceId: string;
  readonly deviceId: string;
  readonly userId: string;
  readonly outbox: OutboxPort;
  readonly unitOfWork: UnitOfWork;
  readonly syncRepo: SyncRepository;
  readonly remote: SyncTransportWithClaim;
  readonly exportSnapshot: () => Promise<WorkspaceClaimSnapshot>;
  readonly crypto?: CryptoPort;
  readonly clock?: ClockPort;
  readonly blobSync?: DesktopBlobSyncBridge;
  readonly beforeSyncCycle?: () => Promise<void>;
  readonly onAfterSyncApplied?: (
    appliedEntityTypes?: readonly string[],
  ) => Promise<void> | void;
  readonly batchSize?: number;
  readonly pollIntervalMs?: number;
  readonly baseBackoffMs?: number;
  readonly maxBackoffMs?: number;
  readonly isOnline?: () => boolean;
  readonly eventTarget?: ConnectivityEventTarget | null;
}

export interface ClaimWorkspaceRequest {
  readonly cloudWorkspaceId: string;
  readonly localWorkspaceId?: string;
  readonly localUserId?: string;
}

const DEFAULT_POLL_INTERVAL_MS = 30_000;
const DEFAULT_BASE_BACKOFF_MS = 1_000;
const DEFAULT_MAX_BACKOFF_MS = 60_000;

export function computeBackoffDelayMs(
  consecutiveFailures: number,
  baseBackoffMs: number,
  maxBackoffMs: number,
): number {
  if (consecutiveFailures <= 0) {
    return 0;
  }
  const exponent = Math.min(consecutiveFailures - 1, 20);
  return Math.min(maxBackoffMs, baseBackoffMs * 2 ** exponent);
}

function defaultIsOnline(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine !== false;
}

function defaultEventTarget(): ConnectivityEventTarget | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function buildTargetRemote(
  remote: SyncTransportWithClaim,
  localWorkspaceId: string,
  targetWorkspaceId: string,
): SyncRemoteTransport {
  if (targetWorkspaceId === localWorkspaceId) {
    return remote;
  }
  return {
    push: (input) =>
      remote.push({ ...input, workspaceId: targetWorkspaceId }),
    pull: (input) =>
      remote.pull({ ...input, workspaceId: targetWorkspaceId }),
  };
}

export function isUntouchedDefaultSnapshot(
  snapshot: WorkspaceClaimSnapshot,
  defaultProjectId: string,
  defaultFolderId: string,
): boolean {
  const projects = snapshot.projects ?? [];
  const folders = snapshot.folders ?? [];
  const hasContent =
    (snapshot.documents?.length ?? 0) > 0 ||
    (snapshot.uploads?.length ?? 0) > 0 ||
    (snapshot.bookmarks?.length ?? 0) > 0 ||
    (snapshot.thoughtBubbles?.length ?? 0) > 0 ||
    (snapshot.fokeras?.length ?? 0) > 0 ||
    (snapshot.boardElements?.length ?? 0) > 0 ||
    (snapshot.kanbanTickets?.length ?? 0) > 0 ||
    (snapshot.pluginRecords ?? []).some(
      (record) => record.pluginId !== 'desktop.runtime',
    );
  if (hasContent) {
    return false;
  }
  const onlyDefaultProject =
    projects.length === 0 ||
    (projects.length === 1 &&
      projects[0]?.id === defaultProjectId &&
      projects[0]?.name === 'Desktop Project');
  const onlyDefaultFolder =
    folders.length === 0 ||
    (folders.length === 1 &&
      folders[0]?.id === defaultFolderId &&
      folders[0]?.name === 'General');
  return onlyDefaultProject && onlyDefaultFolder;
}

export class DesktopSyncController {
  private readonly clock: ClockPort;
  private readonly pollIntervalMs: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly isOnlineFn: () => boolean;
  private readonly eventTarget: ConnectivityEventTarget | null;
  private readonly listeners = new Set<(state: DesktopSyncState) => void>();

  private remote: SyncTransportWithClaim;
  private targetWorkspaceId: string;
  private replicator: SyncReplicator;
  private state: DesktopSyncState;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private inflightSync: Promise<SyncOnceResult> | null = null;
  private pendingPushSoon = false;
  private pushSoonDelayMs = 800;
  private pendingPullSoon = false;
  private pullSoonDelayMs = 150;
  private cleanupConnectivity: (() => void) | null = null;

  constructor(private readonly options: DesktopSyncControllerOptions) {
    this.clock = options.clock ?? { now: () => new Date() };
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.baseBackoffMs = options.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;
    this.maxBackoffMs = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
    this.isOnlineFn = options.isOnline ?? defaultIsOnline;
    this.eventTarget =
      options.eventTarget === undefined
        ? defaultEventTarget()
        : options.eventTarget;
    this.remote = options.remote;
    this.targetWorkspaceId = options.workspaceId;
    this.replicator = this.createReplicator();
    const online = this.isOnlineFn();
    this.state = {
      status: online ? 'idle' : 'offline',
      online,
      running: false,
      consecutiveFailures: 0,
      nextRetryAt: null,
      lastSyncedAt: null,
      lastError: null,
      lastResult: null,
      syncProgress: null,
    };
  }

  public getState(): DesktopSyncState {
    return this.state;
  }

  public subscribe(listener: (state: DesktopSyncState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public start(): void {
    if (this.state.running) {
      return;
    }
    const online = this.isOnlineFn();
    this.setState({
      ...this.state,
      running: true,
      online,
      status: online ? this.state.status : 'offline',
    });

    if (this.eventTarget) {
      const target = this.eventTarget;
      const handleOnline = (): void => {
        this.setState({
          ...this.state,
          online: true,
          status: 'idle',
          nextRetryAt: null,
        });
        void this.syncNow();
      };
      const handleOffline = (): void => {
        this.clearTimer();
        this.setState({
          ...this.state,
          online: false,
          status: 'offline',
          nextRetryAt: null,
        });
      };
      target.addEventListener('online', handleOnline);
      target.addEventListener('offline', handleOffline);
      this.cleanupConnectivity = () => {
        target.removeEventListener('online', handleOnline);
        target.removeEventListener('offline', handleOffline);
      };
    }

    this.scheduleNext(this.pollIntervalMs);
  }

  public stop(): void {
    this.clearTimer();
    this.pendingPushSoon = false;
    this.pendingPullSoon = false;
    this.cleanupConnectivity?.();
    this.cleanupConnectivity = null;
    if (this.state.running) {
      this.setState({
        ...this.state,
        running: false,
        nextRetryAt: null,
        syncProgress: null,
      });
    }
  }

  public schedulePushSoon(delayMs = 800): void {
    if (!this.state.running || !this.isOnlineFn()) {
      return;
    }
    const clampedDelay = Math.max(0, Math.min(delayMs, this.pollIntervalMs));
    this.pushSoonDelayMs = clampedDelay;
    if (this.inflightSync) {
      this.pendingPushSoon = true;
      return;
    }
    this.scheduleNext(clampedDelay);
  }

  public schedulePullSoon(delayMs = 150): void {
    if (!this.state.running || !this.isOnlineFn()) {
      return;
    }
    const clampedDelay = Math.max(0, Math.min(delayMs, this.pollIntervalMs));
    this.pullSoonDelayMs = clampedDelay;
    if (this.inflightSync) {
      this.pendingPullSoon = true;
      return;
    }
    this.scheduleNext(clampedDelay);
  }

  public setRemote(remote: SyncTransportWithClaim): void {
    this.remote = remote;
    this.replicator = this.createReplicator();
  }

  public setWorkspaceTarget(workspaceId: string): void {
    const normalized = workspaceId.trim();
    if (!normalized) {
      throw new Error('Sync workspace target ID must be non-empty');
    }
    this.targetWorkspaceId = normalized;
    this.replicator = this.createReplicator();
  }

  public resetToIdle(): void {
    this.stop();
    this.setState({
      ...this.state,
      status: 'idle',
      online: this.isOnlineFn(),
      running: false,
      consecutiveFailures: 0,
      nextRetryAt: null,
      lastError: null,
    });
  }

  public async syncNow(): Promise<SyncOnceResult> {
    if (this.inflightSync) {
      return this.inflightSync;
    }
    if (!this.isOnlineFn()) {
      this.setState({
        ...this.state,
        online: false,
        status: 'offline',
        nextRetryAt: null,
      });
      throw new Error('Cannot sync while offline');
    }

    this.clearTimer();
    this.setState({
      ...this.state,
      online: true,
      status: 'syncing',
      lastError: null,
      nextRetryAt: null,
    });

    const task = this.runSyncCycle().finally(() => {
      this.inflightSync = null;
    });
    this.inflightSync = task;
    return task;
  }

  public async claimWorkspace(
    request: ClaimWorkspaceRequest,
  ): Promise<WorkspaceClaimResult> {
    const rawSnapshot = await this.options.exportSnapshot();
    const snapshot = this.options.blobSync
      ? await this.options.blobSync.prepareSnapshotForClaim(
          rawSnapshot,
          request.cloudWorkspaceId,
        )
      : rawSnapshot;
    return this.remote.claimLocalWorkspace({
      localWorkspaceId: request.localWorkspaceId ?? this.options.workspaceId,
      cloudWorkspaceId: request.cloudWorkspaceId,
      localUserId: request.localUserId ?? this.options.userId,
      deviceId: this.options.deviceId,
      snapshot,
    });
  }

  public async importRemoteWorkspaceSnapshot(
    cloudWorkspaceId: string,
  ): Promise<{
    importedCount: number;
    supported: boolean;
    failedDownloads: number;
  }> {
    if (!this.remote.exportWorkspaceSnapshot) {
      return { importedCount: 0, supported: false, failedDownloads: 0 };
    }
    const rawSnapshot = await this.remote.exportWorkspaceSnapshot(cloudWorkspaceId);
    const supported = Array.isArray(rawSnapshot.uploads);
    const prepared = this.options.blobSync
      ? await this.options.blobSync.prepareSnapshotForLocalImport(rawSnapshot)
      : {
          snapshot: rawSnapshot,
          remoteToLocal: new Map<string, string>(),
          failedDownloads: 0,
        };
    const importedCount = await this.options.unitOfWork.run((tx) =>
      importWorkspaceSnapshotToRepositories(
        tx,
        this.options.workspaceId,
        this.options.userId,
        prepared.snapshot,
        {
          ensureMissingUsers: true,
          crypto: this.options.crypto,
        },
      ),
    );
    if (this.remote.syncStatus) {
      try {
        const remoteStatus = await this.remote.syncStatus({
          workspaceId: cloudWorkspaceId,
          deviceId: this.options.deviceId,
        });
        if (remoteStatus.latestServerSeq > 0) {
          const existingCursor = await this.options.syncRepo.getCursor(
            this.options.workspaceId,
            this.options.deviceId,
          );
          const nextSeq = Math.max(
            existingCursor?.lastSeq ?? 0,
            remoteStatus.latestServerSeq,
          );
          await this.options.syncRepo.upsertCursor({
            workspaceId: this.options.workspaceId,
            deviceId: this.options.deviceId,
            userId: this.options.userId,
            lastSeq: nextSeq,
            lastPulledAt: this.clock.now(),
          });
        }
      } catch {
        // Leave cursor unchanged; the next incremental pull will catch up.
      }
    }
    if (importedCount > 0) {
      await this.notifyAfterSyncApplied();
    }
    return {
      importedCount,
      supported,
      failedDownloads: prepared.failedDownloads,
    };
  }

  public async backfillRemoteUploads(
    cloudWorkspaceId: string,
  ): Promise<{
    supported: boolean;
    importedCount: number;
    rewrittenDocs: number;
    failedDownloads: number;
  }> {
    if (!this.remote.exportWorkspaceSnapshot) {
      return {
        supported: false,
        importedCount: 0,
        rewrittenDocs: 0,
        failedDownloads: 0,
      };
    }
    const rawSnapshot = await this.remote.exportWorkspaceSnapshot(cloudWorkspaceId);
    if (!Array.isArray(rawSnapshot.uploads)) {
      return {
        supported: false,
        importedCount: 0,
        rewrittenDocs: 0,
        failedDownloads: 0,
      };
    }
    const prepared = this.options.blobSync
      ? await this.options.blobSync.prepareSnapshotForLocalImport(rawSnapshot)
      : {
          snapshot: rawSnapshot,
          remoteToLocal: new Map<string, string>(),
          failedDownloads: 0,
        };

    let rewrittenDocs = 0;
    const importedCount = await this.options.unitOfWork.run(async (tx) => {
      const count = await importWorkspaceSnapshotToRepositories(
        tx,
        this.options.workspaceId,
        this.options.userId,
        {
          uploads: prepared.snapshot.uploads,
          ticketAttachments: prepared.snapshot.ticketAttachments,
        },
        {
          ensureMissingUsers: true,
          crypto: this.options.crypto,
        },
      );

      if (prepared.remoteToLocal.size > 0 && this.options.crypto) {
        const docs = await tx.documents.list({
          workspaceId: this.options.workspaceId,
          includeContent: true,
        });
        for (const doc of docs) {
          const decryptedContent =
            doc.content !== undefined && doc.content !== null
              ? await this.options.crypto.decryptJson(
                  'org',
                  this.options.workspaceId,
                  'Document.content',
                  doc.content,
                )
              : doc.content;
          const decryptedRaw =
            typeof doc.rawContent === 'string' && doc.rawContent.length > 0
              ? await this.options.crypto.decryptText(
                  'org',
                  this.options.workspaceId,
                  'Document.rawContent',
                  doc.rawContent,
                )
              : doc.rawContent;
          const nextContent = rewriteUrlsInValue(
            decryptedContent,
            prepared.remoteToLocal,
          );
          const nextRaw = rewriteUrlsInValue(
            decryptedRaw,
            prepared.remoteToLocal,
          );
          if (nextContent !== decryptedContent || nextRaw !== decryptedRaw) {
            const patch: { content?: unknown; rawContent?: string | null } = {};
            if (nextContent !== decryptedContent) {
              patch.content =
                nextContent !== undefined && nextContent !== null
                  ? await this.options.crypto.encryptJson(
                      'org',
                      this.options.workspaceId,
                      'Document.content',
                      nextContent,
                    )
                  : nextContent;
            }
            if (nextRaw !== decryptedRaw) {
              patch.rawContent =
                typeof nextRaw === 'string' && nextRaw.length > 0
                  ? await this.options.crypto.encryptText(
                      'org',
                      this.options.workspaceId,
                      'Document.rawContent',
                      nextRaw,
                    )
                  : nextRaw;
            }
            await tx.documents.update(doc.id, patch);
            rewrittenDocs += 1;
          }
        }
      }
      return count;
    });

    if (importedCount > 0 || rewrittenDocs > 0) {
      await this.notifyAfterSyncApplied();
    }
    return {
      supported: true,
      importedCount,
      rewrittenDocs,
      failedDownloads: prepared.failedDownloads,
    };
  }

  public dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private createReplicator(): SyncReplicator {
    const blobSync = this.options.blobSync;
    const targetWorkspaceId = this.targetWorkspaceId;
    return new SyncReplicator({
      workspaceId: this.options.workspaceId,
      deviceId: this.options.deviceId,
      userId: this.options.userId,
      outbox: this.options.outbox,
      unitOfWork: this.options.unitOfWork,
      syncRepo: this.options.syncRepo,
      remote: buildTargetRemote(
        this.remote,
        this.options.workspaceId,
        targetWorkspaceId,
      ),
      crypto: this.options.crypto,
      clock: this.clock,
      batchSize: this.options.batchSize,
      onPushProgress: (progress) => {
        this.setState({
          ...this.state,
          syncProgress: progress,
        });
      },
      ...(blobSync
        ? {
            transformOutboundMutations: (mutations, pushSubset) =>
              blobSync.prepareOutboundMutations(
                mutations,
                pushSubset,
                targetWorkspaceId,
              ),
            transformInboundChanges: (changes) =>
              blobSync.prepareInboundChanges(changes),
          }
        : {}),
    });
  }

  private async runSyncCycle(): Promise<SyncOnceResult> {
    try {
      await this.options.beforeSyncCycle?.();
      const result = await this.replicator.syncOnce();
      if (result.failedCount > 0) {
        return this.recordFailure(
          new Error(
            result.errorMessage ??
              `Failed to push ${result.failedCount} outbox mutations`,
          ),
          result,
        );
      }
      this.setState({
        ...this.state,
        status: 'idle',
        online: true,
        consecutiveFailures: 0,
        nextRetryAt: null,
        lastSyncedAt: this.clock.now(),
        lastError: null,
        lastResult: result,
        syncProgress: null,
      });
      if (result.appliedCount > 0) {
        await this.notifyAfterSyncApplied(result.appliedEntityTypes);
      }
      if (this.pendingPullSoon) {
        this.pendingPullSoon = false;
        const delay = this.pendingPushSoon
          ? Math.min(this.pullSoonDelayMs, this.pushSoonDelayMs)
          : this.pullSoonDelayMs;
        this.pendingPushSoon = false;
        this.scheduleNext(delay);
      } else if (this.pendingPushSoon) {
        this.pendingPushSoon = false;
        this.scheduleNext(this.pushSoonDelayMs);
      } else {
        this.scheduleNext(this.pollIntervalMs);
      }
      return result;
    } catch (error) {
      return this.recordFailure(error, null, true);
    }
  }

  private async notifyAfterSyncApplied(
    appliedEntityTypes?: readonly string[],
  ): Promise<void> {
    if (!this.options.onAfterSyncApplied) {
      return;
    }
    try {
      await this.options.onAfterSyncApplied(appliedEntityTypes);
    } catch {
      // Post-sync hooks (e.g. local folder mirroring) must never fail cloud sync state.
    }
  }

  private recordFailure(
    error: unknown,
    result: SyncOnceResult | null,
    rethrow = false,
  ): SyncOnceResult {
    const nextFailures = this.state.consecutiveFailures + 1;
    const delayMs = computeBackoffDelayMs(
      nextFailures,
      this.baseBackoffMs,
      this.maxBackoffMs,
    );
    const nextRetryAt = this.state.running
      ? new Date(this.clock.now().getTime() + delayMs)
      : null;

    this.setState({
      ...this.state,
      status: 'error',
      consecutiveFailures: nextFailures,
      nextRetryAt,
      lastError: toErrorMessage(error),
      lastResult: result ?? this.state.lastResult,
      syncProgress: null,
    });
    this.scheduleNext(delayMs);

    if (rethrow) {
      throw error;
    }
    return result!;
  }

  private scheduleNext(delayMs: number): void {
    this.clearTimer();
    if (!this.state.running || !this.isOnlineFn()) {
      return;
    }
    this.activeTimer = setTimeout(() => {
      this.activeTimer = null;
      void this.syncNow().catch(() => undefined);
    }, delayMs);
  }

  private clearTimer(): void {
    if (this.activeTimer !== null) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
  }

  private setState(next: DesktopSyncState): void {
    this.state = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }
}
