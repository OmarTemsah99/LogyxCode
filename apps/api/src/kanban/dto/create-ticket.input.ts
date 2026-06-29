import { InputType, Field } from '@nestjs/graphql';
import {
  IsArray,
  IsDate,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TicketPriority } from '../entities/kanban-ticket.entity.js';

@InputType()
export class CreateTicketInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  projectId: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @Field(() => TicketPriority, { nullable: true })
  @IsEnum(TicketPriority)
  @IsOptional()
  priority?: TicketPriority;

  @Field(() => [String], { nullable: true })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  assigneeIds?: string[];

  @Field(() => Date, { nullable: true })
  @IsDate()
  @IsOptional()
  dueDate?: Date | null;

  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  status?: string;
}
