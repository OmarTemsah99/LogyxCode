import { ObjectType, Field, Float, ID, Int } from '@nestjs/graphql';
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

@ObjectType()
export class BoardElementTransform {
  @Field(() => ID)
  id: string;

  @Field(() => Float)
  x: number;

  @Field(() => Float)
  y: number;

  @Field(() => Float, { nullable: true })
  width?: number | null;

  @Field(() => Float, { nullable: true })
  height?: number | null;

  @Field(() => Float, { nullable: true })
  angle?: number | null;
}

@ObjectType()
export class BoardOpsEvent {
  @Field(() => ID)
  boardId: string;

  @Field(() => Int)
  seq: number;

  @Field(() => String)
  actorId: string;

  @Field(() => String, { nullable: true })
  clientId?: string | null;

  @Field(() => [BoardElement])
  elements: BoardElement[];
}

@ObjectType()
export class BoardCollaboratorCursor {
  @Field(() => Float)
  x: number;

  @Field(() => Float)
  y: number;
}

@ObjectType()
export class BoardCollaboratorPresence {
  @Field(() => ID)
  boardId: string;

  @Field(() => String)
  userId: string;

  @Field(() => String, { nullable: true })
  clientId?: string | null;

  @Field(() => Int, { nullable: true })
  presenceSeq?: number | null;

  @Field(() => String)
  name: string;

  @Field(() => String)
  color: string;

  @Field(() => BoardCollaboratorCursor, { nullable: true })
  cursor?: BoardCollaboratorCursor | null;

  @Field(() => [String])
  selectedIds: string[];

  @Field(() => String, { nullable: true })
  chatMessage?: string | null;

  @Field(() => [BoardElementTransform], { nullable: true })
  liveTransforms?: BoardElementTransform[] | null;

  @Field(() => Float)
  updatedAt: number;
}
