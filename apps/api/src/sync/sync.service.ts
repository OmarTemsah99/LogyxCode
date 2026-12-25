import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  SyncPullResult,
  SyncPushMutationInput,
  SyncPushResult,
  SyncStatusResult,
  WorkspaceClaimResult,
  WorkspaceClaimSnapshot,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export interface PushSyncInput {
  readonly workspaceId: string;
  readonly deviceId: string;
  readonly mutations: SyncPushMutationInput[];
}

export interface PullSyncInput {
  readonly workspaceId: string;
  readonly deviceId: string;
  readonly sinceSeq?: number;
  readonly limit?: number;
}

export interface SyncStatusInput {
  readonly workspaceId: string;
  readonly deviceId: string;
}

export interface ClaimWorkspaceInput {
  readonly localWorkspaceId: string;
  readonly cloudWorkspaceId: string;
  readonly localUserId: string;
  readonly deviceId: string;
  readonly snapshot: WorkspaceClaimSnapshot;
}

async function runCommand<T>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<T> {
  try {
    return await kernel.executeCommand<T>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

async function runQuery<T>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<T> {
  try {
    return await kernel.executeQuery<T>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

/**
 * SyncService is a thin NestJS facade over `@logyx/core`'s `core.sync` plugin.
 */
@Injectable()
export class SyncService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public push(
    input: PushSyncInput,
    actor: ActorContext | null = null,
  ): Promise<SyncPushResult> {
    return runCommand<SyncPushResult>(this.kernel, 'sync.push', input, actor);
  }

  public pull(
    input: PullSyncInput,
    actor: ActorContext | null = null,
  ): Promise<SyncPullResult> {
    return runQuery<SyncPullResult>(this.kernel, 'sync.pull', input, actor);
  }

  public status(
    input: SyncStatusInput,
    actor: ActorContext | null = null,
  ): Promise<SyncStatusResult> {
    return runQuery<SyncStatusResult>(this.kernel, 'sync.status', input, actor);
  }

  public claimWorkspace(
    input: ClaimWorkspaceInput,
    actor: ActorContext | null = null,
  ): Promise<WorkspaceClaimResult> {
    return runCommand<WorkspaceClaimResult>(
      this.kernel,
      'sync.claimWorkspace',
      input,
      actor,
    );
  }

  public exportWorkspaceSnapshot(
    workspaceId: string,
    actor: ActorContext | null = null,
  ): Promise<WorkspaceClaimSnapshot> {
    return runQuery<WorkspaceClaimSnapshot>(
      this.kernel,
      'sync.exportWorkspaceSnapshot',
      { workspaceId },
      actor,
    );
  }
}
