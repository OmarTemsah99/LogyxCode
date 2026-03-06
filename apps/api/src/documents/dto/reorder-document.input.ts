import { InputType, Field, Int } from '@nestjs/graphql';

@InputType()
export class ReorderDocumentInput {
  @Field(() => String)
  id: string;

  @Field(() => Int)
  order: number;
}
