import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { pubSub } from '../pubsub.js';
import { BoardElementsResolver } from './board-elements.resolver.js';
import {
  BoardElementsService,
  computeCollaboratorColor,
} from './board-elements.service.js';
import type { BoardMigrationService } from './board-migration.service.js';
import type { Prisma8Service } from '../prisma8.service.js';
import type { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';

describe('BoardElementsResolver & Presence Collaboration', () => {
  let service: BoardElementsService;
  let resolver: BoardElementsResolver;
  let publishSpy: ReturnType<typeof jest.spyOn>;

  beforeEach(() => {
    const prismaMock = {
      orm: {
        public: {
          ThoughtsBoard: {
            first: jest.fn(async () => ({
              id: 'board-collab',
              _type: 'TEAM',
              projectId: 'proj-1',
              isPublic: false,
              seq: 1,
              engineVersion: 2,
              strings: [],
            })),
            where: jest.fn(() => ({ updateFirst: jest.fn(async () => ({})) })),
          },
          BoardElement: {
            create: jest.fn(async (input: Record<string, unknown>) => input),
            where: jest.fn(() => ({
              all: jest.fn(async () => []),
              updateFirst: jest.fn(async (patch: Record<string, unknown>) => patch),
            })),
          },
          Fokera: {
            first: jest.fn(async () => null),
            create: jest.fn(async (input: Record<string, unknown>) => input),
          },
        },
      },
    };
    const thoughtsBoardServiceMock = {
      checkEditPermission: jest.fn(async () => undefined),
    };
    const migrationServiceMock = {
      ensureBoardMigrated: jest.fn(async () => undefined),
    };

    service = new BoardElementsService(
      prismaMock as unknown as Prisma8Service,
      thoughtsBoardServiceMock as unknown as ThoughtsBoardService,
      migrationServiceMock as unknown as BoardMigrationService,
    );
    resolver = new BoardElementsResolver(service);
    publishSpy = jest.spyOn(pubSub, 'publish').mockResolvedValue(undefined);
  });

  it('should publish boardOps and documentUpdated when applyBoardOps accepts operations', async () => {
    const session = {
      user: { id: 'user-1', name: 'Alice', email: 'alice@logyx.dev' },
    } as unknown as UserSession;

    const result = await resolver.applyBoardOps(session, 'board-collab', [
      {
        id: 'rect-1',
        type: 'rect',
        parentId: null,
        index: 'a0',
        version: 1,
        versionNonce: 100,
        isDeleted: false,
        data: { x: 20, y: 30, width: 100, height: 80 },
      },
    ]);

    expect(result.seq).toBe(2);
    expect(result.accepted).toHaveLength(1);
    expect(publishSpy).toHaveBeenCalledWith(
      'boardOps',
      expect.objectContaining({
        boardOps: expect.objectContaining({
          boardId: 'board-collab',
          seq: 2,
          actorId: 'user-1',
        }),
      }),
    );
    expect(publishSpy).toHaveBeenCalledWith(
      'documentUpdated',
      expect.objectContaining({
        documentUpdated: expect.objectContaining({
          documentId: 'board-collab',
          updatedBy: 'user-1',
        }),
      }),
    );
  });

  it('should build and publish collaborator presence and authorize boardOps/boardPresence subscriptions', async () => {
    const session = {
      user: { id: 'user-2', name: 'Bob', email: 'bob@logyx.dev' },
    } as unknown as UserSession;

    const presence = await resolver.updateBoardPresence(session, {
      boardId: 'board-collab',
      cursorX: 150,
      cursorY: 260,
      selectedIds: ['rect-1'],
    });

    expect(presence).toMatchObject({
      boardId: 'board-collab',
      userId: 'user-2',
      name: 'Bob',
      color: computeCollaboratorColor('user-2'),
      cursor: { x: 150, y: 260 },
      selectedIds: ['rect-1'],
    });
    expect(publishSpy).toHaveBeenCalledWith('boardPresence', {
      boardPresence: presence,
    });

    const nullCursorPresence = await resolver.updateBoardPresence(session, {
      boardId: 'board-collab',
      cursorX: null,
      cursorY: null,
      selectedIds: [],
      color: '#ff0055',
    });
    expect(nullCursorPresence.cursor).toBeNull();
    expect(nullCursorPresence.color).toBe('#ff0055');

    const opsIterator = await resolver.boardOps('board-collab', session);
    expect(opsIterator).toBeDefined();

    const presenceIterator = await resolver.boardPresence('board-collab', session);
    expect(presenceIterator).toBeDefined();
  });
});
