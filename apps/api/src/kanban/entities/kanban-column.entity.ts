import { ObjectType, Field, ID, Int } from '@nestjs/graphql';
import { KanbanTicket } from './kanban-ticket.entity.js';

@ObjectType()
export class KanbanColumn {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => String, { nullable: true })
  color?: string;

  @Field(() => String)
  projectId: string;

  @Field(() => Int)
  position: number;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;

  @Field(() => [KanbanTicket], { nullable: true })
  tickets?: KanbanTicket[];
}
