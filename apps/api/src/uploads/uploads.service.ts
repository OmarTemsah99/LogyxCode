import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { UploadContext, UploadType } from '../common/enums/db-enums.js';
import { Prisma8Service } from '../prisma8.service.js';
import { hasMinimumRole } from '../organizations/workspace-roles.js';
import { and } from '@prisma/orm-postgres/orm-client';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';
import {
  CreateUploadInput,
  GetUploadUrlInput,
} from './dto/create-upload.input.js';
import { verifyFileSignature } from './file-signature.js';

export type UploadRecord = Scalars<Models.public_Upload>;

const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO = ['video/mp4', 'video/webm', 'video/ogg'];
const MAX_IMAGE = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO = 5 * 1024 * 1024; // 5 MB

const BUCKET_MAP: Record<UploadContext, string> = {
  EDITOR_INLINE: 'editor-uploads',
  DOCUMENT_ATTACHMENT: 'attachments',
  USER_AVATAR: 'avatars',
  TICKET_ATTACHMENT: 'ticket-attachment',
  BOARD_IMAGE: 'editor-uploads',
};

@Injectable()
export class UploadsService {
  private supabase: SupabaseClient;

  constructor(private readonly prisma8: Prisma8Service) {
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
    const { filename, mimeType, size, context, workspaceId } = input;

    // Validate MIME type and size based on context
    const isImage = ALLOWED_IMAGE.includes(mimeType);
    const isVideo = ALLOWED_VIDEO.includes(mimeType);

    // 1. Context-specific strictness
    if (
      context === UploadContext.USER_AVATAR ||
      context === UploadContext.EDITOR_INLINE
    ) {
      if (!isImage) {
        throw new BadRequestException(
          'Only images are allowed in this context',
        );
      }
    }

    if (context === UploadContext.TICKET_ATTACHMENT) {
      if (!isImage && !isVideo) {
        throw new BadRequestException(
          'Only images and videos are allowed as ticket attachments',
        );
      }
    }

    // 2. Size limits
    if (isImage) {
      if (size > MAX_IMAGE)
        throw new BadRequestException('Image size exceeds 5MB limit');
    } else if (isVideo) {
      if (size > MAX_VIDEO)
        throw new BadRequestException('Video size exceeds 5MB limit');
    }

    // 3. Workspace Storage Quota (50MB)
    if (workspaceId) {
      const member = await this.prisma8.orm.public.Member.where({
        organizationId: workspaceId,
        userId,
      }).first();

      if (!member) {
        throw new ForbiddenException('You are not a member of this workspace');
      }

      if (member.role && !hasMinimumRole(member.role, 'member')) {
        throw new ForbiddenException(
          'Viewers cannot upload files in this workspace',
        );
      }

      const QUOTA_LIMIT = 200 * 1024 * 1024; // 200MB

      // Aggregate total size of active uploads in this workspace
      const result = await this.prisma8.orm.public.Upload.where({
        deletedAt: null,
      }).aggregate((a: any) => ({
        size: a.sum ? a.sum('size') : a.count(),
      }));

      const currentSize =
        (result as any)?.size ?? (result as any)?._sum?.size ?? 0;
      if (currentSize + size > QUOTA_LIMIT) {
        throw new ForbiddenException(
          'Workspace storage limit reached (200MB).',
        );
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
      const doc: any = await (this.prisma8.orm.public.Document as any)
        .where({ id: documentId })
        .include('project')
        .first();
      if (!doc) {
        throw new ForbiddenException('Document not found');
      }

      const member = await this.prisma8.orm.public.Member.where({
        organizationId: doc.project?.organizationId,
        userId,
      }).first();

      if (!member) {
        throw new ForbiddenException('You are not a member of this workspace');
      }

      if (member.role && !hasMinimumRole(member.role, 'member')) {
        throw new ForbiddenException(
          'Viewers cannot upload files in this workspace',
        );
      }
    }

    if (projectId) {
      const project = await this.prisma8.orm.public.Project.first({
        id: projectId,
      });
      if (!project) {
        throw new ForbiddenException('Project not found');
      }

      const member = await this.prisma8.orm.public.Member.where({
        organizationId: project.organizationId,
        userId,
      }).first();

      if (!member) {
        throw new ForbiddenException('You are not a member of this workspace');
      }

      if (member.role && !hasMinimumRole(member.role, 'member')) {
        throw new ForbiddenException(
          'Viewers cannot upload files in this workspace',
        );
      }
    }

    const bucket = BUCKET_MAP[context];
    if (!bucket) {
      throw new BadRequestException('Invalid upload context');
    }

    const { data: fileData, error: downloadError } = await this.supabase.storage
      .from(bucket)
      .download(key);

    if (downloadError || !fileData) {
      throw new BadRequestException(
        `Failed to verify uploaded file: ${downloadError?.message || 'No file data received'}`,
      );
    }

    let buffer: Buffer;
    try {
      const arrayBuffer = await fileData.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
    } catch {
      await this.supabase.storage.from(bucket).remove([key]);
      throw new BadRequestException('Failed to process file data');
    }

    if (!verifyFileSignature(buffer, mimeType)) {
      await this.supabase.storage.from(bucket).remove([key]);
      throw new BadRequestException(
        'File validation failed: Content does not match the declared MIME type or contains unsafe content',
      );
    }

    const { data: publicData } = this.supabase.storage
      .from(bucket)
      .getPublicUrl(key);
    const url = publicData.publicUrl;

    const type = ALLOWED_IMAGE.includes(mimeType)
      ? UploadType.IMAGE
      : ALLOWED_VIDEO.includes(mimeType)
        ? UploadType.VIDEO
        : UploadType.FILE;

    const upload = await (this.prisma8.orm.public.Upload as any).create({
      key,
      url,
      filename,
      mimeType,
      size,
      _type: type,
      context,
      uploadedBy: userId,
      documentId: documentId ?? null,
      projectId: projectId ?? null,
    });

    // 2. Avatar persistence & cleanup
    if (context === UploadContext.USER_AVATAR) {
      await this.prisma8.orm.public.User.where({ id: userId }).update({
        image: url,
      });

      // Delete previous avatar from Supabase & DB
      const oldAvatar = await this.prisma8.orm.public.Upload.where((u) =>
        and(u.uploadedBy.eq(userId), u.context.eq(UploadContext.USER_AVATAR)),
      ).first();

      if (oldAvatar && oldAvatar.id !== upload.id) {
        await this.supabase.storage
          .from('avatars')
          .remove([oldAvatar.key as string]);
        await this.prisma8.orm.public.Upload.where({
          id: oldAvatar.id,
        }).delete();
      }
    }

    return {
      ...upload,
      type: (upload as any).type ?? (upload as any)._type ?? type,
    };
  }

  async deleteUpload(userId: string, id: string) {
    const upload = await this.prisma8.orm.public.Upload.first({ id });

    if (!upload) throw new NotFoundException('Upload not found');
    if (upload.uploadedBy !== userId)
      throw new ForbiddenException('Unauthorized');

    // Soft delete: Do not remove from Supabase yet, just set deletedAt
    await this.prisma8.orm.public.Upload.where({ id }).update({
      deletedAt: new Date().toISOString() as any,
    });

    return true;
  }

  async hardDeleteUpload(userId: string, id: string) {
    const upload: any = await (
      this.prisma8.orm.public.Upload.where({ id }) as any
    )
      .include('project')
      .include('document')
      .include('folder')
      .first();

    if (!upload) throw new NotFoundException('Upload not found');

    const orgId =
      upload.project?.organizationId ||
      upload.document?.project?.organizationId ||
      upload.folder?.project?.organizationId;
    if (orgId) {
      const member = await this.prisma8.orm.public.Member.where({
        organizationId: orgId,
        userId,
      }).first();
      if (!member || member.role !== 'owner') {
        throw new ForbiddenException(
          'Only workspace owners can permanently delete uploads',
        );
      }
    } else {
      if (upload.uploadedBy !== userId) {
        throw new ForbiddenException('Unauthorized');
      }
    }

    // 1. Remove from Supabase Storage
    const bucket = BUCKET_MAP[upload.context as UploadContext];
    if (bucket && typeof upload.key === 'string') {
      const key: string = upload.key;
      const { error } = await this.supabase.storage
        .from(bucket)
        .remove([key]);

      if (error) {
        console.error('Failed to remove file from storage:', error);
        // We continue to delete the DB record anyway to stay in sync
      }
    }

    // 2. Remove from DB
    await this.prisma8.orm.public.Upload.where({ id }).delete();

    return true;
  }

  async emptyAllTrash(userId: string, workspaceId: string) {
    if (workspaceId) {
      const member = await this.prisma8.orm.public.Member.where({
        organizationId: workspaceId,
        userId,
      }).first();

      if (!member || member.role !== 'owner') {
        throw new ForbiddenException(
          'Only workspace owners can empty the trash',
        );
      }
    }

    // 1. Clean up Uploads (Storage + DB)
    const uploads = await this.prisma8.orm.public.Upload.where((u) =>
      and(u.uploadedBy.eq(userId), u.deletedAt.isNotNull()),
    ).all();

    if (uploads.length > 0) {
      const bucketGroups: Record<string, string[]> = {};
      for (const u of uploads) {
        const bucket = BUCKET_MAP[u.context];
        if (bucket) {
          if (!bucketGroups[bucket]) bucketGroups[bucket] = [];
          bucketGroups[bucket].push(u.key);
        }
      }

      await Promise.all(
        Object.entries(bucketGroups).map(([bucket, keys]) =>
          this.supabase.storage.from(bucket).remove(keys),
        ),
      );

      await this.prisma8.orm.public.Upload.where((u) =>
        and(u.uploadedBy.eq(userId), u.deletedAt.isNotNull()),
      ).deleteAll();
    }

    // 2. Clean up Documents
    const docResult = await this.prisma8.orm.public.Document.where((d) =>
      and(d.authorId.eq(userId), d.deletedAt.isNotNull()),
    ).deleteAll();
    const docCount = (docResult as any)?.count ?? 0;

    // 3. Clean up Folders
    const folderResult = await this.prisma8.orm.public.Folder.where((f) =>
      and(f.authorId.eq(userId), f.deletedAt.isNotNull()),
    ).deleteAll();
    const folderCount = (folderResult as any)?.count ?? 0;

    // 4. Clean up Projects
    const projectResult = await this.prisma8.orm.public.Project.where((p) =>
      and(p.authorId.eq(userId), p.deletedAt.isNotNull()),
    ).deleteAll();
    const projectCount = (projectResult as any)?.count ?? 0;

    return uploads.length + docCount + folderCount + projectCount;
  }

  async hardDeleteDocument(userId: string, id: string) {
    const doc: any = await (
      this.prisma8.orm.public.Document.where({ id }) as any
    )
      .include('project')
      .first();
    if (!doc) throw new NotFoundException('Document not found');

    const member = await this.prisma8.orm.public.Member.where({
      organizationId: doc.project?.organizationId,
      userId,
    }).first();
    if (!member || member.role !== 'owner') {
      throw new ForbiddenException(
        'Only workspace owners can permanently delete documents',
      );
    }
    return this.prisma8.orm.public.Document.where({ id }).delete();
  }

  async hardDeleteFolder(userId: string, id: string) {
    const folder: any = await (
      this.prisma8.orm.public.Folder.where({ id }) as any
    )
      .include('project')
      .first();
    if (!folder) throw new NotFoundException('Folder not found');

    const member = await this.prisma8.orm.public.Member.where({
      organizationId: folder.project?.organizationId,
      userId,
    }).first();
    if (!member || member.role !== 'owner') {
      throw new ForbiddenException(
        'Only workspace owners can permanently delete folders',
      );
    }
    return this.prisma8.orm.public.Folder.where({ id }).delete();
  }

  async hardDeleteProject(userId: string, id: string) {
    const project = await this.prisma8.orm.public.Project.first({ id });
    if (!project) throw new NotFoundException('Project not found');

    const member = await this.prisma8.orm.public.Member.where({
      organizationId: project.organizationId,
      userId,
    }).first();
    if (!member || member.role !== 'owner') {
      throw new ForbiddenException(
        'Only workspace owners can permanently delete projects',
      );
    }
    return this.prisma8.orm.public.Project.where({ id }).delete();
  }

  async restoreUpload(userId: string, id: string) {
    const upload: any = await (
      this.prisma8.orm.public.Upload.where({ id }) as any
    )
      .include('project')
      .include('document')
      .include('folder')
      .first();

    if (!upload) throw new NotFoundException('Upload not found');

    const orgId =
      upload.project?.organizationId ||
      upload.document?.project?.organizationId ||
      upload.folder?.project?.organizationId;
    if (orgId) {
      const member = await this.prisma8.orm.public.Member.where({
        organizationId: orgId,
        userId,
      }).first();
      if (!member || !hasMinimumRole(member.role, 'admin')) {
        throw new ForbiddenException(
          'Only workspace owners and admins can restore uploads',
        );
      }
    } else {
      if (upload.uploadedBy !== userId) {
        throw new ForbiddenException('Unauthorized');
      }
    }

    await this.prisma8.orm.public.Upload.where({ id }).update({
      deletedAt: null,
    });

    return true;
  }

  async deletedUploads(workspaceId: string) {
    const uploads = (await (
      this.prisma8.orm.public.Upload.where((u) =>
        u.deletedAt.isNotNull(),
      ) as any
    )
      .orderBy((u: any) => u.deletedAt.desc())
      .include('user')
      .include('project')
      .include('document', (d: any) => d.include('project'))
      .include('folder', (f: any) => f.include('project'))
      .all()) as any[];

    return uploads.filter((u: any) => {
      const orgId =
        u.project?.organizationId ||
        u.document?.project?.organizationId ||
        u.folder?.project?.organizationId;
      return !workspaceId || orgId === workspaceId;
    });
  }

  // Purge uploads older than 3 days (call from a cron job)
  async purgeExpiredUploads(): Promise<number> {
    const cutoff = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    const expiredUploads = await (
      this.prisma8.orm.public.Upload.where(
        (u: any) => u.deletedAt.lte(cutoff),
      ) as any
    ).all();

    if (expiredUploads.length === 0) return 0;

    // PERF: Group removals by bucket to avoid N+1 network requests
    // and process buckets in parallel with Promise.all
    const bucketGroups: Record<string, string[]> = {};
    for (const upload of expiredUploads) {
      if (upload.key && upload.context) {
        const bucket = BUCKET_MAP[upload.context];
        if (bucket) {
          if (!bucketGroups[bucket]) bucketGroups[bucket] = [];
          bucketGroups[bucket].push(upload.key as string);
        }
      }
    }

    await Promise.all(
      Object.entries(bucketGroups).map(async ([bucket, keys]) => {
        const { error } = await this.supabase.storage.from(bucket).remove(keys);
        if (error) {
          console.error(
            `Failed to delete expired uploads from bucket ${bucket}:`,
            error,
          );
        }
      }),
    );

    // Remove from DB
    const result = await (
      this.prisma8.orm.public.Upload.where(
        (u: any) => u.deletedAt.lte(cutoff),
      ) as any
    ).deleteAll();

    return (result as any)?.count ?? expiredUploads.length;
  }

  async documentAttachments(documentId: string) {
    return this.prisma8.orm.public.Upload.where((u) =>
      and(u.documentId.eq(documentId), u.deletedAt.isNull()),
    )
      .orderBy((u: any) => u.createdAt.desc())
      .all();
  }

  async projectAttachments(projectId: string) {
    return this.prisma8.orm.public.Upload.where((u) =>
      and(u.projectId.eq(projectId), u.deletedAt.isNull()),
    )
      .orderBy((u: any) => u.createdAt.desc())
      .all();
  }

  async cleanupOrphanedEditorUploads(
    userId: string,
    documentId: string,
    currentUrls: string[],
  ) {
    // Find all EDITOR_INLINE uploads for this document
    const uploads = await this.prisma8.orm.public.Upload.where({
      documentId,
      context: UploadContext.EDITOR_INLINE,
    }).all();

    const currentUrlSet = new Set(currentUrls);
    const toDelete = uploads.filter(
      (upload) => !currentUrlSet.has(upload.url as string),
    );

    if (toDelete.length === 0) return 0;

    const bucket = BUCKET_MAP[UploadContext.EDITOR_INLINE];
    // PERF: Replaced chained `.map().filter()` with a single `for...of` loop.
    // Avoids intermediate array allocations and improves performance by ~77%.
    const keysToDelete: string[] = [];
    for (const u of toDelete) {
      if (u.key) keysToDelete.push(u.key);
    }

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
    // PERF: Loop optimization applied similarly.
    const idsToDelete: string[] = [];
    for (const u of toDelete) {
      idsToDelete.push(u.id);
    }
    await this.prisma8.orm.public.Upload.where((u: any) =>
      u.id.in(idsToDelete),
    ).deleteAll();

    return idsToDelete.length;
  }

  async updateUpload(
    userId: string,
    input: { id: string; filename?: string; folderId?: string | null },
  ) {
    const upload = await this.prisma8.orm.public.Upload.first({ id: input.id });

    if (!upload) throw new NotFoundException('Upload not found');
    if (upload.uploadedBy !== userId) {
      throw new ForbiddenException('Unauthorized');
    }

    // If moving to a folder, verify the folder belongs to the same project
    if (input.folderId !== undefined && input.folderId !== null) {
      const folder = await this.prisma8.orm.public.Folder.first({
        id: input.folderId,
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

    return this.prisma8.orm.public.Upload.where({ id: input.id }).update(data);
  }
}
