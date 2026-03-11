import { ObjectType, Field, ID } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@ObjectType()
export class ThoughtsBoard {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  projectId: string;

  @Field(() => GraphQLJSON)
  strings: any;

  @Field(() => Date)
  updatedAt: Date;
}
