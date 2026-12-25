import { z } from 'zod';
import { assertWorkspaceRole } from '../../auth/workspace-policy.js';
import type { FokeraEntity } from '../../domain/entities.js';
import { ForbiddenError, NotFoundError } from '../../errors/domain-errors.js';
import type { LogyxPlugin, PluginSetupContext } from '../../kernel/types.js';
import {
  assertBoardPermission,
  assertWritableActor,
  notifyBoardMembers,
  publishDocumentUpdated,
} from '../thoughts-board/board-helpers.js';
import { redStringSchema } from '../thoughts-board/board-schemas.js';

const listByWorkspaceInputSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1).optional(),
  includeContent: z.boolean().optional(),
});

const createFokeraInputSchema = z.object({
  thoughtsBoardId: z.string().min(1),
  positionX: z.number(),
  positionY: z.number(),
  name: z.string().nullable().optional(),
});

const updateNameInputSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
});

const updateContentInputSchema = z.object({
  id: z.string().min(1),
  content: z.unknown(),
});

const updatePositionInputSchema = z.object({
  id: z.string().min(1),
  positionX: z.number(),
  positionY: z.number(),
  thoughtBubbleId: z.string().nullable().optional(),
});

const updateSizeInputSchema = z.object({
  id: z.string().min(1),
  width: z.number(),
  height: z.number(),
});

const updateColorInputSchema = z.object({
  id: z.string().min(1),
  color: z.string().nullable().optional(),
});

const assignToBubbleInputSchema = z.object({
  id: z.string().min(1),
  thoughtBubbleId: z.string().nullable().optional(),
});

const deleteFokeraInputSchema = z.object({
  id: z.string().min(1),
  boardId: z.string().min(1),
  strings: z.array(redStringSchema),
});

const deleteManyFokerasInputSchema = z.object({
  ids: z.array(z.string().min(1)),
  boardId: z.string().min(1),
  strings: z.array(redStringSchema),
});

function registerFokeraQueries(ctx: PluginSetupContext): void {
  const { repos } = ctx.adapters;

  ctx.registerQuery<z.infer<typeof listByWorkspaceInputSchema>, FokeraEntity[]>({
    name: 'fokera.listByWorkspace',
    inputSchema: listByWorkspaceInputSchema,
    handler: async (input, actor) => {
      await assertWorkspaceRole(
        repos.memberships,
        input.workspaceId,
        actor!,
        'viewer',
      );
      return repos.fokeras.listByWorkspace({
        organizationId: input.workspaceId,
        projectId: input.projectId,
        includeContent: input.includeContent ?? false,
      });
    },
  });
}

