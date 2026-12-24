import type { z } from 'zod';
import type { KanbanColumnEntity } from '../../domain/entities.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  assertCanAccessColumn,
  assertCanAccessProject,
} from './kanban.helpers.js';
import {
  createColumnInputSchema,
  idOnlySchema,
  moveColumnInputSchema,
  updateColumnInputSchema,
} from './kanban.schemas.js';

export function registerKanbanColumnCommands(ctx: PluginSetupContext): void {
  const { repos, unitOfWork } = ctx.adapters;

  ctx.registerCommand<
    z.infer<typeof createColumnInputSchema>,
    KanbanColumnEntity
  >({
    name: 'kanban.createColumn',
    inputSchema: createColumnInputSchema,
    handler: async (input, actor) => {
      await assertCanAccessProject(repos, input.projectId, actor, 'member');
      const maxPos = await repos.kanbanColumns.getMaxPosition(input.projectId);
      return repos.kanbanColumns.create({
        name: input.name,
        projectId: input.projectId,
        position: (maxPos ?? -1) + 1,
      });
    },
  });

  ctx.registerCommand<
    z.infer<typeof updateColumnInputSchema>,
    KanbanColumnEntity
  >({
    name: 'kanban.updateColumn',
    inputSchema: updateColumnInputSchema,
    handler: async (input, actor) => {
      await assertCanAccessColumn(repos, input.id, actor, 'member');
      return repos.kanbanColumns.update(input.id, {
        name: input.name,
        ...(input.color !== undefined ? { color: input.color } : {}),
      });
    },
  });

  ctx.registerCommand<z.infer<typeof idOnlySchema>, boolean>({
    name: 'kanban.deleteColumn',
    inputSchema: idOnlySchema,
    handler: async (input, actor) => {
      await assertCanAccessColumn(repos, input.id, actor, 'member');
      await repos.kanbanColumns.delete(input.id);
      return true;
    },
  });

  ctx.registerCommand<
    z.infer<typeof moveColumnInputSchema>,
    KanbanColumnEntity
  >({
    name: 'kanban.moveColumn',
    inputSchema: moveColumnInputSchema,
    handler: async (input, actor) => {
      const { column } = await assertCanAccessColumn(
        repos,
        input.id,
        actor,
        'member',
      );
      if (column.position === input.position) {
        return column;
      }

      return unitOfWork.run(async (txRepos) => {
        if (column.position < input.position) {
          await txRepos.kanbanColumns.shiftPositions(
            column.projectId,
            { gt: column.position, lte: input.position },
            -1,
          );
        } else {
          await txRepos.kanbanColumns.shiftPositions(
            column.projectId,
            { gte: input.position, lt: column.position },
            1,
          );
        }
        return txRepos.kanbanColumns.update(input.id, {
          position: input.position,
        });
      });
    },
  });
}
