import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  UploadEntity,
  UploadWithRelations,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type {
  CreateUploadInput,
  GetUploadUrlInput,
} from './dto/create-upload.input.js';

export type UploadRecord = UploadEntity;

export interface PresignedUploadOutput {
  uploadUrl: string;
  key: string;
  token: string;
}

function createUserActor(
  userId: string,
  actor?: ActorContext | null,
): ActorContext {
  if (actor) {
    return actor;
  }
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

function createSystemActor(): ActorContext {
  return {
    userId: 'system',
    name: 'System',
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

async function runCommand<TOut>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<TOut> {
  try {
    return await kernel.executeCommand<TOut>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

async function runQuery<TOut>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<TOut> {
  try {
    return await kernel.executeQuery<TOut>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

@Injectable()
export class UploadsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public getPresignedUploadUrl(
    userId: string,
    input: GetUploadUrlInput,
    actor?: ActorContext | null,
  ): Promise<PresignedUploadOutput> {
    return runCommand<PresignedUploadOutput>(
      this.kernel,
      'uploads.getUploadUrl',
      {
        filename: input.filename,
        mimeType: input.mimeType,
        size: input.size,
        context: input.context,
        workspaceId: input.workspaceId ?? undefined,
      },
      createUserActor(userId, actor),
    );
  }

  public confirmUpload(
    userId: string,
    input: CreateUploadInput,
    actor?: ActorContext | null,
  ): Promise<UploadEntity> {
    return runCommand<UploadEntity>(
      this.kernel,
      'uploads.confirmUpload',
      {
        key: input.key,
        context: input.context,
        filename: input.filename,
        mimeType: input.mimeType,
        size: input.size,
        documentId: input.documentId ?? undefined,
        projectId: input.projectId ?? undefined,
      },
      createUserActor(userId, actor),
    );
  }

  public updateUpload(
    userId: string,
    input: { id: string; filename?: string; folderId?: string | null },
    actor?: ActorContext | null,
  ): Promise<UploadEntity> {
    return runCommand<UploadEntity>(
      this.kernel,
      'uploads.update',
      {
        id: input.id,
        filename: input.filename ?? undefined,
        folderId: input.folderId,
      },
      createUserActor(userId, actor),
    );
  }

  public deleteUpload(
    userId: string,
    id: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'uploads.delete',
      { id },
      createUserActor(userId, actor),
    );
  }

  public hardDeleteUpload(
    userId: string,
    id: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'uploads.hardDelete',
      { id },
      createUserActor(userId, actor),
    );
  }

  public hardDeleteDocument(
    userId: string,
    id: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'uploads.hardDeleteDocument',
      { id },
      createUserActor(userId, actor),
    );
  }

  public hardDeleteFolder(
    userId: string,
    id: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'uploads.hardDeleteFolder',
      { id },
      createUserActor(userId, actor),
    );
  }

  public hardDeleteProject(
    userId: string,
    id: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'uploads.hardDeleteProject',
      { id },
      createUserActor(userId, actor),
    );
  }

  public emptyAllTrash(
    userId: string,
    workspaceId?: string,
    actor?: ActorContext | null,
  ): Promise<number> {
    return runCommand<number>(
      this.kernel,
      'uploads.emptyTrash',
      { workspaceId: workspaceId ?? undefined },
      createUserActor(userId, actor),
    );
  }

  public restoreUpload(
    userId: string,
    id: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'uploads.restore',
      { id },
      createUserActor(userId, actor),
    );
  }

  public deletedUploads(
    workspaceId: string,
    actor?: ActorContext | null,
  ): Promise<UploadWithRelations[]> {
    return runQuery<UploadWithRelations[]>(
      this.kernel,
      'uploads.deleted',
      { workspaceId },
      actor ?? null,
    );
  }

  public purgeExpiredUploads(): Promise<number> {
    return runCommand<number>(
      this.kernel,
      'uploads.purgeExpired',
      {},
      createSystemActor(),
    );
  }

  public documentAttachments(
    documentId: string,
    actor?: ActorContext | null,
  ): Promise<UploadEntity[]> {
    return runQuery<UploadEntity[]>(
      this.kernel,
      'uploads.documentAttachments',
      { documentId },
      actor ?? null,
    );
  }

  public projectAttachments(
    projectId: string,
    actor?: ActorContext | null,
  ): Promise<UploadEntity[]> {
    return runQuery<UploadEntity[]>(
      this.kernel,
      'uploads.projectAttachments',
      { projectId },
      actor ?? null,
    );
  }

  public cleanupOrphanedEditorUploads(
    userId: string,
    documentId: string,
    currentUrls: string[],
    actor?: ActorContext | null,
  ): Promise<number> {
    return runCommand<number>(
      this.kernel,
      'uploads.cleanupOrphanedInline',
      { documentId, currentUrls },
      createUserActor(userId, actor),
    );
  }
}
