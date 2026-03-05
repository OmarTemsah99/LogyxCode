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
const MAX_IMAGE = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO = 5 * 1024 * 1024; // 5 MB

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
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error(
        'Missing Supabase credentials: PROJECT_URL and SUPABASE_SERVICE_ROLE_KEY must be set',
      );
    }

    this.supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  async getPresignedUploadUrl(userId: string, input: GetUploadUrlInput) {
    const { filename, mimeType, size, context } = input;

    // Validate mime type and size
    if (ALLOWED_IMAGE.includes(mimeType)) {
      if (size > MAX_IMAGE)
        throw new BadRequestException('Image size exceeds 5MB limit');
    } else if (ALLOWED_VIDEO.includes(mimeType)) {
      if (size > MAX_VIDEO)
        throw new BadRequestException('Video size exceeds 5MB limit');
    } else {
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

    // 1. Ownership checks
    if (!key.startsWith(`${userId}/`)) {
      throw new ForbiddenException('Invalid key prefix');
    }

    if (documentId) {
      const doc = await this.prisma.document.findUnique({
        where: { id: documentId },
      });
      if (!doc || doc.authorId !== userId) {
        throw new ForbiddenException('You do not own this document');
      }
    }

    if (projectId) {
      const project = await this.prisma.project.findUnique({
        where: { id: projectId },
      });
      // Ownership check for project (assuming userId is author or has direct relation)
      if (!project || project.authorId !== userId) {
        throw new ForbiddenException('You do not own this project');
      }
    }

    const bucket = BUCKET_MAP[context];
    const { data: publicData } = this.supabase.storage
      .from(bucket)
      .getPublicUrl(key);
    const url = publicData.publicUrl;

    const type = ALLOWED_IMAGE.includes(mimeType)
      ? UploadType.IMAGE
      : ALLOWED_VIDEO.includes(mimeType)
        ? UploadType.VIDEO
        : UploadType.FILE;

    const upload = await this.prisma.upload.create({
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

    // 2. Avatar persistence & cleanup
    if (context === UploadContext.USER_AVATAR) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { image: url },
      });

      // Delete previous avatar from Supabase & DB
      const oldAvatar = await this.prisma.upload.findFirst({
        where: {
          uploadedBy: userId,
          context: UploadContext.USER_AVATAR,
          id: { not: upload.id },
        },
      });

      if (oldAvatar) {
        await this.supabase.storage
          .from('avatars')
          .remove([oldAvatar.key as string]);
        await this.prisma.upload.delete({
          where: { id: oldAvatar.id },
        });
      }
    }

    return upload;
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

  async projectAttachments(projectId: string) {
    return this.prisma.upload.findMany({
      where: {
        projectId,
        context: UploadContext.DOCUMENT_ATTACHMENT,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async cleanupOrphanedEditorUploads(
    userId: string,
    documentId: string,
    currentUrls: string[],
  ) {
    // Find all EDITOR_INLINE uploads for this document
    const uploads = await this.prisma.upload.findMany({
      where: {
        documentId,
        context: UploadContext.EDITOR_INLINE,
      },
    });

    const currentUrlSet = new Set(currentUrls);
    const toDelete = uploads.filter((upload) => !currentUrlSet.has(upload.url));

    if (toDelete.length === 0) return 0;

    const bucket = BUCKET_MAP[UploadContext.EDITOR_INLINE];
    const keysToDelete = toDelete.map((u) => u.key as string).filter(Boolean);

    // Remove from Supabase
    if (keysToDelete.length > 0) {
      const { error } = await this.supabase.storage
        .from(bucket)
        .remove(keysToDelete);

      if (error) {
        console.error('Failed to cleanup orphaned images from storage:', error);
      }
    }

    // Remove from DB
    const idsToDelete = toDelete.map((u) => u.id);
    await this.prisma.upload.deleteMany({
      where: { id: { in: idsToDelete } },
    });

    return idsToDelete.length;
  }

  async updateUpload(
    userId: string,
    input: { id: string; filename?: string; folderId?: string | null },
  ) {
    const upload = await this.prisma.upload.findUnique({
      where: { id: input.id },
    });

    if (!upload) throw new NotFoundException('Upload not found');
    if (upload.uploadedBy !== userId) {
      throw new ForbiddenException('Unauthorized');
    }

    // If moving to a folder, verify the folder belongs to the same project
    if (input.folderId !== undefined && input.folderId !== null) {
      const folder = await this.prisma.folder.findUnique({
        where: { id: input.folderId },
      });
      if (!folder || folder.projectId !== upload.projectId) {
        throw new ForbiddenException(
          'Folder does not belong to the same project',
        );
      }
    }

    const data: Record<string, unknown> = {};
    if (input.filename !== undefined) {
      data.filename = input.filename;
    }
    if (input.folderId !== undefined) {
      data.folderId = input.folderId;
    }

    return this.prisma.upload.update({
      where: { id: input.id },
      data,
    });
  }
}
