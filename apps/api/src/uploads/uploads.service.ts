import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { UploadContext, UploadType } from '@prisma/client';
import { PrismaService } from '../prisma.service.js';
import {
  CreateUploadInput,
  GetUploadUrlInput,
} from './dto/create-upload.input.js';

const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO = ['video/mp4', 'video/webm', 'video/ogg'];
const MAX_IMAGE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO = 100 * 1024 * 1024; // 100 MB

const BUCKET_MAP: Record<UploadContext, string> = {
  EDITOR_INLINE: 'editor-uploads',
  DOCUMENT_ATTACHMENT: 'attachments',
  USER_AVATAR: 'avatars',
};

@Injectable()
export class UploadsService {
  private supabase: SupabaseClient;

  constructor(private readonly prisma: PrismaService) {
    const supabaseUrl = process.env.PROJECT_URL;
    const supabaseServiceKey = process.env.PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      console.warn('Supabase credentials missing. Uploads may fail.');
    }

    this.supabase = createClient(supabaseUrl || '', supabaseServiceKey || '');
  }

  async getPresignedUploadUrl(userId: string, input: GetUploadUrlInput) {
    const { filename, mimeType, size, context } = input;

    // Validate mime type and size
    if (ALLOWED_IMAGE.includes(mimeType)) {
      if (size > MAX_IMAGE)
        throw new BadRequestException('Image size exceeds 10MB limit');
    } else if (ALLOWED_VIDEO.includes(mimeType)) {
      if (size > MAX_VIDEO)
        throw new BadRequestException('Video size exceeds 100MB limit');
    } else {
      // For general files in attachments, we might allow more, but let's stick to the prompt's implied restrictions if any.
      // If it's not explicitly IMAGE or VIDEO, and it's for an attachment, we might allow it.
      if (
        context === UploadContext.USER_AVATAR ||
        context === UploadContext.EDITOR_INLINE
      ) {
        throw new BadRequestException('Unsupported file type for this context');
      }
    }

    const bucket = BUCKET_MAP[context];
    if (!bucket) throw new BadRequestException('Invalid upload context');

    const ext = extname(filename);
    const uuid = randomUUID();
    const key = `${userId}/${uuid}${ext}`;

    const { data, error } = await this.supabase.storage
      .from(bucket)
      .createSignedUploadUrl(key);

    if (error) {
      throw new BadRequestException(
        `Failed to create signed upload URL: ${error.message}`,
      );
    }

    return {
      uploadUrl: data.signedUrl,
      key,
      token: data.token,
    };
  }

  async confirmUpload(userId: string, input: CreateUploadInput) {
    const { key, context, filename, mimeType, size, documentId, projectId } =
      input;
    const bucket = BUCKET_MAP[context];

    const { data } = this.supabase.storage.from(bucket).getPublicUrl(key);
    const url = data.publicUrl;

    const type = ALLOWED_IMAGE.includes(mimeType)
      ? UploadType.IMAGE
      : ALLOWED_VIDEO.includes(mimeType)
        ? UploadType.VIDEO
        : UploadType.FILE;

    return this.prisma.upload.create({
      data: {
        key,
        url,
        filename,
        mimeType,
        size,
        type,
        context,
        uploadedBy: userId,
        documentId,
        projectId,
      },
    });
  }

  async deleteUpload(userId: string, id: string) {
    const upload = await this.prisma.upload.findUnique({
      where: { id },
    });

    if (!upload) throw new NotFoundException('Upload not found');
    if (upload.uploadedBy !== userId)
      throw new ForbiddenException('Unauthorized');

    const bucket = BUCKET_MAP[upload.context];
    const { error } = await this.supabase.storage
      .from(bucket)
      .remove([upload.key as string]);

    if (error) {
      throw new BadRequestException(
        `Failed to delete file from storage: ${error.message}`,
      );
    }

    await this.prisma.upload.delete({
      where: { id },
    });

    return true;
  }

  async documentAttachments(documentId: string) {
    return this.prisma.upload.findMany({
      where: {
        documentId,
        context: UploadContext.DOCUMENT_ATTACHMENT,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
