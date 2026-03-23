import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class User {
  @Field(() => ID, { description: 'The unique identifier of the user' })
  id: string;

  @Field(() => String, {
    nullable: true,
    description: 'The email address of the user',
  })
  email?: string;

  @Field(() => String, { nullable: true, description: 'The name of the user' })
  name?: string;

  @Field(() => String, { nullable: true, description: 'The profile image URL' })
  image?: string;

  @Field(() => Boolean, { description: 'Whether the email is verified' })
  emailVerified: boolean;

  @Field(() => Date, { description: 'When the user was created' })
  createdAt: Date;

  @Field(() => Date, { description: 'When the user was last updated' })
  updatedAt: Date;
}
