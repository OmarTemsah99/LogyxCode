import { InputType, Field, ID } from '@nestjs/graphql';

@InputType()
export class CreateUserInput {
  @Field(() => ID, { description: 'The unique ID of the user' })
  id: string;

  @Field(() => String, { description: 'The email of the user' })
  email: string;

  @Field(() => String, { nullable: true, description: 'The name of the user' })
  name?: string;
}
