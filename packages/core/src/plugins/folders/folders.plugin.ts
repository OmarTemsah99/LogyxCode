import { z } from 'zod';
import {
  assertWorkspaceRole,
  canAuthorOrAdminAct,
  hasMinimumRole,
} from '../../auth/workspace-policy.js';
import type { ActorContext } from '../../auth/actor-context.js';
import type {
  DocumentEntity,
  FolderEntity,
  UploadEntity,
} from '../../domain/entities.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../errors/domain-errors.js';
import type { LogyxPlugin, PluginSetupContext } from '../../kernel/types.js';
import type { FolderRepository } from '../../ports/folder.repository.js';
import type { MembershipRepository } from '../../ports/organization.repository.js';
import type { ProjectRepository } from '../../ports/project.repository.js';

export const FOLDER_TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const CASCADE_DELETE_BATCH_WINDOW_MS = 2_000;

const listByProjectInputSchema = z.object({
  projectId: z.string().min(1),
  skip: z.number().int().min(0).optional(),
  take: z.number().int().min(1).optional(),
  includeDeleted: z.boolean().optional(),
});

const listFoldersInputSchema = z.object({
  projectId: z.string().min(1).optional(),
  skip: z.number().int().min(0).optional(),
  take: z.number().int().min(1).optional(),
  includeDeleted: z.boolean().optional(),
});

const getFolderByIdInputSchema = z.object({
  id: z.string().min(1),
  includeDeleted: z.boolean().optional(),
});

const workspaceIdInputSchema = z.object({
  workspaceId: z.string().min(1),
});

const isDescendantInputSchema = z.object({
  ancestorId: z.string().min(1),
  potentialDescendantId: z.string().min(1),
});

const createFolderInputSchema = z.object({
  name: z.string().min(1),
  projectId: z.string().min(1),
  parentId: z.string().min(1).nullable().optional(),
});

const updateFolderInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  parentId: z.string().min(1).nullable().optional(),
});

const renameFolderInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

const moveFolderInputSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).nullable(),
});

const idInputSchema = z.object({
  id: z.string().min(1),
});

const emptyInputSchema = z.object({});

function buildChildrenByParent(
  projectFolders: readonly FolderEntity[],
): Map<string, string[]> {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of projectFolders) {
    if (!folder.parentId) {
      continue;
    }
    const siblings = childrenByParent.get(folder.parentId) ?? [];
    siblings.push(folder.id);
    childrenByParent.set(folder.parentId, siblings);
  }
  return childrenByParent;
}

export function collectDescendantFolderIds(
  rootFolderId: string,
  projectFolders: readonly FolderEntity[],
): Set<string> {
  const childrenByParent = buildChildrenByParent(projectFolders);
  const visited = new Set<string>([rootFolderId]);
  const queue: string[] = [rootFolderId];

  for (let head = 0; head < queue.length; head++) {
    const currentId = queue[head]!;
    const children = childrenByParent.get(currentId);
    if (!children) {
      continue;
    }
    for (const childId of children) {
      if (visited.has(childId)) {
        continue;
      }
      visited.add(childId);
      queue.push(childId);
    }
  }

  return visited;
}

export function isSameDeleteBatch(
  candidate: Date | null | undefined,
  rootDeletedAt: Date | null | undefined,
): boolean {
  if (!(candidate instanceof Date) || !(rootDeletedAt instanceof Date)) {
    return false;
  }
  const candidateMs = candidate.getTime();
  const rootMs = rootDeletedAt.getTime();
  if (!Number.isFinite(candidateMs) || !Number.isFinite(rootMs)) {
    return false;
  }
  return Math.abs(candidateMs - rootMs) <= CASCADE_DELETE_BATCH_WINDOW_MS;
}

function toUploadUpsertPayload(upload: UploadEntity): Record<string, unknown> {
  return {
    id: upload.id,
    key: upload.key,
    url: upload.url,
    filename: upload.filename,
    mimeType: upload.mimeType,
    size: upload.size,
    type: upload.type,
    context: upload.context,
    uploadedBy: upload.uploadedBy,
    documentId: upload.documentId,
    projectId: upload.projectId,
    folderId: upload.folderId,
    createdAt: upload.createdAt,
    updatedAt: upload.updatedAt,
    deletedAt: null,
  };
}

