import { InputType, Field } from '@nestjs/graphql';
import { TicketPriority } from '../entities/kanban-ticket.entity.js';

@InputType()
export class CreateTicketInput {
  @Field(() => String)
  title: string;

  @Field(() => String)
  projectId: string;

  @Field(() => String, { nullable: true })
  description?: string;

  @Field(() => TicketPriority, { nullable: true })
  priority?: TicketPriority;

  @Field(() => [String], { nullable: true })
  assigneeIds?: string[];

  @Field(() => Date, { nullable: true })
  dueDate?: Date;
}
