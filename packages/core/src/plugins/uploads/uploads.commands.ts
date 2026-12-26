import type { ActorContext } from '../../auth/actor-context.js';
import {
  assertWorkspaceRole,
  hasMinimumRole,
} from '../../auth/workspace-policy.js';
import {
  UploadContext,
  type UploadEntity,
  type UploadWithRelations,
} from '../../domain/entities.js';
import { verifyFileSignature } from '../../domain/file-signature.js';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  classifyUploadType,
  extractFileExtension,
  isAllowedAttachmentMime,
  isAllowedAudioMime,
  isAllowedAvatarImageMime,
  isAllowedDocumentMime,
  isAllowedImageMime,
  isAllowedVideoMime,
  MAX_AUDIO_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  normalizeMimeType,
  UPLOAD_BUCKET_MAP,
  UPLOAD_EXPIRY_MS,
  WORKSPACE_STORAGE_QUOTA_BYTES,
} from './uploads.constants.js';
import {
  cleanupOrphanedInlineInputSchema,
  confirmUploadInputSchema,
  emptyInputSchema,
  emptyTrashInputSchema,
  getUploadUrlInputSchema,
  idOnlyInputSchema,
  updateUploadInputSchema,
  type CleanupOrphanedInlineInput,
  type ConfirmUploadInput,
  type GetUploadUrlInput,
  type UpdateUploadInput,
} from './uploads.schemas.js';

export interface PresignedUploadOutput {
  uploadUrl: string;
  key: string;
  token: string;
}

function validateContextAndSize(
  context: UploadContext,
  mimeType: string,
  size: number,
): void {
  const mime = normalizeMimeType(mimeType);
  const isAvatarImage = isAllowedAvatarImageMime(mime);
  const isImage = isAllowedImageMime(mime);
  const isVideo = isAllowedVideoMime(mime);
  const isAudio = isAllowedAudioMime(mime);
  const isDocument = isAllowedDocumentMime(mime);

  if (context === UploadContext.USER_AVATAR && !isAvatarImage) {
    throw new ValidationError(
      'Only raster images (JPEG, PNG, WebP, GIF, AVIF) are allowed for avatars',
    );
  }
  if (context === UploadContext.BOARD_IMAGE && !isImage) {
    throw new ValidationError('Only images are allowed in this context');
  }
  if (
    (context === UploadContext.TICKET_ATTACHMENT ||
      context === UploadContext.DOCUMENT_ATTACHMENT ||
      context === UploadContext.EDITOR_INLINE) &&
    !isAllowedAttachmentMime(mime)
  ) {
    throw new ValidationError(
      'Unsupported file type. Allowed: images, videos, audio, PDF, HTML, and text/Markdown/JSON/CSV files.',
    );
  }
  if (isImage && size > MAX_IMAGE_BYTES) {
    throw new ValidationError('Image size exceeds 5MB limit');
  }
  if (isVideo && size > MAX_VIDEO_BYTES) {
    throw new ValidationError('Video size exceeds 50MB limit');
  }
  if (isAudio && size > MAX_AUDIO_BYTES) {
    throw new ValidationError('Audio size exceeds 20MB limit');
  }
  if (isDocument && size > MAX_DOCUMENT_BYTES) {
    throw new ValidationError('File size exceeds 20MB limit');
  }
}

function resolveUploadOrganizationId(upload: UploadWithRelations): string | null {
  return (
    upload.project?.organizationId ??
    upload.document?.project?.organizationId ??
    upload.folder?.project?.organizationId ??
    null
  );
}

async function assertUploadWriteTargets(
  ctx: PluginSetupContext,
  actor: ActorContext,
  documentId?: string,
  projectId?: string,
): Promise<void> {
  if (documentId) {
    const doc = await ctx.adapters.repos.documents.findById(documentId, {
      includeDeleted: true,
    });
    if (!doc) {
      throw new ForbiddenError('Document not found');
    }
    const project = await ctx.adapters.repos.projects.findById(doc.projectId);
    if (!project) {
      throw new ForbiddenError('Project not found');
    }
    await assertWorkspaceRole(
      ctx.adapters.repos.memberships,
      project.organizationId,
      actor,
      'member',
      {
        unauthorizedOnMissing: false,
        forbiddenMessage: 'Viewers cannot upload files in this workspace',
      },
    );
  }

  if (projectId) {
    const project = await ctx.adapters.repos.projects.findById(projectId);
    if (!project) {
      throw new ForbiddenError('Project not found');
    }
    await assertWorkspaceRole(
      ctx.adapters.repos.memberships,
      project.organizationId,
      actor,
      'member',
      {
        unauthorizedOnMissing: false,
        forbiddenMessage: 'Viewers cannot upload files in this workspace',
      },
    );
  }
}

