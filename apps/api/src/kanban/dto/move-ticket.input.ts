import { InputType, Field, ID, Int } from '@nestjs/graphql';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
@InputType()
export class MoveTicketInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  id: string;

  @Field(() => String)
  @IsString()
  status: string;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  position: number;
}
