import { ObjectType, Field, ID, Int, registerEnumType } from '@nestjs/graphql';
import { User } from '../../users/entities/user.entity.js';
import { GraphQLJSON } from 'graphql-type-json';
import { TicketComment } from './ticket-comment.entity.js';
import { TicketWatcher } from './ticket-watcher.entity.js';
import { TicketDocumentLink } from './ticket-document-link.entity.js';
import { TicketFokeraLink } from './ticket-fokera-link.entity.js';
import { TicketAttachment } from './ticket-attachment.entity.js';

// ── Enums ───────────────────────────────────────────────────────────────────

export enum TicketStatus {
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  IN_REVIEW = 'IN_REVIEW',
  COMPLETED = 'COMPLETED',
}

registerEnumType(TicketStatus, { name: 'TicketStatus' });

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

registerEnumType(TicketPriority, { name: 'TicketPriority' });

// ── KanbanTicket ObjectType ─────────────────────────────────────────────────

@ObjectType()
export class KanbanTicket {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  title: string;

  @Field(() => GraphQLJSON, { nullable: true })
  description?: unknown;

  @Field(() => TicketStatus)
  status: TicketStatus;

  @Field(() => TicketPriority)
  priority: TicketPriority;

  @Field(() => Int)
  position: number;

  @Field(() => String)
  projectId: string;

  @Field(() => String)
  authorId: string;

  @Field(() => [String], { nullable: true })
  assigneeIds?: string[];

  @Field(() => Date, { nullable: true })
  dueDate?: Date;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;

  // Resolved fields
  @Field(() => User)
  author: User;

  @Field(() => [User], { nullable: true })
  assignees?: User[];

  @Field(() => Int)
  commentCount: number;

  @Field(() => Int)
  attachmentCount: number;

  @Field(() => [TicketComment], { nullable: true })
  comments?: TicketComment[];

  @Field(() => [TicketAttachment], { nullable: true })
  attachments?: TicketAttachment[];

  @Field(() => [TicketDocumentLink], { nullable: true })
  documentLinks?: TicketDocumentLink[];

  @Field(() => [TicketFokeraLink], { nullable: true })
  fokeraLinks?: TicketFokeraLink[];

  @Field(() => [TicketWatcher], { nullable: true })
  watchers?: TicketWatcher[];
}
