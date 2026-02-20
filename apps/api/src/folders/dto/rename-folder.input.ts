import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class RenameFolderInput {
  @Field(() => String)
  id: string;

  @Field(() => String)
  name: string;
}
