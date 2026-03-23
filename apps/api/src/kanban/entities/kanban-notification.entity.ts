import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class KanbanNotification {
  @Field(() => ID)
  id: string;

  @Field()
  type: string; // 'TICKET_CREATED' | 'TICKET_UPDATED' | 'COMMENT_ADDED' | 'STATUS_CHANGED' etc.

  @Field({ nullable: true })
  message?: string;

  @Field({ nullable: true })
  action?: string;

  @Field(() => ID)
  ticketId: string;

  @Field()
  ticketTitle: string;

  @Field()
  actorName: string;

  @Field(() => ID)
  userId: string; // Recipient

  @Field()
  timestamp: Date;
}
