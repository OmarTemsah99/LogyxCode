import { z } from 'zod';
import { assertProjectAccess } from '../../auth/workspace-policy.js';
import {
  BoardType,
  type FokeraEntity,
  type RedStringRecord,
  type ThoughtBubbleEntity,
  type ThoughtsBoardEntity,
} from '../../domain/entities.js';
import { ForbiddenError, NotFoundError } from '../../errors/domain-errors.js';
import type { LogyxPlugin, PluginSetupContext } from '../../kernel/types.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import type { IdGeneratorPort } from '../../ports/runtime.port.js';
import {
  assertBoardPermission,
  assertWritableActor,
  getOrCreateTeamBoardRecord,
  notifyBoardMembers,
  publishDocumentUpdated,
} from './board-helpers.js';
import { redStringSchema } from './board-schemas.js';
import { transferPersonalBoardElements } from './board-transfer.js';

const projectIdInputSchema = z.object({
  projectId: z.string().min(1),
});

const emptyInputSchema = z.object({});

const findByShareTokenInputSchema = z.object({
  shareToken: z.string().min(1),
});

const checkPermissionInputSchema = z.object({
  boardId: z.string().min(1),
  minRole: z.enum(['owner', 'admin', 'member', 'viewer']).optional(),
});

const togglePublicInputSchema = z.object({
  boardId: z.string().min(1),
  isPublic: z.boolean(),
});

const updateStringsInputSchema = z.object({
  boardId: z.string().min(1),
  strings: z.array(redStringSchema),
});

const clearBoardInputSchema = z.object({
  boardId: z.string().min(1),
});

const importFromPersonalInputSchema = z.object({
  targetProjectId: z.string().min(1),
  fokeraIds: z.array(z.string().min(1)).optional(),
  bubbleIds: z.array(z.string().min(1)).optional(),
});

