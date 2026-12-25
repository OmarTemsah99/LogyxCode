import { z } from 'zod';
import {
  assertWorkspaceRole,
  hasMinimumRole,
} from '../../auth/workspace-policy.js';
import type { ActorContext } from '../../auth/actor-context.js';
import type { ProjectEntity } from '../../domain/entities.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../errors/domain-errors.js';
import type { LogyxPlugin } from '../../kernel/types.js';
import type { MembershipRepository } from '../../ports/organization.repository.js';

export const MAX_ACTIVE_PROJECTS_PER_WORKSPACE = 5;
export const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

const listProjectsInputSchema = z.object({
  organizationId: z.string().min(1).optional(),
  skip: z.number().int().min(0).optional(),
  take: z.number().int().min(1).optional(),
  includeDeleted: z.boolean().optional(),
});

const listMyProjectsInputSchema = z.object({
  workspaceId: z.string().min(1),
  skip: z.number().int().min(0).optional(),
  take: z.number().int().min(1).optional(),
});

const getProjectByIdInputSchema = z.object({
  id: z.string().min(1),
  includeDeleted: z.boolean().optional(),
});

const workspaceIdInputSchema = z.object({
  workspaceId: z.string().min(1),
});

const projectIdInputSchema = z.object({
  projectId: z.string().min(1),
});

const idInputSchema = z.object({
  id: z.string().min(1),
});

const createProjectInputSchema = z.object({
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  position: z.number().int().optional(),
});

const updateProjectInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  position: z.number().int().optional(),
});

const renameProjectInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

const emptyInputSchema = z.object({});

async function assertProjectAdminWithUnauthorized(
  memberships: MembershipRepository,
  organizationId: string,
  actor: ActorContext,
  notMemberMessage: string,
  notAdminMessage: string,
): Promise<void> {
  if (actor.readOnly) {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }
  const member = await memberships.findMember(organizationId, actor.userId);
  if (!member) {
    throw new UnauthorizedError(notMemberMessage);
  }
  if (!hasMinimumRole(member.role, 'admin')) {
    throw new UnauthorizedError(notAdminMessage);
  }
}

