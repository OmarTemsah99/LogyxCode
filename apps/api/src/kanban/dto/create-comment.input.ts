import { InputType, Field, ID } from '@nestjs/graphql';
import { IsNotEmpty, IsString } from 'class-validator';

@InputType()
export class CreateCommentInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  content: string;
}
