import type {
  ResolvedWorkspaceResource,
  UploadEntity,
  UploadWithRelations,
  WorkspaceContextSnapshot,
  WorkspaceSearchResult,
} from '@logyx/core';
import {
  runKernelCommand,
  runKernelQuery,
  toActorForWorkspace,
  type ResolverModule,
} from '../context.js';

interface UpdateUploadInputShape {
  readonly id: string;
  readonly filename?: string;
  readonly folderId?: string | null;
}

function optionalField<T>(
  key: string,
  value: T | undefined,
): Record<string, T> {
  return value !== undefined ? { [key]: value } : {};
}

export const uploadsTrashSearchResolvers: ResolverModule = {
  Query: {
    documentAttachments: (_parent, args, context): Promise<UploadEntity[]> =>
      runKernelQuery<UploadEntity[]>(context, 'uploads.documentAttachments', {
        documentId: String(args.documentId),
      }),
    projectAttachments: (_parent, args, context): Promise<UploadEntity[]> =>
      runKernelQuery<UploadEntity[]>(context, 'uploads.projectAttachments', {
        projectId: String(args.projectId),
      }),
    deletedUploads: (
      _parent,
      args,
      context,
    ): Promise<UploadWithRelations[]> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<UploadWithRelations[]>(
        context,
        'uploads.deleted',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
    searchWorkspace: (
      _parent,
      args,
      context,
    ): Promise<WorkspaceSearchResult[]> => {
      const workspaceId = args.workspaceId
        ? String(args.workspaceId)
        : undefined;
      return runKernelQuery<WorkspaceSearchResult[]>(
        context,
        'search.workspace',
        {
          query: String(args.query),
          ...optionalField('workspaceId', workspaceId),
          ...optionalField('type', args.type ? String(args.type) : undefined),
          ...optionalField(
            'limit',
            typeof args.limit === 'number' ? args.limit : undefined,
          ),
        },
        toActorForWorkspace(context, workspaceId),
      );
    },
    resolveResource: (
      _parent,
      args,
      context,
    ): Promise<ResolvedWorkspaceResource | null> => {
      const workspaceId = args.workspaceId
        ? String(args.workspaceId)
        : undefined;
      return runKernelQuery<ResolvedWorkspaceResource | null>(
        context,
        'search.resolveResource',
        {
          hint: String(args.hint),
          type: String(args.type),
          ...optionalField(
            'projectId',
            args.projectId ? String(args.projectId) : undefined,
          ),
          ...optionalField('workspaceId', workspaceId),
        },
        toActorForWorkspace(context, workspaceId),
      );
    },
    workspaceContext: (
      _parent,
      _args,
      context,
    ): Promise<WorkspaceContextSnapshot> =>
      runKernelQuery<WorkspaceContextSnapshot>(
        context,
        'search.workspaceContext',
        {},
      ),
  },
  Mutation: {
    getUploadUrl: (_parent, args, context): Promise<unknown> => {
      const workspaceId = args.workspaceId
        ? String(args.workspaceId)
        : undefined;
      return runKernelCommand<unknown>(
        context,
        'uploads.getUploadUrl',
        {
          filename: String(args.filename),
          mimeType: String(args.mimeType),
          size: Number(args.size),
          context: String(args.context),
          ...optionalField('workspaceId', workspaceId),
        },
        toActorForWorkspace(context, workspaceId),
      );
    },
    confirmUpload: (_parent, args, context): Promise<UploadEntity> =>
      runKernelCommand<UploadEntity>(context, 'uploads.confirmUpload', {
        key: String(args.key),
        context: String(args.context),
        filename: String(args.filename),
        mimeType: String(args.mimeType),
        size: Number(args.size),
        ...optionalField(
          'documentId',
          args.documentId ? String(args.documentId) : undefined,
        ),
        ...optionalField(
          'projectId',
          args.projectId ? String(args.projectId) : undefined,
        ),
      }),
    updateUpload: (_parent, args, context): Promise<UploadEntity> => {
      const input = args.input as UpdateUploadInputShape;
      return runKernelCommand<UploadEntity>(context, 'uploads.update', {
        id: input.id,
        ...optionalField('filename', input.filename),
        ...optionalField('folderId', input.folderId),
      });
    },
    deleteUpload: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'uploads.delete', {
        id: String(args.id),
      }),
    restoreUpload: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'uploads.restore', {
        id: String(args.id),
      }),
    hardDeleteUpload: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'uploads.hardDelete', {
        id: String(args.id),
      }),
    hardDeleteDocument: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'uploads.hardDeleteDocument', {
        id: String(args.id),
      }),
    hardDeleteFolder: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'uploads.hardDeleteFolder', {
        id: String(args.id),
      }),
    hardDeleteProject: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'uploads.hardDeleteProject', {
        id: String(args.id),
      }),
    emptyAllTrash: (_parent, args, context): Promise<number> => {
      const workspaceId = args.workspaceId
        ? String(args.workspaceId)
        : context.workspaceId;
      return runKernelCommand<number>(
        context,
        'uploads.emptyTrash',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
  },
  Types: {
    Upload: {
      user: (parent, _args, context): Promise<unknown> => {
        const upload = parent as UploadWithRelations;
        if (upload.user) {
          return Promise.resolve(upload.user);
        }
        return context.runtime.persistence.repositories.users.findById(
          upload.uploadedBy,
        );
      },
    },
  },
};