export function createProjectsPlugin(): LogyxPlugin {
  return {
    id: 'core.projects',
    name: 'Logyx Projects',
    version: '0.1.0',
    permissions: ['persistence:projects', 'persistence:organizations'],
    setup(ctx): void {
      const { projects, memberships } = ctx.adapters.repos;

      const requireProject = async (
        id: string,
        includeDeleted: boolean,
      ): Promise<ProjectEntity> => {
        const project = await projects.findById(id, { includeDeleted });
        if (!project) {
          throw new NotFoundError('Project not found');
        }
        return project;
      };

      ctx.registerQuery<z.infer<typeof listProjectsInputSchema>, ProjectEntity[]>({
        name: 'projects.list',
        inputSchema: listProjectsInputSchema,
        handler: async (input) => projects.list(input),
      });

      ctx.registerQuery<z.infer<typeof listMyProjectsInputSchema>, ProjectEntity[]>({
        name: 'projects.listMine',
        inputSchema: listMyProjectsInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          await assertWorkspaceRole(memberships, input.workspaceId, actor, 'viewer');
          return projects.list({
            organizationId: input.workspaceId,
            skip: input.skip,
            take: input.take,
            includeDeleted: false,
          });
        },
      });

      ctx.registerQuery<z.infer<typeof getProjectByIdInputSchema>, ProjectEntity>({
        name: 'projects.getById',
        inputSchema: getProjectByIdInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          const project = await requireProject(input.id, input.includeDeleted ?? false);
          await assertWorkspaceRole(memberships, project.organizationId, actor, 'viewer');
          return project;
        },
      });

      ctx.registerQuery<z.infer<typeof workspaceIdInputSchema>, ProjectEntity[]>({
        name: 'projects.listDeleted',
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
            ctx.adapters.clock.now().getTime() - TRASH_RETENTION_MS,
          );
          return projects.listDeletedByWorkspace(input.workspaceId, since);
        },
      });

      ctx.registerQuery<z.infer<typeof projectIdInputSchema>, number>({
        name: 'projects.countDocuments',
        inputSchema: projectIdInputSchema,
        handler: async (input) => projects.countActiveDocuments(input.projectId),
      });

      ctx.registerCommand<z.infer<typeof createProjectInputSchema>, ProjectEntity>({
        name: 'projects.create',
        inputSchema: createProjectInputSchema,
        syncEntity: 'project',
        syncOperation: 'upsert',
        extractSyncRecord: (_input, output) => ({
          entityId: output.id,
          workspaceId: output.organizationId,
          operation: 'upsert',
          payload: { ...output },
        }),
        handler: async (input, actor) => {
          await assertWorkspaceRole(memberships, input.workspaceId, actor, 'admin', {
            forbiddenMessage:
              'Only workspace owners and admins are authorized for this action',
          });
          const activeCount = await projects.countActiveByWorkspace(input.workspaceId);
          if (activeCount >= MAX_ACTIVE_PROJECTS_PER_WORKSPACE) {
            throw new ForbiddenError(
              'Workspace limit reached. A workspace can only have up to 5 active projects.',
            );
          }
          return projects.create({
            name: input.name,
            authorId: actor.userId,
            organizationId: input.workspaceId,
            position: input.position,
          });
        },
      });

      ctx.registerCommand<z.infer<typeof updateProjectInputSchema>, ProjectEntity>({
        name: 'projects.update',
        inputSchema: updateProjectInputSchema,
        syncEntity: 'project',
        syncOperation: 'upsert',
        extractSyncRecord: (_input, output) => ({
          entityId: output.id,
          workspaceId: output.organizationId,
          operation: 'upsert',
          payload: { ...output },
        }),
        handler: async (input, actor) => {
          const project = await requireProject(input.id, false);
          await assertProjectAdminWithUnauthorized(
            memberships,
            project.organizationId,
            actor,
            'Unauthorized: You are not a member of this workspace',
            'Unauthorized: Only workspace owners and admins can update projects',
          );
          const { id, ...patch } = input;
          return projects.update(id, patch);
        },
      });

      ctx.registerCommand<z.infer<typeof renameProjectInputSchema>, ProjectEntity>({
        name: 'projects.rename',
        inputSchema: renameProjectInputSchema,
        syncEntity: 'project',
        syncOperation: 'upsert',
        extractSyncRecord: (_input, output) => ({
          entityId: output.id,
          workspaceId: output.organizationId,
          operation: 'upsert',
          payload: { ...output },
        }),
        handler: async (input, actor) => {
          const project = await requireProject(input.id, false);
          await assertProjectAdminWithUnauthorized(
            memberships,
            project.organizationId,
            actor,
            'Unauthorized',
            'Unauthorized: Only workspace owners and admins can rename projects',
          );
          return projects.update(input.id, { name: input.name });
        },
      });

      ctx.registerCommand<z.infer<typeof idInputSchema>, ProjectEntity>({
        name: 'projects.delete',
        inputSchema: idInputSchema,
        syncEntity: 'project',
        syncOperation: 'delete',
        extractSyncRecord: (input, output) => ({
          entityId: input.id,
          workspaceId: output.organizationId,
          operation: 'delete',
          payload: {
            id: input.id,
            organizationId: output.organizationId,
            deletedAt: output.deletedAt,
          },
        }),
        handler: async (input, actor) => {
          const project = await requireProject(input.id, false);
          await assertProjectAdminWithUnauthorized(
            memberships,
            project.organizationId,
            actor,
            'Unauthorized: You are not a member of this workspace',
            'Unauthorized: Only workspace owners and admins can delete projects',
          );
          return projects.softDelete(input.id, ctx.adapters.clock.now());
        },
      });

      ctx.registerCommand<z.infer<typeof idInputSchema>, ProjectEntity>({
        name: 'projects.restore',
        inputSchema: idInputSchema,
        syncEntity: 'project',
        syncOperation: 'upsert',
        extractSyncRecord: (_input, output) => ({
          entityId: output.id,
          workspaceId: output.organizationId,
          operation: 'upsert',
          payload: { ...output },
        }),
        handler: async (input, actor) => {
          const project = await requireProject(input.id, true);
          await assertProjectAdminWithUnauthorized(
            memberships,
            project.organizationId,
            actor,
            'Unauthorized: You are not a member of this workspace',
            'Unauthorized: Only workspace owners and admins can restore projects',
          );
          return projects.restore(input.id);
        },
      });

      ctx.registerCommand<z.infer<typeof emptyInputSchema>, number>({
        name: 'projects.purgeExpired',
        inputSchema: emptyInputSchema,
        handler: async () => {
          const cutoff = new Date(
            ctx.adapters.clock.now().getTime() - TRASH_RETENTION_MS,
          );
          return projects.purgeExpired(cutoff);
        },
      });
    },
  };
}
