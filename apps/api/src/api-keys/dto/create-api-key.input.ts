import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class CreateApiKeyInput {
  @Field()
  name: string;

  @Field({ nullable: true })
  expiresAt?: Date;
}
