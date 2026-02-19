import { ObjectType, Field, Int, ID } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@ObjectType()
export class Document {
  @Field(() => ID)
  id: string;

  @Field(() => Int)
  sid: number;

  @Field(() => String)
  name?: string;

  @Field(() => GraphQLJSON, { nullable: true })
  content?: any;

  @Field(() => String, { nullable: true })
  rawContent?: string;

  @Field(() => String)
  authorId: string;

  @Field(() => String)
  projectId: string;

  @Field(() => String, { nullable: true })
  folderId?: string;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;
}
