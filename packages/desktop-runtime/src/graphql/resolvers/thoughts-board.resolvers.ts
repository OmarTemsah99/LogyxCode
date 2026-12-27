import type {
  ApplyBoardOpsResult,
  BoardCollaboratorPresence,
  BoardElementEntity,
  FokeraEntity,
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import {
  createEventSubscription,
  runKernelCommand,
  runKernelQuery,
  toActorForWorkspace,
  type LocalGraphQLContext,
  type ResolverModule,
} from '../context.js';

interface BoardElementTransformInputShape {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly angle?: number | null;
}

interface UpdateBoardPresenceInputShape {
  readonly boardId: string;
  readonly clientId?: string | null;
  readonly color?: string | null;
  readonly cursorX?: number | null;
  readonly cursorY?: number | null;
  readonly selectedIds?: string[];
  readonly chatMessage?: string | null;
  readonly liveTransforms?: BoardElementTransformInputShape[] | null;
}

async function resolveThoughtsBoard(
  args: Record<string, unknown>,
  context: LocalGraphQLContext,
): Promise<ThoughtsBoardEntity> {
  const projectId = args.projectId ? String(args.projectId) : undefined;
  const shareToken = args.shareToken ? String(args.shareToken) : undefined;
  if (projectId) {
    if (shareToken) {
      const shared = await runKernelQuery<ThoughtsBoardEntity | null>(
        context,
        'thoughtsBoard.findByShareToken',
        { shareToken },
        null,
      );
      if (shared) {
        return shared;
      }
    }
    return runKernelQuery<ThoughtsBoardEntity>(
      context,
      'thoughtsBoard.getOrCreateTeam',
      { projectId },
    );
  }
  if (shareToken) {
    const shared = await runKernelQuery<ThoughtsBoardEntity | null>(
      context,
      'thoughtsBoard.findByShareToken',
      { shareToken },
      null,
    );
    if (shared) {
      return shared;
    }
  }
  throw new GraphQLError('Either projectId or shareToken must be provided', {
    extensions: { code: 'BAD_USER_INPUT' },
  });
}

function optionalField<T>(
  key: string,
  value: T | undefined,
): Record<string, T> {
  return value !== undefined ? { [key]: value } : {};
}

export const thoughtsBoardResolvers: ResolverModule = {
  Query: {
    thoughtsBoard: (
      _parent,
      args,
      context,
    ): Promise<ThoughtsBoardEntity> => resolveThoughtsBoard(args, context),
    personalThoughtsBoard: (
      _parent,
      _args,
      context,
    ): Promise<ThoughtsBoardEntity> =>
      runKernelQuery<ThoughtsBoardEntity>(
        context,
        'thoughtsBoard.getOrCreatePersonal',
        {},
      ),
    boardElements: (_parent, args, context): Promise<BoardElementEntity[]> => {
      const shareToken = args.shareToken ? String(args.shareToken) : undefined;
      return runKernelQuery<BoardElementEntity[]>(
        context,
        'boardElements.list',
        {
          boardId: String(args.boardId),
          ...optionalField('sinceSeq', typeof args.sinceSeq === 'number' ? args.sinceSeq : undefined),
          ...optionalField('shareToken', shareToken),
        },
      );
    },
    myFokeras: (_parent, args, context): Promise<FokeraEntity[]> => {
      const workspaceId = String(args.workspaceId);
      const projectId = args.projectId ? String(args.projectId) : undefined;
      return runKernelQuery<FokeraEntity[]>(
        context,
        'fokera.listByWorkspace',
        {
          workspaceId,
          ...optionalField('projectId', projectId),
          includeContent: false,
        },
        toActorForWorkspace(context, workspaceId),
      );
    },
  },
  Mutation: {
    applyBoardOps: (_parent, args, context): Promise<ApplyBoardOpsResult> =>
      runKernelCommand<ApplyBoardOpsResult>(context, 'boardElements.applyOps', {
        boardId: String(args.boardId),
        ops: args.ops,
        ...optionalField('clientId', typeof args.clientId === 'string' ? args.clientId : undefined),
      }),
    updateBoardPresence: (
      _parent,
      args,
      context,
    ): Promise<BoardCollaboratorPresence> => {
      const input = args.input as UpdateBoardPresenceInputShape;
      const liveTransforms = input.liveTransforms
        ? input.liveTransforms.map((t) => ({
            id: t.id,
            x: t.x,
            y: t.y,
            ...optionalField('width', t.width ?? undefined),
            ...optionalField('height', t.height ?? undefined),
            ...optionalField('angle', t.angle ?? undefined),
          }))
        : undefined;
      return runKernelCommand<BoardCollaboratorPresence>(
        context,
        'boardElements.updatePresence',
        {
          boardId: input.boardId,
          ...optionalField('clientId', input.clientId ?? undefined),
          ...optionalField('cursorX', input.cursorX ?? undefined),
          ...optionalField('cursorY', input.cursorY ?? undefined),
          ...optionalField('color', input.color ?? undefined),
          ...optionalField('chatMessage', input.chatMessage ?? undefined),
          ...optionalField('liveTransforms', liveTransforms),
          selectedIds: input.selectedIds ?? [],
        },
      );
    },
    updateBoardStrings: (
      _parent,
      args,
      context,
    ): Promise<ThoughtsBoardEntity> =>
      runKernelCommand<ThoughtsBoardEntity>(
        context,
        'thoughtsBoard.updateStrings',
        { boardId: String(args.boardId), strings: args.strings },
      ),
    toggleBoardPublic: (
      _parent,
      args,
      context,
    ): Promise<ThoughtsBoardEntity> =>
      runKernelCommand<ThoughtsBoardEntity>(
        context,
        'thoughtsBoard.togglePublic',
        { boardId: String(args.boardId), isPublic: Boolean(args.isPublic) },
      ),
    clearBoard: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'thoughtsBoard.clear', {
        boardId: String(args.boardId),
      }),
    importFromPersonalBoard: (
      _parent,
      args,
      context,
    ): Promise<ThoughtsBoardEntity> =>
      runKernelCommand<ThoughtsBoardEntity>(
        context,
        'thoughtsBoard.importFromPersonal',
        {
          targetProjectId: String(args.projectId),
          ...optionalField('fokeraIds', args.fokeraIds as string[] | undefined),
          ...optionalField('bubbleIds', args.bubbleIds as string[] | undefined),
        },
      ),
    createFokera: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.create', {
        thoughtsBoardId: String(args.thoughtsBoardId),
        positionX: Number(args.positionX),
        positionY: Number(args.positionY),
        ...optionalField('name', args.name as string | null | undefined),
      }),
    updateFokeraName: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.updateName', {
        id: String(args.id),
        name: String(args.name),
      }),
    updateFokeraContent: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.updateContent', {
        id: String(args.id),
        content: args.content,
      }),
    updateFokeraPosition: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.updatePosition', {
        id: String(args.id),
        positionX: Number(args.positionX),
        positionY: Number(args.positionY),
        ...optionalField(
          'thoughtBubbleId',
          args.thoughtBubbleId as string | null | undefined,
        ),
      }),
    updateFokeraSize: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.updateSize', {
        id: String(args.id),
        width: Number(args.width),
        height: Number(args.height),
      }),
    updateFokeraColor: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.updateColor', {
        id: String(args.id),
        color: (args.color as string | null | undefined) ?? null,
      }),
    assignFokeraToBubble: (_parent, args, context): Promise<FokeraEntity> =>
      runKernelCommand<FokeraEntity>(context, 'fokera.assignToBubble', {
        id: String(args.fokeraId),
        thoughtBubbleId: (args.bubbleId as string | null | undefined) ?? null,
      }),
    deleteFokera: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'fokera.delete', {
        id: String(args.id),
        boardId: String(args.boardId),
        strings: args.strings,
      }),
    deleteFokeras: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'fokera.deleteMany', {
        ids: args.ids as string[],
        boardId: String(args.boardId),
        strings: args.strings,
      }),
    createThoughtBubble: (
      _parent,
      args,
      context,
    ): Promise<ThoughtBubbleEntity> =>
      runKernelCommand<ThoughtBubbleEntity>(context, 'thoughtBubble.create', {
        thoughtsBoardId: String(args.thoughtsBoardId),
        positionX: Number(args.positionX),
        positionY: Number(args.positionY),
        ...optionalField('label', args.label as string | null | undefined),
        ...optionalField(
          'thoughtBubbleId',
          args.thoughtBubbleId as string | null | undefined,
        ),
      }),
    updateThoughtBubble: (
      _parent,
      args,
      context,
    ): Promise<ThoughtBubbleEntity> =>
      runKernelCommand<ThoughtBubbleEntity>(context, 'thoughtBubble.update', {
        id: String(args.id),
        ...optionalField('label', args.label as string | null | undefined),
        ...optionalField('color', args.color as string | null | undefined),
        ...optionalField(
          'thoughtBubbleId',
          args.thoughtBubbleId as string | null | undefined,
        ),
      }),
    updateThoughtBubblePosition: (
      _parent,
      args,
      context,
    ): Promise<ThoughtBubbleEntity> =>
      runKernelCommand<ThoughtBubbleEntity>(
        context,
        'thoughtBubble.updatePosition',
        {
          id: String(args.id),
          positionX: Number(args.positionX),
          positionY: Number(args.positionY),
          ...optionalField(
            'thoughtBubbleId',
            args.thoughtBubbleId as string | null | undefined,
          ),
        },
      ),
    updateThoughtBubbleSize: (
      _parent,
      args,
      context,
    ): Promise<ThoughtBubbleEntity> =>
      runKernelCommand<ThoughtBubbleEntity>(
        context,
        'thoughtBubble.updateSize',
        {
          id: String(args.id),
          width: Number(args.width),
          height: Number(args.height),
        },
      ),
    deleteThoughtBubble: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'thoughtBubble.delete', {
        id: String(args.id),
        deleteFokeras: Boolean(args.deleteFokeras),
      }),
    deleteThoughtBubbles: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'thoughtBubble.deleteMany', {
        ids: args.ids as string[],
        deleteFokeras: Boolean(args.deleteFokeras),
      }),
  },
  Subscription: {
    boardOps: {
      subscribe: async (
        _parent,
        args,
        context,
      ): Promise<AsyncIterableIterator<unknown>> => {
        const boardId = String(args.boardId);
        await runKernelQuery(context, 'boardElements.verifyReadAccess', {
          boardId,
        });
        return createEventSubscription<{
          readonly boardOps?: { readonly boardId: string };
        }>(
          context.runtime.events,
          'boardOps',
          (payload) => payload.boardOps?.boardId === boardId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly boardOps?: unknown }).boardOps,
    },
    boardPresence: {
      subscribe: async (
        _parent,
        args,
        context,
      ): Promise<AsyncIterableIterator<unknown>> => {
        const boardId = String(args.boardId);
        await runKernelQuery(context, 'boardElements.verifyReadAccess', {
          boardId,
        });
        return createEventSubscription<{
          readonly boardPresence?: { readonly boardId: string };
        }>(
          context.runtime.events,
          'boardPresence',
          (payload) => payload.boardPresence?.boardId === boardId,
        );
      },
      resolve: (payload): unknown =>
        (payload as { readonly boardPresence?: unknown }).boardPresence,
    },
  },
  Types: {
    ThoughtsBoard: {
      strings: (parent): unknown => {
        const board = parent as ThoughtsBoardEntity;
        return board.strings ?? [];
      },
      fokeras: (parent, _args, context): Promise<FokeraEntity[]> =>
        context.runtime.persistence.repositories.entityBatch.findFokerasByBoardIds(
          [(parent as ThoughtsBoardEntity).id],
        ),
      bubbles: (parent, _args, context): Promise<ThoughtBubbleEntity[]> =>
        context.runtime.persistence.repositories.entityBatch.findBubblesByBoardIds(
          [(parent as ThoughtsBoardEntity).id],
        ),
    },
    Fokera: {
      thoughtsBoard: (
        parent,
        _args,
        context,
      ): Promise<ThoughtsBoardEntity | null> =>
        context.runtime.persistence.repositories.thoughtsBoards.findById(
          (parent as FokeraEntity).thoughtsBoardId,
        ),
      thoughtBubble: (
        parent,
        _args,
        context,
      ): Promise<ThoughtBubbleEntity | null> => {
        const bubbleId = (parent as FokeraEntity).thoughtBubbleId;
        if (!bubbleId) {
          return Promise.resolve(null);
        }
        return context.runtime.persistence.repositories.thoughtBubbles.findById(
          bubbleId,
        );
      },
    },
    ThoughtBubble: {
      thoughtsBoard: (
        parent,
        _args,
        context,
      ): Promise<ThoughtsBoardEntity | null> =>
        context.runtime.persistence.repositories.thoughtsBoards.findById(
          (parent as ThoughtBubbleEntity).thoughtsBoardId,
        ),
      fokeras: (parent, _args, context): Promise<FokeraEntity[]> =>
        context.runtime.persistence.repositories.entityBatch.findFokerasByBubbleIds(
          [(parent as ThoughtBubbleEntity).id],
        ),
      subBubbles: (parent, _args, context): Promise<ThoughtBubbleEntity[]> =>
        context.runtime.persistence.repositories.entityBatch.findSubBubblesByBubbleIds(
          [(parent as ThoughtBubbleEntity).id],
        ),
    },
  },
};
