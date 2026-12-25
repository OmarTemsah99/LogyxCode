import { z } from 'zod';
import type { ThoughtBubbleEntity } from '../../domain/entities.js';
import { NotFoundError } from '../../errors/domain-errors.js';
import type { LogyxPlugin, PluginSetupContext } from '../../kernel/types.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import {
  assertBoardPermission,
  assertWritableActor,
  publishDocumentUpdated,
} from '../thoughts-board/board-helpers.js';

const getByIdInputSchema = z.object({
  id: z.string().min(1),
});

const createBubbleInputSchema = z.object({
  thoughtsBoardId: z.string().min(1),
  positionX: z.number(),
  positionY: z.number(),
  label: z.string().nullable().optional(),
  thoughtBubbleId: z.string().nullable().optional(),
});

const updateBubbleInputSchema = z.object({
  id: z.string().min(1),
  label: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  thoughtBubbleId: z.string().nullable().optional(),
});

const updateBubblePositionInputSchema = z.object({
  id: z.string().min(1),
  positionX: z.number(),
  positionY: z.number(),
  thoughtBubbleId: z.string().nullable().optional(),
});

const updateBubbleSizeInputSchema = z.object({
  id: z.string().min(1),
  width: z.number(),
  height: z.number(),
});

const deleteBubbleInputSchema = z.object({
  id: z.string().min(1),
  deleteFokeras: z.boolean(),
});

const deleteManyBubblesInputSchema = z.object({
  ids: z.array(z.string().min(1)),
  deleteFokeras: z.boolean(),
});

async function removeBubblesInTx(
  txRepos: CoreRepositories,
  bubbleIds: string[],
  deleteFokeras: boolean,
): Promise<void> {
  if (deleteFokeras) {
    await txRepos.fokeras.deleteByBubbleIds(bubbleIds);
  } else {
    await txRepos.fokeras.clearBubbleReference(bubbleIds);
  }
  await txRepos.thoughtBubbles.clearParentReference(bubbleIds);
  await txRepos.thoughtBubbles.deleteByIds(bubbleIds);
}

function registerThoughtBubbleQueries(ctx: PluginSetupContext): void {
  const { repos } = ctx.adapters;

  ctx.registerQuery<z.infer<typeof getByIdInputSchema>, ThoughtBubbleEntity>({
    name: 'thoughtBubble.getById',
    inputSchema: getByIdInputSchema,
    handler: async (input, actor) => {
      const bubble = await repos.thoughtBubbles.findById(input.id);
      if (!bubble) {
        throw new NotFoundError('Bubble not found');
      }
      await assertBoardPermission(
        repos,
        bubble.thoughtsBoardId,
        actor!.userId,
        'viewer',
      );
      return bubble;
    },
  });
}