async function appendCascadeDeleteOutbox(
  ctx: PluginSetupContext,
  params: {
    organizationId: string;
    projectId: string;
    deletedAt: Date;
    actorId: string;
    childFolderIds: readonly string[];
    docs: readonly DocumentEntity[];
    uploads: readonly UploadEntity[];
  },
): Promise<void> {
  const outbox = ctx.adapters.outbox;
  if (!outbox) {
    return;
  }
  const appendDelete = (entityType: 'folder' | 'document' | 'upload', id: string) =>
    outbox.append({
      workspaceId: params.organizationId,
      entityType,
      entityId: id,
      operation: 'delete',
      payload: {
        id,
        projectId: params.projectId,
        deletedAt: params.deletedAt,
      },
      actorId: params.actorId,
    });

  for (const childId of params.childFolderIds) {
    await appendDelete('folder', childId);
  }
  for (const doc of params.docs) {
    await appendDelete('document', doc.id);
  }
  for (const upload of params.uploads) {
    await appendDelete('upload', upload.id);
  }
}

async function appendCascadeRestoreOutbox(
  ctx: PluginSetupContext,
  params: {
    organizationId: string;
    actorId: string;
    childFolders: readonly FolderEntity[];
    docs: readonly DocumentEntity[];
    uploads: readonly UploadEntity[];
  },
): Promise<void> {
  const outbox = ctx.adapters.outbox;
  if (!outbox) {
    return;
  }
  for (const child of params.childFolders) {
    await outbox.append({
      workspaceId: params.organizationId,
      entityType: 'folder',
      entityId: child.id,
      operation: 'upsert',
      payload: { ...child },
      actorId: params.actorId,
    });
  }
  for (const doc of params.docs) {
    await outbox.append({
      workspaceId: params.organizationId,
      entityType: 'document',
      entityId: doc.id,
      operation: 'upsert',
      payload: { ...doc },
      actorId: params.actorId,
    });
  }
  for (const upload of params.uploads) {
    await outbox.append({
      workspaceId: params.organizationId,
      entityType: 'upload',
      entityId: upload.id,
      operation: 'upsert',
      payload: toUploadUpsertPayload(upload),
      actorId: params.actorId,
    });
  }
}

