import { ObjectType, Field, ID, Int } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@ObjectType()
export class BoardElement {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  thoughtsBoardId: string;

  @Field(() => String)
  type: string;

  @Field(() => String, { nullable: true })
  parentId?: string | null;

  @Field(() => String)
  index: string;

  @Field(() => GraphQLJSON)
  data: Record<string, unknown>;

  @Field(() => Int)
  version: number;

  @Field(() => Int)
  versionNonce: number;

  @Field(() => Int)
  seq: number;

  @Field(() => Boolean)
  isDeleted: boolean;

  @Field(() => String, { nullable: true })
  createdById?: string | null;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;
}

@ObjectType()
export class ApplyBoardOpsResult {
  @Field(() => Int)
  seq: number;

  @Field(() => [BoardElement])
  accepted: BoardElement[];

  @Field(() => [BoardElement])
  rejected: BoardElement[];
}
