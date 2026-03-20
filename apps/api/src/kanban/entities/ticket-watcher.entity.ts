import { ObjectType, Field, ID } from '@nestjs/graphql';
import { User } from '../../users/entities/user.entity.js';

@ObjectType()
export class TicketWatcher {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  ticketId: string;

  @Field(() => String)
  userId: string;

  @Field(() => User)
  user: User;
}