async function handleDeleteFolder(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<FolderEntity> {
  const { folders, projects, memberships, documents, uploads } = ctx.adapters.repos;
  const { folder, organizationId } = await requireFolderWithOrg(
    folders,
    projects,
    id,
    false,
  );
  if (actor.readOnly) {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }
  const member = await memberships.findMember(organizationId, actor.userId);
  if (!member) {
    throw new UnauthorizedError(
      'Unauthorized: You are not a member of this workspace',
    );
  }
  if (!canAuthorOrAdminAct(member.role, actor.userId, folder.authorId)) {
    throw new UnauthorizedError(
      'Unauthorized: You can only delete your own folders',
    );
  }

  const deletedAt = ctx.adapters.clock.now();
  const projectFolders = await folders.list({
    projectId: folder.projectId,
    includeDeleted: false,
  });
  const subtreeFolderIds = collectDescendantFolderIds(folder.id, projectFolders);
  const childFolderIds = Array.from(subtreeFolderIds).filter(
    (folderId) => folderId !== folder.id,
  );

  const projectDocs = await documents.list({
    workspaceId: organizationId,
    projectId: folder.projectId,
  });
  const targetDocs = projectDocs.filter(
    (doc) => doc.folderId !== null && subtreeFolderIds.has(doc.folderId),
  );
  const targetDocIds = new Set(targetDocs.map((doc) => doc.id));

  const projectUploads = await uploads.listByProject(folder.projectId);
  const targetUploads = projectUploads.filter(
    (u) =>
      (u.folderId !== null && subtreeFolderIds.has(u.folderId)) ||
      (u.documentId !== null && targetDocIds.has(u.documentId)),
  );

  const deletedRoot = await ctx.adapters.unitOfWork.run(async (tx) => {
    for (const doc of targetDocs) {
      await tx.documents.softDelete(doc.id, deletedAt);
    }
    for (const upload of targetUploads) {
      await tx.uploads.softDelete(upload.id, deletedAt);
    }
    for (const childId of childFolderIds) {
      await tx.folders.softDelete(childId, deletedAt);
    }
    return tx.folders.softDelete(folder.id, deletedAt);
  });

  await appendCascadeDeleteOutbox(ctx, {
    organizationId,
    projectId: folder.projectId,
    deletedAt,
    actorId: actor.userId,
    childFolderIds,
    docs: targetDocs,
    uploads: targetUploads,
  });

  return deletedRoot;
}

async function handleRestoreFolder(
  ctx: PluginSetupContext,
  id: string,
  actor: ActorContext,
): Promise<FolderEntity> {
  const { folders, projects, memberships, documents, uploads } = ctx.adapters.repos;
  const { folder, organizationId } = await requireFolderWithOrg(
    folders,
    projects,
    id,
    true,
  );
  if (actor.readOnly) {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }
  const member = await memberships.findMember(organizationId, actor.userId);
  if (!member) {
    throw new UnauthorizedError(
      'Unauthorized: You are not a member of this workspace',
    );
  }
  if (!hasMinimumRole(member.role, 'admin')) {
    throw new UnauthorizedError(
      'Unauthorized: Only workspace owners and admins can restore folders',
    );
  }

  const rootDeletedAt = folder.deletedAt;
  const allProjectFolders = await folders.list({
    projectId: folder.projectId,
    includeDeleted: true,
  });
  const subtreeFolderIds = collectDescendantFolderIds(
    folder.id,
    allProjectFolders,
  );
  const childFoldersToRestore = allProjectFolders.filter(
    (f) =>
      f.id !== folder.id &&
      subtreeFolderIds.has(f.id) &&
      isSameDeleteBatch(f.deletedAt, rootDeletedAt),
  );

  const deletedDocs = await documents.listDeletedByWorkspace(
    organizationId,
    new Date(0),
  );
  const docsToRestore = deletedDocs.filter(
    (doc) =>
      doc.folderId !== null &&
      subtreeFolderIds.has(doc.folderId) &&
      isSameDeleteBatch(doc.deletedAt, rootDeletedAt),
  );
  const restoredDocIds = new Set(docsToRestore.map((doc) => doc.id));

  const deletedUploads = await uploads.listDeletedByWorkspace(organizationId);
  const uploadsToRestore = deletedUploads.filter(
    (u) =>
      ((u.folderId !== null && subtreeFolderIds.has(u.folderId)) ||
        (u.documentId !== null && restoredDocIds.has(u.documentId))) &&
      isSameDeleteBatch(u.deletedAt, rootDeletedAt),
  );

  const { restoredRoot, restoredChildFolders, restoredDocs } =
    await ctx.adapters.unitOfWork.run(async (tx) => {
      const root = await tx.folders.restore(folder.id);
      const childFolders: FolderEntity[] = [];
      for (const child of childFoldersToRestore) {
        childFolders.push(await tx.folders.restore(child.id));
      }
      const docs: DocumentEntity[] = [];
      for (const doc of docsToRestore) {
        docs.push(await tx.documents.restore(doc.id));
      }
      for (const upload of uploadsToRestore) {
        await tx.uploads.restore(upload.id);
      }
      return {
        restoredRoot: root,
        restoredChildFolders: childFolders,
        restoredDocs: docs,
      };
    });

  await appendCascadeRestoreOutbox(ctx, {
    organizationId,
    actorId: actor.userId,
    childFolders: restoredChildFolders,
    docs: restoredDocs,
    uploads: uploadsToRestore,
  });

  return restoredRoot;
}

export async function isFolderDescendant(
  folders: FolderRepository,
  ancestorId: string,
  potentialDescendantId: string,
): Promise<boolean> {
  const visited = new Set<string>();
  let currentId: string | null = potentialDescendantId;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const parentId = await folders.findParentId(currentId);
    if (!parentId) {
      return false;
    }
    if (parentId === ancestorId) {
      return true;
    }
    currentId = parentId;
  }

  return false;
}

