import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class SearchResult {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  type: string; // 'project' | 'folder' | 'document' | 'ticket' | 'fokera'

  @Field(() => String)
  title: string;

  @Field(() => String)
  excerpt: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  status?: string;

  @Field(() => String, { nullable: true })
  priority?: string;

  @Field(() => String, { nullable: true })
  updatedAt?: string;
}
