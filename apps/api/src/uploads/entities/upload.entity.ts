import { ObjectType, Field, ID, Int, registerEnumType } from '@nestjs/graphql';
import { UploadType, UploadContext } from '../../common/enums/db-enums.js';
import { User } from '../../users/entities/user.entity.js';

registerEnumType(UploadType, { name: 'UploadType' });
registerEnumType(UploadContext, { name: 'UploadContext' });

@ObjectType()
export class PresignedUploadResult {
  @Field() uploadUrl: string;
  @Field() key: string;
  @Field() token: string;
}

@ObjectType()
export class Upload {
  @Field(() => ID) id: string;
  @Field() key: string;
  @Field() url: string;
  @Field() filename: string;
  @Field() mimeType: string;
  @Field(() => Int) size: number;
  @Field(() => UploadType) type: UploadType;
  @Field(() => UploadContext) context: UploadContext;
  @Field() uploadedBy: string;
  @Field({ nullable: true }) documentId?: string;
  @Field({ nullable: true }) projectId?: string;
  @Field({ nullable: true }) folderId?: string;
  @Field() createdAt: Date;

  @Field(() => Date, { nullable: true })
  deletedAt?: Date;

  // Returning the user who uploaded it
  @Field(() => User)
  user: User;
}