function registerThoughtBubbleCommands(ctx: PluginSetupContext): void {
  const { repos, unitOfWork, events } = ctx.adapters;

  const requireBubbleForEdit = async (
    id: string,
    userId: string,
  ): Promise<ThoughtBubbleEntity> => {
    const bubble = await repos.thoughtBubbles.findById(id);
    if (!bubble) {
      throw new NotFoundError('Bubble not found');
    }
    await assertBoardPermission(repos, bubble.thoughtsBoardId, userId);
    return bubble;
  };

  ctx.registerCommand<
    z.infer<typeof createBubbleInputSchema>,
    ThoughtBubbleEntity
  >({
    name: 'thoughtBubble.create',
    inputSchema: createBubbleInputSchema,
    syncEntity: 'thoughtBubble',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await assertBoardPermission(repos, input.thoughtsBoardId, actor.userId);
      const created = await repos.thoughtBubbles.create({
        thoughtsBoardId: input.thoughtsBoardId,
        positionX: input.positionX,
        positionY: input.positionY,
        label: input.label ?? null,
        thoughtBubbleId: input.thoughtBubbleId ?? null,
        width: 600,
        height: 500,
      });
      await publishDocumentUpdated(events, input.thoughtsBoardId, actor);
      return created;
    },
  });

  ctx.registerCommand<
    z.infer<typeof updateBubbleInputSchema>,
    ThoughtBubbleEntity
  >({
    name: 'thoughtBubble.update',
    inputSchema: updateBubbleInputSchema,
    syncEntity: 'thoughtBubble',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireBubbleForEdit(input.id, actor.userId);
      const updated = await repos.thoughtBubbles.update(input.id, {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.thoughtBubbleId !== undefined
          ? { thoughtBubbleId: input.thoughtBubbleId }
          : {}),
      });
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<
    z.infer<typeof updateBubblePositionInputSchema>,
    ThoughtBubbleEntity
  >({
    name: 'thoughtBubble.updatePosition',
    inputSchema: updateBubblePositionInputSchema,
    syncEntity: 'thoughtBubble',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireBubbleForEdit(input.id, actor.userId);
      const updated = await repos.thoughtBubbles.update(input.id, {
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

  ctx.registerCommand<
    z.infer<typeof updateBubbleSizeInputSchema>,
    ThoughtBubbleEntity
  >({
    name: 'thoughtBubble.updateSize',
    inputSchema: updateBubbleSizeInputSchema,
    syncEntity: 'thoughtBubble',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await requireBubbleForEdit(input.id, actor.userId);
      const updated = await repos.thoughtBubbles.update(input.id, {
        width: input.width,
        height: input.height,
      });
      await publishDocumentUpdated(events, updated.thoughtsBoardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof deleteBubbleInputSchema>, boolean>({
    name: 'thoughtBubble.delete',
    inputSchema: deleteBubbleInputSchema,
    syncEntity: 'thoughtBubble',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: input.id,
      operation: 'delete',
      payload: { id: input.id, deleteFokeras: input.deleteFokeras },
    }),
    handler: async (input, actor) => {
      assertWritableActor(actor);
      const bubble = await requireBubbleForEdit(input.id, actor.userId);
      await unitOfWork.run(async (txRepos) => {
        await removeBubblesInTx(txRepos, [input.id], input.deleteFokeras);
      });
      await publishDocumentUpdated(events, bubble.thoughtsBoardId, actor);
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof deleteManyBubblesInputSchema>, boolean>({
    name: 'thoughtBubble.deleteMany',
    inputSchema: deleteManyBubblesInputSchema,
    syncEntity: 'thoughtBubble',
    syncOperation: 'delete',
    extractSyncRecord: (input) => {
      if (input.ids.length === 0) {
        return null;
      }
      return {
        entityId: input.ids[0]!,
        operation: 'delete',
        payload: { ids: input.ids, deleteFokeras: input.deleteFokeras },
      };
    },
    handler: async (input, actor) => {
      assertWritableActor(actor);
      if (input.ids.length === 0) {
        return true;
      }
      const bubbles = await repos.thoughtBubbles.findByIds(input.ids);
      const uniqueBoardIds = Array.from(
        new Set(bubbles.map((b) => b.thoughtsBoardId)),
      );
      await Promise.all(
        uniqueBoardIds.map((boardId) =>
          assertBoardPermission(repos, boardId, actor.userId),
        ),
      );
      await unitOfWork.run(async (txRepos) => {
        await removeBubblesInTx(txRepos, input.ids, input.deleteFokeras);
      });
      await Promise.all(
        uniqueBoardIds.map((boardId) =>
          publishDocumentUpdated(events, boardId, actor),
        ),
      );
      return true;
    },
  });
}

export function createThoughtBubblePlugin(): LogyxPlugin {
  return {
    id: 'core.thought-bubble',
    name: 'Logyx Thought Bubble',
    version: '0.1.0',
    permissions: [
      'persistence:thought-bubbles',
      'persistence:fokeras',
      'persistence:thoughts-boards',
      'persistence:projects',
      'persistence:organizations',
      'persistence:uow',
      'events',
    ],
    setup(ctx): void {
      registerThoughtBubbleQueries(ctx);
      registerThoughtBubbleCommands(ctx);
    },
  };
}
