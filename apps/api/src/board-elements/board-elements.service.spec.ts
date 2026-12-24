import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BoardType,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import type { ThoughtsBoardRecord } from '../thoughts-board/thoughts-board.service.js';
import {
  BoardElementsService,
  computeCollaboratorColor,
  shouldAcceptBoardOp,
  toBoardElementEntity,
} from './board-elements.service.js';
import {
  BoardMigrationService,
  flattenFokeraContentToText,
} from './board-migration.service.js';

function makeActor(userId: string): ActorContext {
  return {
    userId,
    name: 'Alice',
    email: 'alice@logyx.dev',
    emailVerified: true,
    activeOrganizationId: 'org-1',
    mode: 'cloud',
    readOnly: false,
  };
}

type KernelExecuteFn = (
  name: string,
  input: unknown,
  actor: ActorContext | null,
) => Promise<unknown>;

describe('BoardElementsService & BoardMigrationService', () => {
  let executeQuery: jest.Mock<KernelExecuteFn>;
  let executeCommand: jest.Mock<KernelExecuteFn>;
  let migrationService: BoardMigrationService;
  let service: BoardElementsService;

  beforeEach(() => {
    executeQuery = jest.fn<KernelExecuteFn>();
    executeCommand = jest.fn<KernelExecuteFn>();
    const kernel = { executeQuery, executeCommand } as unknown as LogyxKernel;
    migrationService = new BoardMigrationService(kernel);
    service = new BoardElementsService(kernel);
  });

  it('should re-export core helpers and map raw board element rows', () => {
    expect(flattenFokeraContentToText('Hello Fokera')).toBe('Hello Fokera');
    expect(
      flattenFokeraContentToText([
        { type: 'paragraph', content: [{ type: 'text', text: 'Line 1' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Line 2' }] },
      ]),
    ).toBe('Line 1\nLine 2');
    expect(flattenFokeraContentToText(null)).toBe('');

    expect(shouldAcceptBoardOp(null, { version: 1, versionNonce: 50 })).toBe(true);
    expect(
      shouldAcceptBoardOp(
        { version: 2, versionNonce: 50 },
        { version: 2, versionNonce: 20 },
      ),
    ).toBe(true);
    expect(
      shouldAcceptBoardOp(
        { version: 2, versionNonce: 50 },
        { version: 2, versionNonce: 80 },
      ),
    ).toBe(false);
    expect(computeCollaboratorColor('user-1')).toMatch(/^#/);

    const mapped = toBoardElementEntity({
      id: 'el-1',
      thoughtsBoardId: 'b-1',
      type: 'rect',
      index: 'a0',
      data: { x: 5 },
      version: 2,
      versionNonce: 10,
      seq: 3,
      isDeleted: false,
    });
    expect(mapped.id).toBe('el-1');
    expect(mapped.parentId).toBeNull();
    expect(mapped.createdAt).toBeInstanceOf(Date);
  });

  it('should delegate ensureBoardMigrated to boardElements.ensureMigrated', async () => {
    const actor = makeActor('user-1');
    const board: ThoughtsBoardRecord = {
      id: 'board-1',
      type: BoardType.TEAM,
      projectId: 'proj-1',
      userId: null,
      isPublic: false,
      shareToken: null,
      strings: [],
      seq: 0,
      engineVersion: 1,
      updatedAt: new Date(),
    };
    executeCommand.mockResolvedValueOnce({ ...board, engineVersion: 2 });

    await migrationService.ensureBoardMigrated(board, actor);
    expect(executeCommand).toHaveBeenCalledWith(
      'boardElements.ensureMigrated',
      { boardId: 'board-1' },
      actor,
    );
  });

  it('should delegate verifyReadAccess and map domain errors', async () => {
    const board = { id: 'board-pub', isPublic: true };
    executeQuery.mockResolvedValueOnce(board);

    const result = await service.verifyReadAccess(
      'board-pub',
      undefined,
      'tok-123',
    );
    expect(result).toEqual(board);
    expect(executeQuery).toHaveBeenCalledWith(
      'boardElements.verifyReadAccess',
      { boardId: 'board-pub', shareToken: 'tok-123' },
      null,
    );

    executeQuery.mockRejectedValueOnce(new NotFoundError('Board not found'));
    await expect(service.verifyReadAccess('missing', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should delegate getBoardElements with normalized filters', async () => {
    executeQuery.mockResolvedValueOnce([{ id: 'el-1' }]);

    const result = await service.getBoardElements('board-pub', undefined, 1, 'tok-123');
    expect(result).toEqual([{ id: 'el-1' }]);
    expect(executeQuery).toHaveBeenCalledWith(
      'boardElements.list',
      { boardId: 'board-pub', sinceSeq: 1, shareToken: 'tok-123' },
      null,
    );

    executeQuery.mockRejectedValueOnce(new ForbiddenError('Authentication required'));
    await expect(service.getBoardElements('board-pub')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should delegate applyBoardOps and map ValidationError to BadRequestException', async () => {
    const actor = makeActor('user-1');
    const ops = [
      {
        id: 'card-el-1',
        type: 'card',
        parentId: null,
        index: 'a0001',
        version: 2,
        versionNonce: 40,
        isDeleted: false,
        data: { x: 10, y: 20 },
      },
    ];
    const response = { seq: 6, accepted: [], rejected: [] };
    executeCommand.mockResolvedValueOnce(response);

    await expect(
      service.applyBoardOps('board-1', ops, 'user-1', actor),
    ).resolves.toEqual(response);
    expect(executeCommand).toHaveBeenCalledWith(
      'boardElements.applyOps',
      { boardId: 'board-1', ops },
      actor,
    );

    executeCommand.mockRejectedValueOnce(
      new ValidationError('Batch exceeds maximum of 500 operations'),
    );
    await expect(
      service.applyBoardOps('board-1', ops, 'user-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('should strip null fields before delegating updatePresence', async () => {
    const presence = {
      boardId: 'board-1',
      userId: 'user-2',
      name: 'Bob',
      color: '#10b981',
      cursor: null,
      selectedIds: [],
      updatedAt: 123,
    };
    executeCommand.mockResolvedValueOnce(presence);

    const result = await service.buildPresenceEvent(
      {
        boardId: 'board-1',
        cursorX: null,
        cursorY: null,
        selectedIds: [],
        color: null,
      },
      { id: 'user-2', name: 'Bob', email: 'bob@logyx.dev' },
    );
    expect(result).toEqual(presence);
    expect(executeCommand).toHaveBeenCalledWith(
      'boardElements.updatePresence',
      {
        boardId: 'board-1',
        cursorX: undefined,
        cursorY: undefined,
        selectedIds: [],
        color: undefined,
      },
      expect.objectContaining({
        userId: 'user-2',
        name: 'Bob',
        email: 'bob@logyx.dev',
      }),
    );
  });
});