async function requireFolderWithOrg(
  folders: FolderRepository,
  projects: ProjectRepository,
  id: string,
  includeDeleted: boolean,
): Promise<{ folder: FolderEntity; organizationId: string }> {
  const folder = await folders.findById(id, {
    includeDeleted,
    includeProject: true,
  });
  if (!folder) {
    throw new NotFoundError('Folder not found');
  }
  const organizationId =
    folder.project?.organizationId ??
    (await projects.findById(folder.projectId, { includeDeleted: true }))
      ?.organizationId;
  if (!organizationId) {
    throw new NotFoundError('Project not found');
  }
  return { folder, organizationId };
}

async function assertMemberWithCustomMessages(
  memberships: MembershipRepository,
  organizationId: string,
  actor: ActorContext,
  notMemberMessage: string,
  viewerForbiddenMessage: string,
): Promise<string | null> {
  if (actor.readOnly) {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }
  const member = await memberships.findMember(organizationId, actor.userId);
  if (!member) {
    throw new UnauthorizedError(notMemberMessage);
  }
  if (!hasMinimumRole(member.role, 'member')) {
    throw new ForbiddenError(viewerForbiddenMessage);
  }
  return member.role;
}

function registerFolderQueries(ctx: PluginSetupContext): void {
  const { folders, projects, memberships } = ctx.adapters.repos;

  ctx.registerQuery<z.infer<typeof listByProjectInputSchema>, FolderEntity[]>({
    name: 'folders.listByProject',
    inputSchema: listByProjectInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      const project = await projects.findById(input.projectId, {
        includeDeleted: false,
      });
      if (!project) {
        throw new NotFoundError('Project not found');
      }
      const member = await memberships.findMember(
        project.organizationId,
        actor.userId,
      );
      if (!member) {
        throw new UnauthorizedError('Unauthorized access to project folders');
      }
      return folders.list({
        projectId: input.projectId,
        skip: input.skip,
        take: input.take,
        includeDeleted: input.includeDeleted ?? false,
      });
    },
  });

  ctx.registerQuery<z.infer<typeof listFoldersInputSchema>, FolderEntity[]>({
    name: 'folders.list',
    inputSchema: listFoldersInputSchema,
    handler: async (input) => folders.list(input),
  });

  ctx.registerQuery<z.infer<typeof getFolderByIdInputSchema>, FolderEntity>({
    name: 'folders.getById',
    inputSchema: getFolderByIdInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      const { folder, organizationId } = await requireFolderWithOrg(
        folders,
        projects,
        input.id,
        input.includeDeleted ?? false,
      );
      await assertWorkspaceRole(memberships, organizationId, actor, 'viewer');
      return folder;
    },
  });

  ctx.registerQuery<z.infer<typeof workspaceIdInputSchema>, FolderEntity[]>({
    name: 'folders.listDeleted',
    inputSchema: workspaceIdInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertWorkspaceRole(memberships, input.workspaceId, actor, 'admin', {
        forbiddenMessage:
          'Only workspace owners and admins are authorized for this action',
      });
      const since = new Date(
        ctx.adapters.clock.now().getTime() - FOLDER_TRASH_RETENTION_MS,
      );
      return folders.listDeletedByWorkspace(input.workspaceId, since);
    },
  });

  ctx.registerQuery<z.infer<typeof isDescendantInputSchema>, boolean>({
    name: 'folders.isDescendant',
    inputSchema: isDescendantInputSchema,
    handler: async (input) =>
      isFolderDescendant(folders, input.ancestorId, input.potentialDescendantId),
  });
}

