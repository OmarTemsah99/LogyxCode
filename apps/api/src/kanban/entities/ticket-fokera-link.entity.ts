import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Fokera } from '../../fokera/entities/fokera.entity.js';

@ObjectType()
export class TicketFokeraLink {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  ticketId: string;

  @Field(() => String)
  fokeraId: string;

  @Field(() => Fokera)
  fokera: Fokera;
}
