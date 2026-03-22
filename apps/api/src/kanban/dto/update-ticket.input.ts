import { InputType, Field, ID } from '@nestjs/graphql';
import {
  TicketPriority,
  TicketStatus,
} from '../entities/kanban-ticket.entity.js';

@InputType()
export class UpdateTicketInput {
  @Field(() => ID)
  id: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => String, { nullable: true })
  description?: string;

  @Field(() => TicketStatus, { nullable: true })
  status?: TicketStatus;

  @Field(() => TicketPriority, { nullable: true })
  priority?: TicketPriority;

  @Field(() => [String], { nullable: true })
  assigneeIds?: string[];

  @Field(() => Date, { nullable: true })
  dueDate?: Date;
}
