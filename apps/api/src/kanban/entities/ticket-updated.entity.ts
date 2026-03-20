import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class TicketUpdatedEvent {
  @Field(() => ID)
  ticketId: string;

  @Field()
  updatedBy: string;

  @Field()
  updatedByName: string;

  @Field()
  ticketTitle: string;

  @Field()
  changeType: string; // 'COMMENT_ADDED', 'STATUS_CHANGED', 'ASSIGNED', 'LINK_ADDED', etc.
}
