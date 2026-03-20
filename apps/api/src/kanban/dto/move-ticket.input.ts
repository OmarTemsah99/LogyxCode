import { InputType, Field, ID, Int } from '@nestjs/graphql';
import { TicketStatus } from '../entities/kanban-ticket.entity.js';

@InputType()
export class MoveTicketInput {
  @Field(() => ID)
  id: string;

  @Field(() => TicketStatus)
  status: TicketStatus;

  @Field(() => Int)
  position: number;
}
