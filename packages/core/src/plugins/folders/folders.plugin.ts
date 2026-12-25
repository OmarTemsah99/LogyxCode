import { z } from 'zod';
import {
  assertWorkspaceRole,
  canAuthorOrAdminAct,
  hasMinimumRole,
} from '../../auth/workspace-policy.js';
import type { ActorContext } from '../../auth/actor-context.js';
import type { FolderEntity } from '../../domain/entities.js';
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
    handler: async (input, actor) => {
      const { folder, organizationId } = await requireFolderWithOrg(
        folders,
        projects,
        input.id,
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
      return folders.softDelete(input.id, ctx.adapters.clock.now());
    },
  });

  ctx.registerCommand<z.infer<typeof idInputSchema>, FolderEntity>({
    name: 'folders.restore',
    inputSchema: idInputSchema,
    syncEntity: 'folder',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      const { organizationId } = await requireFolderWithOrg(
        folders,
        projects,
        input.id,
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
      return folders.restore(input.id);
    },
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
    ],
    setup(ctx): void {
      registerFolderQueries(ctx);
      registerFolderCommands(ctx);
    },
  };
}
