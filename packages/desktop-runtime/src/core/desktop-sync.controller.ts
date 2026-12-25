import {
  SyncReplicator,
  importWorkspaceSnapshotToRepositories,
  type ClockPort,
  type CryptoPort,
  type OutboxPort,
  type SyncOnceResult,
  type SyncRemoteTransport,
  type SyncRepository,
  type UnitOfWork,
  type WorkspaceClaimResult,
  type WorkspaceClaimSnapshot,
} from '@logyx/core';
import type { ClaimLocalWorkspaceParams } from './graphql-sync.transport.js';

export type DesktopSyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

export interface DesktopSyncState {
  readonly status: DesktopSyncStatus;
  readonly online: boolean;
  readonly running: boolean;
  readonly consecutiveFailures: number;
  readonly nextRetryAt: Date | null;
  readonly lastSyncedAt: Date | null;
  readonly lastError: string | null;
  readonly lastResult: SyncOnceResult | null;
}

export interface SyncTransportWithClaim extends SyncRemoteTransport {
  claimLocalWorkspace(
    input: ClaimLocalWorkspaceParams,
  ): Promise<WorkspaceClaimResult>;
  exportWorkspaceSnapshot?(
    workspaceId: string,
  ): Promise<WorkspaceClaimSnapshot>;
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
    this.cleanupConnectivity?.();
    this.cleanupConnectivity = null;
    if (this.state.running) {
      this.setState({
        ...this.state,
        running: false,
        nextRetryAt: null,
      });
    }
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
    const snapshot = await this.options.exportSnapshot();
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
  ): Promise<{ importedCount: number }> {
    if (!this.remote.exportWorkspaceSnapshot) {
      return { importedCount: 0 };
    }
    const snapshot = await this.remote.exportWorkspaceSnapshot(cloudWorkspaceId);
    const importedCount = await this.options.unitOfWork.run((tx) =>
      importWorkspaceSnapshotToRepositories(
        tx,
        this.options.workspaceId,
        this.options.userId,
        snapshot,
        {
          ensureMissingUsers: true,
          crypto: this.options.crypto,
        },
      ),
    );
    return { importedCount };
  }

  public dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private createReplicator(): SyncReplicator {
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
        this.targetWorkspaceId,
      ),
      crypto: this.options.crypto,
      clock: this.clock,
      batchSize: this.options.batchSize,
    });
  }

  private async runSyncCycle(): Promise<SyncOnceResult> {
    try {
      const result = await this.replicator.syncOnce();
      if (result.failedCount > 0) {
        return this.recordFailure(
          new Error(`Failed to push ${result.failedCount} outbox mutations`),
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
      });
      this.scheduleNext(this.pollIntervalMs);
      return result;
    } catch (error) {
      return this.recordFailure(error, null, true);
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
