import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class CreateUserInput {
  @Field(() => String, { description: 'The email of the user' })
  email: string;

  @Field(() => String, { nullable: true, description: 'The name of the user' })
  name?: string;
}
