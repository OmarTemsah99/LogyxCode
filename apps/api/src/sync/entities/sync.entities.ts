import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';
import type {
  SyncConflictResolution,
  SyncMutationOperation,
  SyncPushItemResult,
} from '@logyx/core';

@ObjectType()
export class SyncPushItemResultType {
  @Field(() => String)
  mutationId!: string;

  @Field(() => String)
  entityType!: string;

  @Field(() => String)
  entityId!: string;

  @Field(() => String)
  status!: SyncPushItemResult['status'];

  @Field(() => String)
  resolution!: SyncConflictResolution;

  @Field(() => Int)
  seq!: number;

  @Field(() => Int)
  serverVersion!: number;

  @Field(() => GraphQLJSON, { nullable: true })
  resolvedPayload?: Record<string, unknown>;
}

@ObjectType()
export class SyncPushResultType {
  @Field(() => String)
  workspaceId!: string;

  @Field(() => String)
  deviceId!: string;

  @Field(() => Int)
  cursorSeq!: number;

  @Field(() => [SyncPushItemResultType])
  results!: SyncPushItemResultType[];
}

@ObjectType()
export class SyncChangeType {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  workspaceId!: string;

  @Field(() => Int)
  seq!: number;

  @Field(() => String)
  entityType!: string;

  @Field(() => String)
  entityId!: string;

  @Field(() => String)
  operation!: SyncMutationOperation;

  @Field(() => GraphQLJSON)
  payload!: Record<string, unknown>;

  @Field(() => String)
  mutationId!: string;

  @Field(() => String, { nullable: true })
  deviceId!: string | null;

  @Field(() => String)
  actorId!: string;

  @Field(() => Int, { nullable: true })
  baseVersion!: number | null;

  @Field(() => Int)
  serverVersion!: number;

  @Field(() => Date)
  createdAt!: Date;
}

@ObjectType()
export class SyncPullResultType {
  @Field(() => String)
  workspaceId!: string;

  @Field(() => String)
  deviceId!: string;

  @Field(() => [SyncChangeType])
  changes!: SyncChangeType[];

  @Field(() => Int)
  nextSeq!: number;

  @Field(() => Boolean)
  hasMore!: boolean;
}

@ObjectType()
export class SyncChangeNotificationType {
  @Field(() => String)
  workspaceId!: string;

  @Field(() => Int)
  latestSeq!: number;

  @Field(() => String)
  entityType!: string;

  @Field(() => String)
  deviceId!: string;
}

@ObjectType()
export class SyncStatusType {
  @Field(() => String)
  workspaceId!: string;

  @Field(() => String)
  deviceId!: string;

  @Field(() => Int)
  latestServerSeq!: number;

  @Field(() => Int)
  deviceLastSeq!: number;

  @Field(() => Int)
  pendingOutboxCount!: number;

  @Field(() => Date, { nullable: true })
  lastPulledAt!: Date | null;

  @Field(() => Date, { nullable: true })
  lastPushedAt!: Date | null;
}

@ObjectType()
export class WorkspaceClaimResultType {
  @Field(() => String)
  localWorkspaceId!: string;

  @Field(() => String)
  cloudWorkspaceId!: string;

  @Field(() => String)
  localUserId!: string;

  @Field(() => String)
  cloudUserId!: string;

  @Field(() => String)
  deviceId!: string;

  @Field(() => Int)
  cursorSeq!: number;

  @Field(() => GraphQLJSON)
  remappedCounts!: Record<string, number>;
}
