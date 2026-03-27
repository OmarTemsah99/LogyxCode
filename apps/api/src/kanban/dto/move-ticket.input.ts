import { InputType, Field, ID, Int } from '@nestjs/graphql';
import { IsEnum, IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { TicketStatus } from '../entities/kanban-ticket.entity.js';

@InputType()
export class MoveTicketInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  id: string;

  @Field(() => TicketStatus)
  @IsEnum(TicketStatus)
  status: TicketStatus;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  position: number;
}
