import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class RenameDocumentInput {
  @Field(() => String)
  id: string;

  @Field(() => String)
  name: string;
}