async function removeUploadsGroupedByBucket(
  ctx: PluginSetupContext,
  uploads: UploadEntity[],
  errorLabel: string,
): Promise<void> {
  const bucketGroups = new Map<string, string[]>();
  for (const upload of uploads) {
    const bucket = UPLOAD_BUCKET_MAP[upload.context];
    if (!bucket || !upload.key) {
      continue;
    }
    const list = bucketGroups.get(bucket) ?? [];
    list.push(upload.key);
    bucketGroups.set(bucket, list);
  }

  await Promise.all(
    Array.from(bucketGroups.entries()).map(async ([bucket, keys]) => {
      try {
        await ctx.adapters.blobs.deleteObjects(bucket, keys);
      } catch (error) {
        ctx.adapters.logger.error(errorLabel, {
          bucket,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );
}

async function rotateUserAvatar(
  ctx: PluginSetupContext,
  userId: string,
  newUploadId: string,
  newUrl: string,
): Promise<void> {
  await ctx.adapters.repos.users.updateImage(userId, newUrl);
  const avatars = await ctx.adapters.repos.uploads.listByUploaderAndContext(
    userId,
    UploadContext.USER_AVATAR,
  );
  const oldAvatars = avatars.filter((item) => item.id !== newUploadId);
  if (oldAvatars.length === 0) {
    return;
  }
  await removeUploadsGroupedByBucket(
    ctx,
    oldAvatars,
    'Failed to remove previous avatar from storage',
  );
  await ctx.adapters.repos.uploads.hardDeleteManyByIds(
    oldAvatars.map((item) => item.id),
  );
}

async function handleGetUploadUrl(
  ctx: PluginSetupContext,
  input: GetUploadUrlInput,
  actor: ActorContext,
): Promise<PresignedUploadOutput> {
  validateContextAndSize(input.context, input.mimeType, input.size);

  if (input.workspaceId) {
    await assertWorkspaceRole(
      ctx.adapters.repos.memberships,
      input.workspaceId,
      actor,
      'member',
      {
        unauthorizedOnMissing: false,
        forbiddenMessage: 'Viewers cannot upload files in this workspace',
      },
    );
    const currentSize = await ctx.adapters.repos.uploads.sumActiveSizeByWorkspace(
      input.workspaceId,
    );
    if (currentSize + input.size > WORKSPACE_STORAGE_QUOTA_BYTES) {
      throw new ForbiddenError('Workspace storage limit reached (200MB).');
    }
  }

  const bucket = UPLOAD_BUCKET_MAP[input.context];
  const key = `${actor.userId}/${ctx.adapters.ids.uuid()}${extractFileExtension(input.filename)}`;
  const signed = await ctx.adapters.blobs.createSignedUpload(bucket, key);
  return {
    uploadUrl: signed.uploadUrl,
    key,
    token: signed.token,
  };
}

async function handleConfirmUpload(
  ctx: PluginSetupContext,
  input: ConfirmUploadInput,
  actor: ActorContext,
): Promise<UploadEntity> {
  if (!input.key.startsWith(`${actor.userId}/`)) {
    throw new ForbiddenError('Invalid key prefix');
  }
  await assertUploadWriteTargets(ctx, actor, input.documentId, input.projectId);

  const bucket = UPLOAD_BUCKET_MAP[input.context];
  let bytes: Uint8Array;
  try {
    bytes = await ctx.adapters.blobs.downloadObject(bucket, input.key);
  } catch (error) {
    throw new ValidationError(
      `Failed to verify uploaded file: ${error instanceof Error ? error.message : 'No file data received'}`,
    );
  }

  if (!verifyFileSignature(bytes, input.mimeType)) {
    await ctx.adapters.blobs.deleteObjects(bucket, [input.key]);
    throw new ValidationError(
      'File validation failed: Content does not match the declared MIME type or contains unsafe content',
    );
  }

  const url = ctx.adapters.blobs.getPublicUrl(bucket, input.key);
  const upload = await ctx.adapters.repos.uploads.create({
    key: input.key,
    url,
    filename: input.filename,
    mimeType: input.mimeType,
    size: input.size,
    type: classifyUploadType(input.mimeType),
    context: input.context,
    uploadedBy: actor.userId,
    documentId: input.documentId ?? null,
    projectId: input.projectId ?? null,
  });

  if (input.context === UploadContext.USER_AVATAR) {
    await rotateUserAvatar(ctx, actor.userId, upload.id, url);
  }
  return upload;
}

async function handleUpdateUpload(
  ctx: PluginSetupContext,
  input: UpdateUploadInput,
  actor: ActorContext,
): Promise<UploadEntity> {
  const upload = await ctx.adapters.repos.uploads.findById(input.id, {
    includeDeleted: true,
  });
  if (!upload) {
    throw new NotFoundError('Upload not found');
  }
  if (upload.uploadedBy !== actor.userId) {
    throw new ForbiddenError('Unauthorized');
  }
  if (input.folderId !== undefined && input.folderId !== null) {
    const folder = await ctx.adapters.repos.folders.findById(input.folderId);
    if (!folder || folder.projectId !== upload.projectId) {
      throw new ForbiddenError('Folder does not belong to the same project');
    }
  }

  const patch: { filename?: string; folderId?: string | null } = {};
  if (input.filename !== undefined) {
    patch.filename = input.filename;
  }
  if (input.folderId !== undefined) {
    patch.folderId = input.folderId;
  }
  return ctx.adapters.repos.uploads.update(input.id, patch);
}

async function handleSoftDeleteUpload(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const upload = await ctx.adapters.repos.uploads.findByIdWithRelations(id);
  if (!upload) {
    throw new NotFoundError('Upload not found');
  }
  let authorized = upload.uploadedBy === actor.userId;
  if (!authorized) {
    const orgId = resolveUploadOrganizationId(upload);
    if (orgId) {
      const member = await ctx.adapters.repos.memberships.findMember(
        orgId,
        actor.userId,
      );
      const minRole =
        upload.context === UploadContext.TICKET_ATTACHMENT ? 'member' : 'admin';
      authorized = Boolean(member && hasMinimumRole(member.role, minRole));
    }
  }
  if (!authorized) {
    throw new ForbiddenError('Unauthorized');
  }
  await ctx.adapters.repos.uploads.softDelete(id, ctx.adapters.clock.now());
  return true;
}

async function handleHardDeleteUpload(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const upload = await ctx.adapters.repos.uploads.findByIdWithRelations(id);
  if (!upload) {
    throw new NotFoundError('Upload not found');
  }
  const orgId = resolveUploadOrganizationId(upload);
  if (orgId) {
    const member = await ctx.adapters.repos.memberships.findMember(orgId, actor.userId);
    if (!member || member.role !== 'owner') {
      throw new ForbiddenError('Only workspace owners can permanently delete uploads');
    }
  } else if (upload.uploadedBy !== actor.userId) {
    throw new ForbiddenError('Unauthorized');
  }

  await removeUploadsGroupedByBucket(
    ctx,
    [upload],
    'Failed to remove file from storage',
  );
  await ctx.adapters.repos.uploads.hardDelete(id);
  return true;
}

async function handleRestoreUpload(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const upload = await ctx.adapters.repos.uploads.findByIdWithRelations(id);
  if (!upload) {
    throw new NotFoundError('Upload not found');
  }
  const orgId = resolveUploadOrganizationId(upload);
  if (orgId) {
    const member = await ctx.adapters.repos.memberships.findMember(orgId, actor.userId);
    if (!member || !hasMinimumRole(member.role, 'admin')) {
      throw new ForbiddenError(
        'Only workspace owners and admins can restore uploads',
      );
    }
  } else if (upload.uploadedBy !== actor.userId) {
    throw new ForbiddenError('Unauthorized');
  }
  await ctx.adapters.repos.uploads.restore(id);
  return true;
}

async function handleHardDeleteDocument(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const doc = await ctx.adapters.repos.documents.findById(id, {
    includeDeleted: true,
  });
  if (!doc) {
    throw new NotFoundError('Document not found');
  }
  const project = await ctx.adapters.repos.projects.findById(doc.projectId);
  if (!project) {
    throw new ForbiddenError('Only workspace owners can permanently delete documents');
  }
  const member = await ctx.adapters.repos.memberships.findMember(
    project.organizationId,
    actor.userId,
  );
  if (!member || member.role !== 'owner') {
    throw new ForbiddenError('Only workspace owners can permanently delete documents');
  }
  await ctx.adapters.repos.documents.hardDelete(id);
  return true;
}

async function handleHardDeleteFolder(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const folder = await ctx.adapters.repos.folders.findById(id);
  if (!folder) {
    throw new NotFoundError('Folder not found');
  }
  const project = await ctx.adapters.repos.projects.findById(folder.projectId);
  if (!project) {
    throw new ForbiddenError('Only workspace owners can permanently delete folders');
  }
  const member = await ctx.adapters.repos.memberships.findMember(
    project.organizationId,
    actor.userId,
  );
  if (!member || member.role !== 'owner') {
    throw new ForbiddenError('Only workspace owners can permanently delete folders');
  }
  await ctx.adapters.repos.folders.hardDelete(id);
  return true;
}

async function handleHardDeleteProject(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const project = await ctx.adapters.repos.projects.findById(id);
  if (!project) {
    throw new NotFoundError('Project not found');
  }
  const member = await ctx.adapters.repos.memberships.findMember(
    project.organizationId,
    actor.userId,
  );
  if (!member || member.role !== 'owner') {
    throw new ForbiddenError('Only workspace owners can permanently delete projects');
  }
  await ctx.adapters.repos.projects.hardDelete(id);
  return true;
}

async function handleEmptyTrash(
  ctx: PluginSetupContext,
  workspaceId: string | undefined,
  actor: ActorContext,
): Promise<number> {
  if (workspaceId) {
    const member = await ctx.adapters.repos.memberships.findMember(
      workspaceId,
      actor.userId,
    );
    if (!member || member.role !== 'owner') {
      throw new ForbiddenError('Only workspace owners can empty the trash');
    }
  }

  const uploaderUploads =
    await ctx.adapters.repos.uploads.listDeletedByUploader(actor.userId);
  const uploadsById = new Map<string, UploadEntity>();
  if (workspaceId) {
    const workspaceUploads =
      await ctx.adapters.repos.uploads.listDeletedByWorkspace(workspaceId);
    for (const upload of workspaceUploads) {
      uploadsById.set(upload.id, upload);
    }
  }
  for (const upload of uploaderUploads) {
    uploadsById.set(upload.id, upload);
  }
  const uploads = Array.from(uploadsById.values());
  let uploadCount = 0;
  if (uploads.length > 0) {
    await removeUploadsGroupedByBucket(
      ctx,
      uploads,
      'Failed to remove trashed uploads from storage',
    );
    uploadCount = await ctx.adapters.repos.uploads.hardDeleteManyByIds(
      uploads.map((item) => item.id),
    );
  }

  const docCount = await ctx.adapters.repos.documents.deleteDeletedByAuthor(actor.userId);
  const folderCount = await ctx.adapters.repos.folders.deleteDeletedByAuthor(actor.userId);
  const projectCount = await ctx.adapters.repos.projects.deleteDeletedByAuthor(actor.userId);
  return uploadCount + docCount + folderCount + projectCount;
}

async function handlePurgeExpired(ctx: PluginSetupContext): Promise<number> {
  const cutoff = new Date(ctx.adapters.clock.now().getTime() - UPLOAD_EXPIRY_MS);
  const expired = await ctx.adapters.repos.uploads.listExpiredDeleted(cutoff);
  if (expired.length === 0) {
    return 0;
  }
  await removeUploadsGroupedByBucket(
    ctx,
    expired,
    'Failed to delete expired uploads from storage',
  );
  return ctx.adapters.repos.uploads.hardDeleteManyByIds(
    expired.map((item) => item.id),
  );
}

async function handleCleanupOrphanedInline(
  ctx: PluginSetupContext,
  input: CleanupOrphanedInlineInput,
): Promise<number> {
  const uploads = await ctx.adapters.repos.uploads.listInlineByDocument(
    input.documentId,
  );
  const currentUrlSet = new Set(input.currentUrls);
  const toDelete = uploads.filter((upload) => !currentUrlSet.has(upload.url));
  if (toDelete.length === 0) {
    return 0;
  }

  await removeUploadsGroupedByBucket(
    ctx,
    toDelete,
    'Failed to cleanup orphaned images from storage',
  );
  return ctx.adapters.repos.uploads.hardDeleteManyByIds(
    toDelete.map((item) => item.id),
  );
}

export function registerUploadCommands(ctx: PluginSetupContext): void {
  ctx.registerCommand({
    name: 'uploads.getUploadUrl',
    inputSchema: getUploadUrlInputSchema,
    handler: (input, actor) => handleGetUploadUrl(ctx, input, actor),
  });
  ctx.registerCommand({
    name: 'uploads.confirmUpload',
    inputSchema: confirmUploadInputSchema,
    syncEntity: 'upload',
    syncOperation: 'upsert',
    handler: (input, actor) => handleConfirmUpload(ctx, input, actor),
  });
  ctx.registerCommand({
    name: 'uploads.update',
    inputSchema: updateUploadInputSchema,
    syncEntity: 'upload',
    syncOperation: 'upsert',
    handler: (input, actor) => handleUpdateUpload(ctx, input, actor),
  });
  ctx.registerCommand({
    name: 'uploads.delete',
    inputSchema: idOnlyInputSchema,
    syncEntity: 'upload',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({ entityId: input.id, operation: 'delete', payload: { id: input.id } }),
    handler: (input, actor) => handleSoftDeleteUpload(ctx, input.id, actor),
  });
  ctx.registerCommand({
    name: 'uploads.hardDelete',
    inputSchema: idOnlyInputSchema,
    syncEntity: 'upload',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({ entityId: input.id, operation: 'delete', payload: { id: input.id } }),
    handler: (input, actor) => handleHardDeleteUpload(ctx, input.id, actor),
  });
  ctx.registerCommand({
    name: 'uploads.hardDeleteDocument',
    inputSchema: idOnlyInputSchema,
    syncEntity: 'document',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({ entityId: input.id, operation: 'delete', payload: { id: input.id } }),
    handler: (input, actor) => handleHardDeleteDocument(ctx, input.id, actor),
  });
  ctx.registerCommand({
    name: 'uploads.hardDeleteFolder',
    inputSchema: idOnlyInputSchema,
    handler: (input, actor) => handleHardDeleteFolder(ctx, input.id, actor),
  });
  ctx.registerCommand({
    name: 'uploads.hardDeleteProject',
    inputSchema: idOnlyInputSchema,
    handler: (input, actor) => handleHardDeleteProject(ctx, input.id, actor),
  });
  ctx.registerCommand({
    name: 'uploads.emptyTrash',
    inputSchema: emptyTrashInputSchema,
    handler: (input, actor) => handleEmptyTrash(ctx, input.workspaceId, actor),
  });
  ctx.registerCommand({
    name: 'uploads.restore',
    inputSchema: idOnlyInputSchema,
    syncEntity: 'upload',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({ entityId: input.id, operation: 'upsert', payload: { id: input.id, deletedAt: null } }),
    handler: (input, actor) => handleRestoreUpload(ctx, input.id, actor),
  });
  ctx.registerCommand({
    name: 'uploads.purgeExpired',
    inputSchema: emptyInputSchema,
    handler: () => handlePurgeExpired(ctx),
  });
  ctx.registerCommand({
    name: 'uploads.cleanupOrphanedInline',
    inputSchema: cleanupOrphanedInlineInputSchema,
    handler: (input) => handleCleanupOrphanedInline(ctx, input),
  });
}