function registerFolderCommands(ctx: PluginSetupContext): void {
  const { folders, projects, memberships } = ctx.adapters.repos;

  ctx.registerCommand<z.infer<typeof createFolderInputSchema>, FolderEntity>({
    name: 'folders.create',
    inputSchema: createFolderInputSchema,
    syncEntity: 'folder',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      const project = await projects.findById(input.projectId, {
        includeDeleted: false,
      });
      if (!project) {
        throw new NotFoundError('Project not found');
      }
      await assertWorkspaceRole(memberships, project.organizationId, actor, 'member', {
        forbiddenMessage:
          'Forbidden: Viewers cannot create folders in this workspace',
      });
      return folders.create({
        name: input.name,
        authorId: actor.userId,
        projectId: input.projectId,
        parentId: input.parentId ?? null,
      });
    },
  });

  ctx.registerCommand<z.infer<typeof updateFolderInputSchema>, FolderEntity>({
    name: 'folders.update',
    inputSchema: updateFolderInputSchema,
    syncEntity: 'folder',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      const { organizationId } = await requireFolderWithOrg(
        folders,
        projects,
        input.id,
        false,
      );
      await assertWorkspaceRole(memberships, organizationId, actor, 'member', {
        forbiddenMessage:
          'Forbidden: Viewers cannot update folders in this workspace',
      });
      const { id, ...patch } = input;
      return folders.update(id, patch);
    },
  });

  ctx.registerCommand<z.infer<typeof renameFolderInputSchema>, FolderEntity>({
    name: 'folders.rename',
    inputSchema: renameFolderInputSchema,
    syncEntity: 'folder',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      const { organizationId } = await requireFolderWithOrg(
        folders,
        projects,
        input.id,
        false,
      );
      await assertMemberWithCustomMessages(
        memberships,
        organizationId,
        actor,
        'Unauthorized',
        'Forbidden: Viewers cannot rename folders in this workspace',
      );
      return folders.update(input.id, { name: input.name });
    },
  });

  ctx.registerCommand<z.infer<typeof moveFolderInputSchema>, FolderEntity>({
    name: 'folders.move',
    inputSchema: moveFolderInputSchema,
    syncEntity: 'folder',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      const { organizationId } = await requireFolderWithOrg(
        folders,
        projects,
        input.id,
        false,
      );
      await assertMemberWithCustomMessages(
        memberships,
        organizationId,
        actor,
        'Unauthorized',
        'Forbidden: Viewers cannot move folders in this workspace',
      );
      if (
        input.parentId !== null &&
        (input.parentId === input.id ||
          (await isFolderDescendant(folders, input.id, input.parentId)))
      ) {
        throw new ValidationError('Cannot move folder into itself');
      }
      return folders.update(input.id, { parentId: input.parentId });
    },
  });

  ctx.registerCommand<z.infer<typeof idInputSchema>, FolderEntity>({
    name: 'folders.delete',
    inputSchema: idInputSchema,
    syncEntity: 'folder',
    syncOperation: 'delete',
    extractSyncRecord: (input, output) => ({
      entityId: input.id,
      operation: 'delete',
      payload: {
        id: input.id,
        projectId: output.projectId,
        deletedAt: output.deletedAt,
      },
    }),
    handler: (input, actor) => handleDeleteFolder(ctx, input.id, actor),
  });

  ctx.registerCommand<z.infer<typeof idInputSchema>, FolderEntity>({
    name: 'folders.restore',
    inputSchema: idInputSchema,
    syncEntity: 'folder',
    syncOperation: 'upsert',
    handler: (input, actor) => handleRestoreFolder(ctx, input.id, actor),
  });

  ctx.registerCommand<z.infer<typeof emptyInputSchema>, number>({
    name: 'folders.purgeExpired',
    inputSchema: emptyInputSchema,
    handler: async () => {
      const cutoff = new Date(
        ctx.adapters.clock.now().getTime() - FOLDER_TRASH_RETENTION_MS,
      );
      return folders.purgeExpired(cutoff);
    },
  });
}

export function createFoldersPlugin(): LogyxPlugin {
  return {
    id: 'core.folders',
    name: 'Logyx Folders',
    version: '0.1.0',
    permissions: [
      'persistence:folders',
      'persistence:projects',
      'persistence:organizations',
      'persistence:documents',
      'persistence:uploads',
      'persistence:uow',
      'outbox',
    ],
    setup(ctx): void {
      registerFolderQueries(ctx);
      registerFolderCommands(ctx);
    },
  };
}