function registerFokeraCommands(ctx: PluginSetupContext): void {
  const { repos, unitOfWork, docFormat, events, notifications } = ctx.adapters;

  const requireFokeraForEdit = async (
    id: string,
    userId: string,
  ): Promise<FokeraEntity> => {
    const fokera = await repos.fokeras.findById(id);
    if (!fokera) {
      throw new NotFoundError('Fokera not found');
    }
    await assertBoardPermission(repos, fokera.thoughtsBoardId, userId);
    return fokera;
  };

  const notifyFokeraUpdated = async (
    fokera: FokeraEntity,
    actorId: string,
  ): Promise<void> => {
    const board = await repos.thoughtsBoards.findById(fokera.thoughtsBoardId);
    if (!board) {
      return;
    }
    await notifyBoardMembers(repos, notifications, board, actorId, {
      type: 'FOKERA_UPDATED',
      action: 'updated',
      message: `updated ${fokera.name || 'a node'} in team thoughts`,
      metadata: { fokeraName: fokera.name },
    });
  };

  ctx.registerCommand<z.infer<typeof createFokeraInputSchema>, FokeraEntity>({
    name: 'fokera.create',
    inputSchema: createFokeraInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await assertBoardPermission(repos, input.thoughtsBoardId, actor.userId);
      const created = await repos.fokeras.create({
        thoughtsBoardId: input.thoughtsBoardId,
        positionX: input.positionX,
        positionY: input.positionY,
        name: input.name ?? null,
        width: 400,
        height: 300,
      });
      await publishDocumentUpdated(events, input.thoughtsBoardId, actor);
      return created;
    },
  });

  ctx.registerCommand<z.infer<typeof updateNameInputSchema>, FokeraEntity>({
    name: 'fokera.updateName',
    inputSchema: updateNameInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireFokeraForEdit(input.id, actor.userId);
      const updated = await repos.fokeras.update(input.id, { name: input.name });
      await notifyFokeraUpdated(updated, actor.userId);
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof updateContentInputSchema>, FokeraEntity>({
    name: 'fokera.updateContent',
    inputSchema: updateContentInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireFokeraForEdit(input.id, actor.userId);
      const sanitized = docFormat.sanitizeJson(input.content);
      const updated = await repos.fokeras.update(input.id, {
        content: sanitized,
      });
      await notifyFokeraUpdated(updated, actor.userId);
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof updatePositionInputSchema>, FokeraEntity>({
    name: 'fokera.updatePosition',
    inputSchema: updatePositionInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireFokeraForEdit(input.id, actor.userId);
      const updated = await repos.fokeras.update(input.id, {
        positionX: input.positionX,
        positionY: input.positionY,
        ...(input.thoughtBubbleId !== undefined
          ? { thoughtBubbleId: input.thoughtBubbleId }
          : {}),
      });
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof updateSizeInputSchema>, FokeraEntity>({
    name: 'fokera.updateSize',
    inputSchema: updateSizeInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireFokeraForEdit(input.id, actor.userId);
      const updated = await repos.fokeras.update(input.id, {
        width: input.width,
        height: input.height,
      });
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof updateColorInputSchema>, FokeraEntity>({
    name: 'fokera.updateColor',
    inputSchema: updateColorInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireFokeraForEdit(input.id, actor.userId);
      const updated = await repos.fokeras.update(input.id, {
        color: input.color ?? null,
      });
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof assignToBubbleInputSchema>, FokeraEntity>({
    name: 'fokera.assignToBubble',
    inputSchema: assignToBubbleInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireFokeraForEdit(input.id, actor.userId);
      const updated = await repos.fokeras.update(input.id, {
        thoughtBubbleId: input.thoughtBubbleId ?? null,
      });
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof deleteFokeraInputSchema>, boolean>({
    name: 'fokera.delete',
    inputSchema: deleteFokeraInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: input.id,
      operation: 'delete',
      payload: { id: input.id, boardId: input.boardId },
    }),
    handler: async (input, actor) => {
      assertWritableActor(actor);
      const fokera = await requireFokeraForEdit(input.id, actor.userId);
      if (fokera.thoughtsBoardId !== input.boardId) {
        throw new ForbiddenError('Fokera does not belong to the specified board');
      }
      await unitOfWork.run(async (txRepos) => {
        await txRepos.fokeras.deleteById(input.id);
        await txRepos.thoughtsBoards.update(input.boardId, {
          strings: input.strings,
        });
      });
      await publishDocumentUpdated(events, input.boardId, actor);
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof deleteManyFokerasInputSchema>, boolean>({
    name: 'fokera.deleteMany',
    inputSchema: deleteManyFokerasInputSchema,
    syncEntity: 'fokera',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: input.boardId,
      operation: 'delete',
      payload: { ids: input.ids, boardId: input.boardId },
    }),
    handler: async (input, actor) => {
      assertWritableActor(actor);
      const uniqueIds = Array.from(new Set(input.ids));
      const fokeras = await repos.fokeras.findByIds(uniqueIds);
      if (fokeras.length !== uniqueIds.length) {
        throw new NotFoundError('One or more Fokeras not found');
      }
      await assertBoardPermission(repos, input.boardId, actor.userId);
      const hasForeign = fokeras.some((f) => f.thoughtsBoardId !== input.boardId);
      if (hasForeign) {
        throw new ForbiddenError(
          'One or more Fokeras do not belong to the specified board',
        );
      }
      await unitOfWork.run(async (txRepos) => {
        await txRepos.fokeras.deleteByIds(uniqueIds);
        await txRepos.thoughtsBoards.update(input.boardId, {
          strings: input.strings,
        });
      });
      await publishDocumentUpdated(events, input.boardId, actor);
      return true;
    },
  });
}

export function createFokeraPlugin(): LogyxPlugin {
  return {
    id: 'core.fokera',
    name: 'Logyx Fokera',
    version: '0.1.0',
    permissions: [
      'persistence:fokeras',
      'persistence:thoughts-boards',
      'persistence:projects',
      'persistence:organizations',
      'persistence:uow',
      'docFormat',
      'events',
      'notifications',
    ],
    setup(ctx): void {
      registerFokeraQueries(ctx);
      registerFokeraCommands(ctx);
    },
  };
}
