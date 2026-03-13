import { ObjectType, Field, ID, Float } from '@nestjs/graphql';

@ObjectType()
export class ThoughtBubble {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  thoughtsBoardId: string;

  @Field(() => String, { nullable: true })
  label?: string;

  @Field(() => String, { nullable: true })
  color?: string;

  @Field(() => Float)
  positionX: number;

  @Field(() => Float)
  positionY: number;

  @Field(() => Float)
  width: number;

  @Field(() => Float)
  height: number;

  @Field(() => ID, { nullable: true })
  thoughtBubbleId?: string;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;
}
