import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BoardType,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import {
  ThoughtsBoardService,
  toBoardRecord,
} from './thoughts-board.service.js';

function makeActor(userId: string, readOnly = false): ActorContext {
  return {
    userId,
    name: 'Test User',
    email: 'test@logyx.dev',
    emailVerified: true,
    activeOrganizationId: 'org-1',
    mode: 'cloud',
    readOnly,
  };
}

type KernelExecuteFn = (
  name: string,
  input: unknown,
  actor: ActorContext | null,
) => Promise<unknown>;

describe('ThoughtsBoardService', () => {
  let service: ThoughtsBoardService;
  let executeQuery: jest.Mock<KernelExecuteFn>;
  let executeCommand: jest.Mock<KernelExecuteFn>;

  beforeEach(async () => {
    executeQuery = jest.fn<KernelExecuteFn>();
    executeCommand = jest.fn<KernelExecuteFn>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtsBoardService,
        {
          provide: LOGYX_KERNEL,
          useValue: {
            executeQuery,
            executeCommand,
          } as unknown as LogyxKernel,
        },
      ],
    }).compile();

    service = module.get<ThoughtsBoardService>(ThoughtsBoardService);
  });

  it('should normalize updatedAt in toBoardRecord', () => {
    const iso = '2026-01-01T00:00:00.000Z';
    const record = toBoardRecord({
      id: 'b1',
      type: BoardType.TEAM,
      projectId: 'p1',
      userId: null,
      isPublic: false,
      shareToken: null,
      strings: [],
      seq: 0,
      engineVersion: 2,
      updatedAt: iso as unknown as Date,
    });
    expect(record.updatedAt).toBeInstanceOf(Date);
    expect(record.updatedAt.toISOString()).toBe(iso);
  });

  describe('queries', () => {
    it('getOrCreateBoard delegates to thoughtsBoard.getOrCreateTeam', async () => {
      const actor = makeActor('u1');
      const board = { id: 'b1', projectId: 'p1', type: BoardType.TEAM };
      executeQuery.mockResolvedValueOnce(board);

      const result = await service.getOrCreateBoard('p1', actor);
      expect(result).toEqual(board);
      expect(executeQuery).toHaveBeenCalledWith(
        'thoughtsBoard.getOrCreateTeam',
        { projectId: 'p1' },
        actor,
      );
    });

    it('getOrCreateBoard maps UnauthorizedError to GraphQLError UNAUTHORIZED', async () => {
      executeQuery.mockRejectedValueOnce(new UnauthorizedError('not a member'));

      await expect(service.getOrCreateBoard('p1', null)).rejects.toMatchObject({
        constructor: GraphQLError,
        extensions: { code: 'UNAUTHORIZED' },
      });
    });

    it('getBoardByProject delegates to thoughtsBoard.getByProject', async () => {
      const actor = makeActor('u1');
      executeQuery.mockResolvedValueOnce(null);

      const result = await service.getBoardByProject('p1', actor);
      expect(result).toBeNull();
      expect(executeQuery).toHaveBeenCalledWith(
        'thoughtsBoard.getByProject',
        { projectId: 'p1' },
        actor,
      );
    });

    it('getOrCreatePersonalBoard falls back to user actor when omitted', async () => {
      const board = { id: 'pb1', userId: 'u1', type: BoardType.PERSONAL };
      executeQuery.mockResolvedValueOnce(board);

      const result = await service.getOrCreatePersonalBoard('u1');
      expect(result).toEqual(board);
      expect(executeQuery).toHaveBeenCalledWith(
        'thoughtsBoard.getOrCreatePersonal',
        {},
        expect.objectContaining({ userId: 'u1', readOnly: false }),
      );
    });

    it('findByShareToken executes anonymously', async () => {
      const board = { id: 'b1', isPublic: true, type: BoardType.PERSONAL };
      executeQuery.mockResolvedValueOnce(board);

      const result = await service.findByShareToken('tok-1');
      expect(result).toEqual(board);
      expect(executeQuery).toHaveBeenCalledWith(
        'thoughtsBoard.findByShareToken',
        { shareToken: 'tok-1' },
        null,
      );
    });

    it('checkReadPermission checks viewer role via thoughtsBoard.checkPermission', async () => {
      executeQuery.mockResolvedValueOnce(true);

      await service.checkReadPermission('b1', 'u1');
      expect(executeQuery).toHaveBeenCalledWith(
        'thoughtsBoard.checkPermission',
        { boardId: 'b1', minRole: 'viewer' },
        expect.objectContaining({ userId: 'u1' }),
      );
    });

    it('checkEditPermission maps ForbiddenError to ForbiddenException', async () => {
      executeQuery.mockRejectedValueOnce(new ForbiddenError('denied'));

      await expect(
        service.checkEditPermission('b1', 'u1', 'admin'),
      ).rejects.toThrow(ForbiddenException);
      expect(executeQuery).toHaveBeenCalledWith(
        'thoughtsBoard.checkPermission',
        { boardId: 'b1', minRole: 'admin' },
        expect.objectContaining({ userId: 'u1' }),
      );
    });
  });

  describe('commands', () => {
    it('toggleBoardPublic delegates to thoughtsBoard.togglePublic', async () => {
      const actor = makeActor('u1');
      const board = { id: 'b1', isPublic: true, type: BoardType.PERSONAL };
      executeCommand.mockResolvedValueOnce(board);

      const result = await service.toggleBoardPublic('b1', 'u1', true, actor);
      expect(result).toEqual(board);
      expect(executeCommand).toHaveBeenCalledWith(
        'thoughtsBoard.togglePublic',
        { boardId: 'b1', isPublic: true },
        actor,
      );
    });

    it('toggleBoardPublic maps NotFoundError to NotFoundException', async () => {
      executeCommand.mockRejectedValueOnce(new NotFoundError('Board not found'));

      await expect(
        service.toggleBoardPublic('missing', 'u1', true),
      ).rejects.toThrow(NotFoundException);
    });

    it('importFromPersonalBoard delegates to thoughtsBoard.importFromPersonal', async () => {
      const actor = makeActor('u1');
      const board = { id: 'tb1', projectId: 'p1', type: BoardType.TEAM };
      executeCommand.mockResolvedValueOnce(board);

      const result = await service.importFromPersonalBoard(
        'u1',
        'p1',
        ['f1'],
        ['bub1'],
        actor,
      );
      expect(result).toEqual(board);
      expect(executeCommand).toHaveBeenCalledWith(
        'thoughtsBoard.importFromPersonal',
        { targetProjectId: 'p1', fokeraIds: ['f1'], bubbleIds: ['bub1'] },
        actor,
      );
    });

    it('updateStrings throws ForbiddenException without actor or actorId', async () => {
      await expect(service.updateStrings('b1', [])).rejects.toThrow(
        ForbiddenException,
      );
      expect(executeCommand).not.toHaveBeenCalled();
    });

    it('updateStrings delegates to thoughtsBoard.updateStrings with actor', async () => {
      const actor = makeActor('u1');
      const strings = [{ id: 's1', fromFokeraId: 'a', toFokeraId: 'b' }];
      const board = { id: 'b1', strings, type: BoardType.TEAM };
      executeCommand.mockResolvedValueOnce(board);

      const result = await service.updateStrings('b1', strings, 'u1', actor);
      expect(result).toEqual(board);
      expect(executeCommand).toHaveBeenCalledWith(
        'thoughtsBoard.updateStrings',
        { boardId: 'b1', strings },
        actor,
      );
    });

    it('clearBoard throws ForbiddenException without actor or actorId', async () => {
      await expect(service.clearBoard('b1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(executeCommand).not.toHaveBeenCalled();
    });

    it('clearBoard delegates to thoughtsBoard.clear', async () => {
      const actor = makeActor('u1');
      executeCommand.mockResolvedValueOnce(true);

      const result = await service.clearBoard('b1', 'u1', actor);
      expect(result).toBe(true);
      expect(executeCommand).toHaveBeenCalledWith(
        'thoughtsBoard.clear',
        { boardId: 'b1' },
        actor,
      );
    });
  });
});
