import { ObjectType, Field, Int, ID } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';
import { User } from '../../users/entities/user.entity.js';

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

  @Field(() => Date, { nullable: true })
  deletedAt?: Date;

  @Field(() => Boolean)
  isPublic: boolean;

  @Field(() => String, { nullable: true })
  shareToken?: string;

  @Field(() => User, { nullable: true })
  author?: User;

  @Field(() => Int, { defaultValue: 1 })
  version: number;

  @Field(() => String, { nullable: true })
  updatedBy?: string;
}
