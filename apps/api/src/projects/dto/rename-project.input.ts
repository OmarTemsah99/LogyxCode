import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class RenameProjectInput {
  @Field(() => String)
  id: string;

  @Field(() => String)
  name: string;
}
