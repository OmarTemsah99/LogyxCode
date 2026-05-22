import { ObjectType, Field, ID, InputType } from '@nestjs/graphql';
import { IsNotEmpty, IsString } from 'class-validator';

@ObjectType()
export class PresenceState {
  @Field(() => ID)
  userId: string;

  @Field()
  blockId: string;

  @Field()
  name: string;

  @Field()
  lastSeen: Date;
}

@ObjectType()
export class LockState {
  @Field()
  blockId: string;

  @Field(() => ID)
  userId: string;

  @Field()
  name: string;

  @Field()
  lastSeen: Date;
}

@ObjectType()
export class DocumentPresenceResult {
  @Field(() => [PresenceState])
  activeUsers: PresenceState[];

  @Field(() => String, { nullable: true })
  lockedBy?: string | null;

  @Field(() => String, { nullable: true })
  lockedByName?: string | null;

  @Field(() => [LockState])
  locks: LockState[];
}

@InputType()
export class UpdatePresenceInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  docId: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  blockId: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;
}
