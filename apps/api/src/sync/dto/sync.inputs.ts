import { Field, InputType, Int } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { GraphQLJSON } from 'graphql-type-json';
import type {
  SyncMutationOperation,
  WorkspaceClaimSnapshot,
} from '@logyx/core';

@InputType()
export class SyncPushMutationInputType {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  mutationId!: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  entityType!: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  entityId!: string;

  @Field(() => String)
  @IsIn(['upsert', 'delete'])
  operation!: SyncMutationOperation;

  @Field(() => GraphQLJSON)
  @IsObject()
  payload!: Record<string, unknown>;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  baseVersion?: number | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  clientUpdatedAt?: string | null;
}

@InputType()
export class PushSyncMutationsInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  workspaceId!: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  deviceId!: string;

  @Field(() => [SyncPushMutationInputType])
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SyncPushMutationInputType)
  mutations!: SyncPushMutationInputType[];
}

@InputType()
export class ClaimLocalWorkspaceInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  localWorkspaceId!: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  cloudWorkspaceId!: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  localUserId!: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  deviceId!: string;

  @Field(() => GraphQLJSON)
  @IsObject()
  snapshot!: WorkspaceClaimSnapshot;
}
