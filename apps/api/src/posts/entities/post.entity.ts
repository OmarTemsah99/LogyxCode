import { ObjectType, Field, Int, ID } from '@nestjs/graphql';

@ObjectType()
export class Post {
  @Field(() => Int, { description: 'The unique identifier of the post' })
  id: number;

  @Field(() => String, { description: 'The title of the post' })
  title: string;

  @Field(() => String, { nullable: true, description: 'The content of the post' })
  content?: string;

  @Field(() => Boolean, { nullable: true, description: 'Whether the post is published' })
  published?: boolean;

  @Field(() => ID, { nullable: true, description: 'The author user ID' })
  authorId?: string;
}
