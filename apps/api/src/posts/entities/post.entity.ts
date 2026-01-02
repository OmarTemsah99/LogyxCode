import { ObjectType, Field, Int } from '@nestjs/graphql';

@ObjectType()
export class Post {
  @Field(() => Int, { description: 'Example field (placeholder)' })
  id: number;

  @Field(() => String, { description: 'Example field (placeholder)' })
  title: string;

  @Field(() => String, { description: 'Example field (placeholder)' })
  content: string;

  @Field(() => Boolean, { description: 'Example field (placeholder)' })
  published: boolean;

  @Field(() => Int, { description: 'Example field (placeholder)' })
  authorId: number;
}
