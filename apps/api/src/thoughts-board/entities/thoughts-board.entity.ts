import { ObjectType, Field, ID, Int, registerEnumType } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';
import { BoardType } from '../../common/enums/db-enums.js';

export { BoardType };

registerEnumType(BoardType, { name: 'BoardType' });

@ObjectType()
export class ThoughtsBoard {
  @Field(() => ID)
  id: string;

  @Field(() => BoardType)
  type: BoardType;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  userId?: string;

  @Field(() => Boolean)
  isPublic: boolean;

  @Field(() => String, { nullable: true })
  shareToken?: string;

  @Field(() => GraphQLJSON)
  strings: unknown;

  @Field(() => Int, { defaultValue: 0 })
  seq: number;

  @Field(() => Int, { defaultValue: 1 })
  engineVersion: number;

  @Field(() => Date)
  updatedAt: Date;
}
