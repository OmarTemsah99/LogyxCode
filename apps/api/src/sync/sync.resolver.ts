import { UseGuards } from '@nestjs/common';
import { Args, Context, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type {
  SyncPullResult,
  SyncPushResult,
  SyncStatusResult,
  WorkspaceClaimResult,
  WorkspaceClaimSnapshot,
} from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import {
  ClaimLocalWorkspaceInput,
  PushSyncMutationsInput,
} from './dto/sync.inputs.js';
import {
  SyncPullResultType,
  SyncPushResultType,
  SyncStatusType,
  WorkspaceClaimResultType,
} from './entities/sync.entities.js';
import { SyncService } from './sync.service.js';

interface SyncGraphQLContext {
  readonly req?: RequestActorFlags;
}

@UseGuards(CustomAuthGuard)
@Resolver()
export class SyncResolver {
  constructor(private readonly syncService: SyncService) {}

  @Mutation(() => SyncPushResultType, { name: 'pushSyncMutations' })
  public pushSyncMutations(
    @Args('input', { type: () => PushSyncMutationsInput })
    input: PushSyncMutationsInput,
    @Session() session: UserSession,
    @Context() context?: SyncGraphQLContext,
  ): Promise<SyncPushResult> {
    return this.syncService.push(input, toActorContext(session, context?.req));
  }

  @Query(() => SyncPullResultType, { name: 'pullSyncChanges' })
  public pullSyncChanges(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('deviceId', { type: () => String }) deviceId: string,
    @Session() session: UserSession,
    @Args('sinceSeq', { type: () => Int, nullable: true }) sinceSeq?: number,
    @Args('limit', { type: () => Int, nullable: true }) limit?: number,
    @Context() context?: SyncGraphQLContext,
  ): Promise<SyncPullResult> {
    return this.syncService.pull(
      {
        workspaceId,
        deviceId,
        ...(sinceSeq !== undefined ? { sinceSeq } : {}),
        ...(limit !== undefined ? { limit } : {}),
      },
      toActorContext(session, context?.req),
    );
  }

  @Query(() => SyncStatusType, { name: 'syncStatus' })
  public syncStatus(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('deviceId', { type: () => String }) deviceId: string,
    @Session() session: UserSession,
    @Context() context?: SyncGraphQLContext,
  ): Promise<SyncStatusResult> {
    return this.syncService.status(
      { workspaceId, deviceId },
      toActorContext(session, context?.req),
    );
  }

  @Mutation(() => WorkspaceClaimResultType, { name: 'claimLocalWorkspace' })
  public claimLocalWorkspace(
    @Args('input', { type: () => ClaimLocalWorkspaceInput })
    input: ClaimLocalWorkspaceInput,
    @Session() session: UserSession,
    @Context() context?: SyncGraphQLContext,
  ): Promise<WorkspaceClaimResult> {
    return this.syncService.claimWorkspace(
      input,
      toActorContext(session, context?.req),
    );
  }

  @Query(() => GraphQLJSON, { name: 'exportWorkspaceSnapshot' })
  public exportWorkspaceSnapshot(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
    @Context() context?: SyncGraphQLContext,
  ): Promise<WorkspaceClaimSnapshot> {
    return this.syncService.exportWorkspaceSnapshot(
      workspaceId,
      toActorContext(session, context?.req),
    );
  }
}
