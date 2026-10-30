import { ObjectType, Field, Int, ID } from '@nestjs/graphql';

@ObjectType()
export class WorkspacePlanStatusEntity {
  @Field(() => ID)
  workspaceId: string;

  @Field(() => String)
  tier: string;

  @Field(() => Boolean)
  isTrialActive: boolean;

  @Field(() => Int)
  trialDaysRemaining: number;

  @Field(() => String, { nullable: true })
  trialEndsAt?: string | null;

  @Field(() => Boolean)
  isFounderUnlimited: boolean;

  @Field(() => Int)
  maxProjects: number;

  @Field(() => Int)
  maxDocuments: number;

  @Field(() => Int)
  maxCanvasElements: number;

  @Field(() => Boolean)
  mcpWriteEnabled: boolean;
}
