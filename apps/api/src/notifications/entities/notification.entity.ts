import { ObjectType, Field, ID } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@ObjectType()
export class Notification {
  @Field(() => ID)
  id: string;

  @Field()
  type: string;

  @Field({ nullable: true })
  message?: string;

  @Field({ nullable: true })
  action?: string;

  @Field({ nullable: true })
  priority?: string; // LOW, MEDIUM, HIGH, URGENT

  @Field(() => ID, { nullable: true })
  projectId?: string;

  @Field(() => ID, { nullable: true })
  ticketId?: string;

  @Field({ nullable: true })
  ticketTitle?: string;

  @Field(() => ID, { nullable: true })
  docId?: string;

  @Field({ nullable: true })
  docName?: string;

  @Field(() => ID, { nullable: true })
  boardId?: string;

  @Field(() => ID)
  actorId: string;

  @Field()
  actorName: string;

  @Field(() => ID)
  userId: string; // Recipient

  @Field(() => GraphQLJSON, { nullable: true })
  metadata?: any;

  @Field()
  read: boolean;

  @Field()
  createdAt: Date;
}
