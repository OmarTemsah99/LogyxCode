import { InputType, Field, ID } from '@nestjs/graphql';

@InputType()
export class CreateCommentInput {
  @Field(() => ID)
  ticketId: string;

  @Field(() => String)
  content: string;
}
