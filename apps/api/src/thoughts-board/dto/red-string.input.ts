import { InputType, Field } from '@nestjs/graphql';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

@InputType()
export class RedStringInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  id: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  fromFokeraId: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  toFokeraId: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  sourceHandle?: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  targetHandle?: string;
}
