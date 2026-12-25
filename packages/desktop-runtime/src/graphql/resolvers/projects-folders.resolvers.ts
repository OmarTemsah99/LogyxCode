import type { FolderEntity, ProjectEntity } from '@logyx/core';
import {
  runKernelCommand,
  runKernelQuery,
  toActorForWorkspace,
  type LocalGraphQLContext,
  type ResolverModule,
} from '../context.js';

interface CreateProjectInputShape {
  readonly name: string;
  readonly workspaceId: string;
}

interface UpdateProjectInputShape {
  readonly id: string;
  readonly name?: string;
}

interface RenameInputShape {
  readonly id: string;
  readonly name: string;
}

interface CreateFolderInputShape {
  readonly name: string;
  readonly projectId: string;
  readonly parentId?: string | null;
}

interface UpdateFolderInputShape {
  readonly id: string;
  readonly name?: string;
  readonly parentId?: string | null;
}

async function resolveAuthor(
  parent: { authorId: string; author?: unknown },
  context: LocalGraphQLContext,
): Promise<unknown> {
  if (parent.author) {
    return parent.author;
  }
  return context.runtime.persistence.repositories.users.findById(
    parent.authorId,
  );
}

export const projectsFoldersResolvers: ResolverModule = {
  Query: {
    myProjects: (_parent, args, context): Promise<ProjectEntity[]> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<ProjectEntity[]>(
        context,
        'projects.listMine',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
    project: (_parent, args, context): Promise<ProjectEntity | null> =>
      runKernelQuery<ProjectEntity | null>(context, 'projects.getById', {
        id: String(args.id),
        includeDeleted: false,
      }),
    deletedProjects: (_parent, args, context): Promise<ProjectEntity[]> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<ProjectEntity[]>(
        context,
        'projects.listDeleted',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
    myFolders: (_parent, args, context): Promise<FolderEntity[]> =>
      runKernelQuery<FolderEntity[]>(context, 'folders.listByProject', {
        projectId: String(args.projectId),
        includeDeleted: false,
      }),
    folder: (_parent, args, context): Promise<FolderEntity | null> =>
      runKernelQuery<FolderEntity | null>(context, 'folders.getById', {
        id: String(args.id),
        includeDeleted: false,
      }),
    deletedFolders: (_parent, args, context): Promise<FolderEntity[]> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<FolderEntity[]>(
        context,
        'folders.listDeleted',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
  },
  Mutation: {
    createProject: (_parent, args, context): Promise<ProjectEntity> => {
      const input = args.createProjectInput as CreateProjectInputShape;
      return runKernelCommand<ProjectEntity>(
        context,
        'projects.create',
        { workspaceId: input.workspaceId, name: input.name },
        toActorForWorkspace(context, input.workspaceId),
      );
    },
    renameProject: (_parent, args, context): Promise<ProjectEntity> => {
      const input = args.renameProjectInput as RenameInputShape;
      return runKernelCommand<ProjectEntity>(context, 'projects.rename', {
        id: input.id,
        name: input.name,
      });
    },
    updateProject: (_parent, args, context): Promise<ProjectEntity> => {
      const input = args.updateProjectInput as UpdateProjectInputShape;
      return runKernelCommand<ProjectEntity>(context, 'projects.update', {
        id: input.id,
        ...(input.name !== undefined ? { name: input.name } : {}),
      });
    },
    removeProject: (_parent, args, context): Promise<ProjectEntity> =>
      runKernelCommand<ProjectEntity>(context, 'projects.delete', {
        id: String(args.id),
      }),
    restoreProject: (_parent, args, context): Promise<ProjectEntity> =>
      runKernelCommand<ProjectEntity>(context, 'projects.restore', {
        id: String(args.id),
      }),
    createFolder: (_parent, args, context): Promise<FolderEntity> => {
      const input = args.createFolderInput as CreateFolderInputShape;
      return runKernelCommand<FolderEntity>(context, 'folders.create', {
        name: input.name,
        projectId: input.projectId,
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      });
    },
    renameFolder: (_parent, args, context): Promise<FolderEntity> => {
      const input = args.renameFolderInput as RenameInputShape;
      return runKernelCommand<FolderEntity>(context, 'folders.rename', {
        id: input.id,
        name: input.name,
      });
    },
    updateFolder: (_parent, args, context): Promise<FolderEntity> => {
      const input = args.updateFolderInput as UpdateFolderInputShape;
      return runKernelCommand<FolderEntity>(context, 'folders.update', {
        id: input.id,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      });
    },
    removeFolder: (_parent, args, context): Promise<FolderEntity> =>
      runKernelCommand<FolderEntity>(context, 'folders.delete', {
        id: String(args.id),
      }),
    moveFolder: (_parent, args, context): Promise<FolderEntity> =>
      runKernelCommand<FolderEntity>(context, 'folders.move', {
        id: String(args.id),
        parentId: (args.parentId as string | null | undefined) ?? null,
      }),
    restoreFolder: (_parent, args, context): Promise<FolderEntity> =>
      runKernelCommand<FolderEntity>(context, 'folders.restore', {
        id: String(args.id),
      }),
  },
  Types: {
    Project: {
      author: (parent, _args, context): Promise<unknown> =>
        resolveAuthor(parent as ProjectEntity, context),
      documentCount: async (parent, _args, context): Promise<number> => {
        const project = parent as ProjectEntity;
        const counts =
          await context.runtime.persistence.repositories.entityBatch.countActiveDocumentsByProjectIds(
            [project.id],
          );
        return counts[project.id] ?? 0;
      },
    },
    Folder: {
      author: (parent, _args, context): Promise<unknown> =>
        resolveAuthor(parent as FolderEntity, context),
    },
  },
};
