import { InputType, Field, ID } from '@nestjs/graphql';

@InputType()
export class CreatePostInput {
  @Field(() => String, { description: 'The title of the post' })
  title: string;

  @Field(() => String, {
    nullable: true,
    description: 'The content of the post',
  })
  content?: string;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Whether the post is published',
  })
  published?: boolean;

  @Field(() => ID, { nullable: true, description: 'The ID of the author' })
  authorId?: string;
}
    