function sortBubblesByHierarchy(
  bubbles: readonly ThoughtBubbleEntity[],
): ThoughtBubbleEntity[] {
  const byId = new Map(bubbles.map((b) => [b.id, b]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const sorted: ThoughtBubbleEntity[] = [];

  const visit = (id: string): void => {
    if (visited.has(id) || visiting.has(id)) {
      return;
    }
    const bubble = byId.get(id);
    if (!bubble) {
      return;
    }
    visiting.add(id);
    if (bubble.thoughtBubbleId) {
      visit(bubble.thoughtBubbleId);
    }
    visiting.delete(id);
    visited.add(id);
    sorted.push(bubble);
  };

  for (const bubble of bubbles) {
    visit(bubble.id);
  }
  return sorted;
}

function collectDescendantBubbleIds(
  allBubbles: readonly ThoughtBubbleEntity[],
  rootBubbleIds: readonly string[],
): Set<string> {
  const childrenByParent = new Map<string, ThoughtBubbleEntity[]>();
  for (const bubble of allBubbles) {
    if (!bubble.thoughtBubbleId) {
      continue;
    }
    const children = childrenByParent.get(bubble.thoughtBubbleId) ?? [];
    children.push(bubble);
    childrenByParent.set(bubble.thoughtBubbleId, children);
  }

  const selected = new Set<string>(rootBubbleIds);
  const stack = [...rootBubbleIds];
  while (stack.length > 0) {
    const currentId = stack.pop();
    if (!currentId) {
      continue;
    }
    for (const child of childrenByParent.get(currentId) ?? []) {
      if (!selected.has(child.id)) {
        selected.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return selected;
}

function selectLegacyEntities(
  allBubbles: readonly ThoughtBubbleEntity[],
  allPersonalFokeras: readonly FokeraEntity[],
  fokeraIds?: string[],
  bubbleIds?: string[],
): { bubblesToClone: ThoughtBubbleEntity[]; fokerasToClone: FokeraEntity[] } {
  const legacyFokeras = allPersonalFokeras.filter((f) => !f.elementId);
  const hasFokeraFilter = Boolean(fokeraIds && fokeraIds.length > 0);
  const hasBubbleFilter = Boolean(bubbleIds && bubbleIds.length > 0);
  if (!hasFokeraFilter && !hasBubbleFilter) {
    return {
      bubblesToClone: [...allBubbles],
      fokerasToClone: legacyFokeras,
    };
  }

  const selectedFokeras = new Set<string>(fokeraIds ?? []);
  const selectedBubbles = hasBubbleFilter
    ? collectDescendantBubbleIds(allBubbles, bubbleIds ?? [])
    : new Set<string>();

  for (const fokera of allPersonalFokeras) {
    if (fokera.thoughtBubbleId && selectedBubbles.has(fokera.thoughtBubbleId)) {
      selectedFokeras.add(fokera.id);
    }
  }

  return {
    bubblesToClone: allBubbles.filter((b) => selectedBubbles.has(b.id)),
    fokerasToClone: legacyFokeras.filter((f) => selectedFokeras.has(f.id)),
  };
}

function remapClonedStrings(
  personalStrings: readonly RedStringRecord[],
  fokeraMap: ReadonlyMap<string, string>,
): RedStringRecord[] {
  const cloned: RedStringRecord[] = [];
  for (const str of personalStrings) {
    const fromId = str.fromFokeraId ? fokeraMap.get(str.fromFokeraId) : undefined;
    const toId = str.toFokeraId ? fokeraMap.get(str.toFokeraId) : undefined;
    if (!fromId || !toId) {
      continue;
    }
    cloned.push({
      ...str,
      id: `edge-${fromId}-${toId}`,
      fromFokeraId: fromId,
      toFokeraId: toId,
    });
  }
  return cloned;
}

async function executeLegacyImport(
  txRepos: CoreRepositories,
  ids: IdGeneratorPort,
  personalBoard: ThoughtsBoardEntity,
  targetBoard: ThoughtsBoardEntity,
  fokeraIds?: string[],
  bubbleIds?: string[],
): Promise<ThoughtsBoardEntity> {
  const allBubbles = await txRepos.thoughtBubbles.listByBoard(personalBoard.id);
  const allPersonalFokeras = await txRepos.fokeras.listByBoard(personalBoard.id);
  const { bubblesToClone, fokerasToClone } = selectLegacyEntities(
    allBubbles,
    allPersonalFokeras,
    fokeraIds,
    bubbleIds,
  );

  const currentTargetBoard =
    (await txRepos.thoughtsBoards.findById(targetBoard.id)) ?? targetBoard;
  const existingStrings = Array.isArray(currentTargetBoard.strings)
    ? (currentTargetBoard.strings as RedStringRecord[])
    : [];
  const personalStrings = Array.isArray(personalBoard.strings)
    ? (personalBoard.strings as RedStringRecord[])
    : [];

  const bubbleMap = new Map<string, string>();
  const sortedBubbles = sortBubblesByHierarchy(bubblesToClone);
  const newBubbles = sortedBubbles.map((bubble) => {
    const newId = ids.cuid();
    const parentId = bubble.thoughtBubbleId
      ? (bubbleMap.get(bubble.thoughtBubbleId) ?? null)
      : null;
    bubbleMap.set(bubble.id, newId);
    return {
      id: newId,
      thoughtsBoardId: targetBoard.id,
      label: bubble.label,
      color: bubble.color,
      positionX: bubble.positionX,
      positionY: bubble.positionY,
      width: bubble.width,
      height: bubble.height,
      thoughtBubbleId: parentId,
    };
  });
  if (newBubbles.length > 0) {
    await txRepos.thoughtBubbles.createMany(newBubbles);
  }

  const fokeraMap = new Map<string, string>();
  const newFokeras = fokerasToClone.map((fokera) => {
    const newId = ids.cuid();
    fokeraMap.set(fokera.id, newId);
    return {
      id: newId,
      thoughtsBoardId: targetBoard.id,
      name: fokera.name,
      content: fokera.content,
      positionX: fokera.positionX,
      positionY: fokera.positionY,
      width: fokera.width,
      height: fokera.height,
      color: fokera.color,
      thoughtBubbleId: fokera.thoughtBubbleId
        ? (bubbleMap.get(fokera.thoughtBubbleId) ?? null)
        : null,
    };
  });
  if (newFokeras.length > 0) {
    await txRepos.fokeras.createMany(newFokeras);
  }

  const clonedStrings = remapClonedStrings(personalStrings, fokeraMap);
  const updatedTarget = await txRepos.thoughtsBoards.update(targetBoard.id, {
    strings: [...existingStrings, ...clonedStrings],
  });

  const clonedFokeraIds = fokerasToClone.map((f) => f.id);
  const clonedBubbleIds = bubblesToClone.map((b) => b.id);
  if (clonedFokeraIds.length > 0) {
    await txRepos.fokeras.deleteByIds(clonedFokeraIds);
  }
  if (clonedBubbleIds.length > 0) {
    await txRepos.thoughtBubbles.deleteByIds(clonedBubbleIds);
  }

  const clonedFokeraSet = new Set(clonedFokeraIds);
  const remainingPersonalStrings = personalStrings.filter(
    (s) => !clonedFokeraSet.has(s.fromFokeraId) && !clonedFokeraSet.has(s.toFokeraId),
  );
  await txRepos.thoughtsBoards.update(personalBoard.id, {
    strings: remainingPersonalStrings,
  });

  return updatedTarget;
}

function registerThoughtsBoardQueries(ctx: PluginSetupContext): void {
  const { repos } = ctx.adapters;

  ctx.registerQuery<z.infer<typeof projectIdInputSchema>, ThoughtsBoardEntity>({
    name: 'thoughtsBoard.getOrCreateTeam',
    inputSchema: projectIdInputSchema,
    handler: async (input, actor) => {
      await assertProjectAccess(
        repos.projects,
        repos.memberships,
        input.projectId,
        actor!,
        'viewer',
      );
      return getOrCreateTeamBoardRecord(repos, input.projectId);
    },
  });

  ctx.registerQuery<
    z.infer<typeof projectIdInputSchema>,
    ThoughtsBoardEntity | null
  >({
    name: 'thoughtsBoard.getByProject',
    inputSchema: projectIdInputSchema,
    handler: async (input, actor) => {
      await assertProjectAccess(
        repos.projects,
        repos.memberships,
        input.projectId,
        actor!,
        'viewer',
      );
      return repos.thoughtsBoards.findByProjectId(input.projectId);
    },
  });

  ctx.registerQuery<z.infer<typeof emptyInputSchema>, ThoughtsBoardEntity>({
    name: 'thoughtsBoard.getOrCreatePersonal',
    inputSchema: emptyInputSchema,
    handler: async (_input, actor) => {
      const existing = await repos.thoughtsBoards.findPersonalByUserId(
        actor!.userId,
      );
      if (existing) {
        return existing;
      }
      return repos.thoughtsBoards.create({
        userId: actor!.userId,
        type: BoardType.PERSONAL,
      });
    },
  });

  ctx.registerQuery<
    z.infer<typeof findByShareTokenInputSchema>,
    ThoughtsBoardEntity | null
  >({
    name: 'thoughtsBoard.findByShareToken',
    inputSchema: findByShareTokenInputSchema,
    allowAnonymous: true,
    handler: async (input) =>
      repos.thoughtsBoards.findByShareToken(input.shareToken),
  });

  ctx.registerQuery<z.infer<typeof checkPermissionInputSchema>, boolean>({
    name: 'thoughtsBoard.checkPermission',
    inputSchema: checkPermissionInputSchema,
    handler: async (input, actor) => {
      await assertBoardPermission(
        repos,
        input.boardId,
        actor!.userId,
        input.minRole ?? 'member',
      );
      return true;
    },
  });
}

function registerThoughtsBoardCommands(ctx: PluginSetupContext): void {
  const { repos, unitOfWork, ids, events, notifications } = ctx.adapters;

  ctx.registerCommand<
    z.infer<typeof togglePublicInputSchema>,
    ThoughtsBoardEntity
  >({
    name: 'thoughtsBoard.togglePublic',
    inputSchema: togglePublicInputSchema,
    syncEntity: 'thoughtsBoard',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      const board = await repos.thoughtsBoards.findById(input.boardId);
      if (!board) {
        throw new NotFoundError('Board not found');
      }
      if (board.type === BoardType.TEAM) {
        throw new ForbiddenError('Team boards cannot be shared publicly');
      }
      if (board.userId !== actor.userId) {
        throw new ForbiddenError('Only the owner can share this board');
      }
      const updated = await repos.thoughtsBoards.update(input.boardId, {
        isPublic: input.isPublic,
      });
      await publishDocumentUpdated(events, input.boardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<
    z.infer<typeof updateStringsInputSchema>,
    ThoughtsBoardEntity
  >({
    name: 'thoughtsBoard.updateStrings',
    inputSchema: updateStringsInputSchema,
    syncEntity: 'thoughtsBoard',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      await assertBoardPermission(repos, input.boardId, actor.userId);
      const updated = await repos.thoughtsBoards.update(input.boardId, {
        strings: input.strings,
      });
      await notifyBoardMembers(repos, notifications, updated, actor.userId, {
        type: 'BOARD_UPDATED',
        action: 'updated',
        message: 'updated thoughts board',
      });
      await publishDocumentUpdated(events, input.boardId, actor);
      return updated;
    },
  });

  ctx.registerCommand<z.infer<typeof clearBoardInputSchema>, boolean>({
    name: 'thoughtsBoard.clear',
    inputSchema: clearBoardInputSchema,
    syncEntity: 'thoughtsBoard',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({
      entityId: input.boardId,
      operation: 'upsert',
      payload: { id: input.boardId, strings: [], seq: 0, cleared: true },
    }),
    handler: async (input, actor) => {
      assertWritableActor(actor);
      const board = await assertBoardPermission(
        repos,
        input.boardId,
        actor.userId,
        'admin',
      );
      await unitOfWork.run(async (txRepos) => {
        await txRepos.boardElements.deleteByBoard(input.boardId);
        await txRepos.fokeras.deleteByBoard(input.boardId);
        await txRepos.thoughtBubbles.deleteByBoard(input.boardId);
        await txRepos.thoughtsBoards.update(input.boardId, {
          strings: [],
          seq: 0,
        });
      });
      await events.publish('boardRoom:invalidate', {
        boardId: input.boardId,
        discardDirty: true,
      });
      await notifyBoardMembers(repos, notifications, board, actor.userId, {
        type: 'BOARD_UPDATED',
        action: 'cleared',
        message: 'Thoughts board cleared in project',
      });
      await publishDocumentUpdated(events, input.boardId, actor);
      return true;
    },
  });

  ctx.registerCommand<
    z.infer<typeof importFromPersonalInputSchema>,
    ThoughtsBoardEntity
  >({
    name: 'thoughtsBoard.importFromPersonal',
    inputSchema: importFromPersonalInputSchema,
    syncEntity: 'thoughtsBoard',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      assertWritableActor(actor);
      const project = await repos.projects.findById(input.targetProjectId);
      if (!project) {
        throw new NotFoundError('Project not found');
      }
      const member = await repos.memberships.findMember(
        project.organizationId,
        actor.userId,
      );
      if (!member) {
        throw new ForbiddenError(
          'You must be a member of the workspace to modify this board',
        );
      }

      const personalBoard = await repos.thoughtsBoards.findPersonalByUserId(
        actor.userId,
      );
      if (!personalBoard) {
        throw new NotFoundError('Personal board not found');
      }

      const targetBoard = await getOrCreateTeamBoardRecord(
        repos,
        input.targetProjectId,
      );
      await assertBoardPermission(repos, targetBoard.id, actor.userId);

      const refreshed = await unitOfWork.run(async (txRepos) => {
        const updatedTarget = await executeLegacyImport(
          txRepos,
          ids,
          personalBoard,
          targetBoard,
          input.fokeraIds,
          input.bubbleIds,
        );
        await transferPersonalBoardElements(
          txRepos,
          ids,
          personalBoard,
          updatedTarget,
          actor.userId,
          input.fokeraIds,
          input.bubbleIds,
        );
        return (
          (await txRepos.thoughtsBoards.findById(targetBoard.id)) ??
          updatedTarget
        );
      });

      await Promise.all([
        events.publish('boardRoom:invalidate', { boardId: personalBoard.id }),
        events.publish('boardRoom:invalidate', { boardId: refreshed.id }),
        publishDocumentUpdated(events, refreshed.id, actor),
      ]);
      return refreshed;
    },
  });
}

export function createThoughtsBoardPlugin(): LogyxPlugin {
  return {
    id: 'core.thoughts-board',
    name: 'Logyx Thoughts Board',
    version: '0.1.0',
    permissions: [
      'persistence:thoughts-boards',
      'persistence:board-elements',
      'persistence:fokeras',
      'persistence:thought-bubbles',
      'persistence:projects',
      'persistence:organizations',
      'persistence:uow',
      'events',
      'notifications',
    ],
    setup(ctx): void {
      registerThoughtsBoardQueries(ctx);
      registerThoughtsBoardCommands(ctx);
    },
  };
}
