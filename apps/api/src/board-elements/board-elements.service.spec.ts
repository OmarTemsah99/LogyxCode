import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Prisma8Service } from '../prisma8.service.js';
import type {
  ThoughtsBoardRecord,
  ThoughtsBoardService,
} from '../thoughts-board/thoughts-board.service.js';
import { BoardElementsService, shouldAcceptBoardOp } from './board-elements.service.js';
import { BoardMigrationService, flattenFokeraContentToText } from './board-migration.service.js';

describe('BoardElementsService & BoardMigrationService', () => {
  let boardElementStore: Map<string, Record<string, unknown>>;
  let fokeraStore: Map<string, Record<string, unknown>>;
  let boardFirstMock: ReturnType<typeof jest.fn>;
  let bubbleWhereMock: ReturnType<typeof jest.fn>;
  let migrationService: BoardMigrationService;
  let service: BoardElementsService;

  beforeEach(() => {
    boardElementStore = new Map<string, Record<string, unknown>>();
    fokeraStore = new Map<string, Record<string, unknown>>();
    boardFirstMock = jest.fn();
    bubbleWhereMock = jest.fn(() => ({ all: jest.fn(async () => []) }));

    const prismaMock = {
      client: {
        transaction: jest.fn(async (cb: (tx: unknown) => Promise<void>) => cb(prismaMock)),
      },
      orm: {
        public: {
          ThoughtsBoard: {
            first: boardFirstMock,
            where: jest.fn(() => ({ updateFirst: jest.fn(async (patch: Record<string, unknown>) => patch) })),
          },
          ThoughtBubble: {
            where: (...args: unknown[]) => bubbleWhereMock(...args),
          },
          Fokera: {
            first: jest.fn(async ({ elementId }: { elementId: string }) => {
              for (const f of fokeraStore.values()) if (f.elementId === elementId) return f;
              return null;
            }),
            create: jest.fn(async (input: Record<string, unknown>) => {
              fokeraStore.set(String(input.id), input);
              return input;
            }),
            where: jest.fn((filter: { id?: string; thoughtsBoardId?: string }) => ({
              all: jest.fn(async () => Array.from(fokeraStore.values())),
              updateFirst: jest.fn(async (patch: Record<string, unknown>) => {
                if (filter.id && fokeraStore.has(filter.id)) {
                  const next = { ...fokeraStore.get(filter.id), ...patch };
                  fokeraStore.set(filter.id, next);
                  return next;
                }
                return patch;
              }),
              deleteFirst: jest.fn(async () => { if (filter.id) fokeraStore.delete(filter.id); }),
            })),
          },
          BoardElement: {
            create: jest.fn(async (input: Record<string, unknown>) => {
              boardElementStore.set(String(input.id), input);
              return input;
            }),
            createAll: jest.fn(async (rows: Record<string, unknown>[]) => {
              for (const r of rows) boardElementStore.set(String(r.id), r);
              return rows;
            }),
            where: jest.fn((filter: { id?: string; thoughtsBoardId?: string }) => ({
              all: jest.fn(async () =>
                Array.from(boardElementStore.values()).filter(
                  (r) => !filter.thoughtsBoardId || r.thoughtsBoardId === filter.thoughtsBoardId,
                ),
              ),
              updateFirst: jest.fn(async (patch: Record<string, unknown>) => {
                const current = filter.id ? boardElementStore.get(filter.id) : undefined;
                const next = { ...(current ?? {}), ...patch };
                if (filter.id) boardElementStore.set(filter.id, next);
                return next;
              }),
            })),
          },
        },
      },
    };

    const thoughtsBoardServiceMock = {
      checkEditPermission: jest.fn(async () => undefined),
    };
    migrationService = new BoardMigrationService(prismaMock as unknown as Prisma8Service);
    service = new BoardElementsService(
      prismaMock as unknown as Prisma8Service,
      thoughtsBoardServiceMock as unknown as ThoughtsBoardService,
      migrationService,
    );
  });

  it('should flatten BlockNote JSON arrays and plain strings into plain text', () => {
    expect(flattenFokeraContentToText('Hello Fokera')).toBe('Hello Fokera');
    expect(
      flattenFokeraContentToText([
        { type: 'paragraph', content: [{ type: 'text', text: 'Line 1' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Line 2' }] },
      ]),
    ).toBe('Line 1\nLine 2');
    expect(flattenFokeraContentToText(null)).toBe('');
  });

  it('should lazily migrate legacy ThoughtBubbles, Fokeras, and RedStrings on engineVersion=1 boards', async () => {
    const boardRecord = {
      id: 'board-1',
      type: 'TEAM' as const,
      projectId: 'proj-1',
      userId: null,
      isPublic: false,
      shareToken: null,
      seq: 0,
      engineVersion: 1,
      updatedAt: new Date(),
      strings: [{ id: 'str-1', fromFokeraId: 'fok-1', toFokeraId: 'fok-2', color: '#ef4444' }],
    };

    bubbleWhereMock = jest.fn(() => ({
      all: jest.fn(async () => [
        {
          id: 'bub-1',
          thoughtsBoardId: 'board-1',
          label: 'Architecture',
          color: '#10b981',
          positionX: 50,
          positionY: 60,
          width: 600,
          height: 450,
          thoughtBubbleId: null,
        },
      ]),
    }));

    fokeraStore.set('fok-1', {
      id: 'fok-1',
      thoughtsBoardId: 'board-1',
      name: 'Auth Note',
      content: [{ content: [{ text: 'Use Better Auth' }] }],
      positionX: 100,
      positionY: 120,
      width: 280,
      height: 180,
      color: '#f8fafc',
      thoughtBubbleId: 'bub-1',
      elementId: null,
    });
    fokeraStore.set('fok-2', {
      id: 'fok-2',
      thoughtsBoardId: 'board-1',
      name: 'DB Note',
      content: 'Use Prisma 8',
      positionX: 480,
      positionY: 120,
      width: 280,
      height: 180,
      color: '#f8fafc',
      thoughtBubbleId: null,
      elementId: null,
    });

    await migrationService.ensureBoardMigrated(boardRecord as unknown as ThoughtsBoardRecord);

    expect(boardElementStore.size).toBe(4);
    expect(boardElementStore.get('bub-1')?.type).toBe('container');
    expect(boardElementStore.get('card-fok-1')?.parentId).toBe('bub-1');
    expect((boardElementStore.get('card-fok-1')?.data as Record<string, unknown>).text).toBe('Use Better Auth');
    expect(fokeraStore.get('fok-1')?.elementId).toBe('card-fok-1');
    expect(boardElementStore.get('str-1')?.type).toBe('arrow');
  });

  it('should enforce deterministic LWW and sync card ops to Fokera', async () => {
    expect(shouldAcceptBoardOp(null, { version: 1, versionNonce: 50 })).toBe(true);
    expect(shouldAcceptBoardOp({ version: 2, versionNonce: 50 }, { version: 3, versionNonce: 99 })).toBe(true);
    expect(shouldAcceptBoardOp({ version: 2, versionNonce: 50 }, { version: 1, versionNonce: 10 })).toBe(false);
    expect(shouldAcceptBoardOp({ version: 2, versionNonce: 50 }, { version: 2, versionNonce: 20 })).toBe(true);
    expect(shouldAcceptBoardOp({ version: 2, versionNonce: 50 }, { version: 2, versionNonce: 80 })).toBe(false);

    boardFirstMock.mockResolvedValue({
      id: 'board-1',
      _type: 'TEAM',
      projectId: 'proj-1',
      isPublic: false,
      seq: 5,
      engineVersion: 2,
      strings: [],
      updatedAt: new Date().toISOString(),
    });

    const res1 = await service.applyBoardOps(
      'board-1',
      [
        {
          id: 'card-el-1',
          type: 'card',
          parentId: null,
          index: 'a0001',
          version: 2,
          versionNonce: 40,
          isDeleted: false,
          data: { x: 120, y: 160, width: 300, height: 200, title: 'Synced Card', text: 'Synced body' },
        },
      ],
      'user-1',
    );

    expect(res1.seq).toBe(6);
    expect(res1.accepted).toHaveLength(1);
    expect(fokeraStore.size).toBe(1);
    const createdFokera = Array.from(fokeraStore.values())[0]!;
    expect(createdFokera.name).toBe('Synced Card');
    expect(createdFokera.elementId).toBe('card-el-1');

    const res2 = await service.applyBoardOps(
      'board-1',
      [{ id: 'card-el-1', type: 'card', parentId: null, index: 'a0001', version: 1, versionNonce: 10, isDeleted: false, data: { title: 'Stale' } }],
      'user-1',
    );
    expect(res2.accepted).toHaveLength(0);
    expect(res2.rejected).toHaveLength(1);
    expect(res2.rejected[0]!.version).toBe(2);

    const res3 = await service.applyBoardOps(
      'board-1',
      [{ id: 'card-el-1', type: 'card', parentId: null, index: 'a0001', version: 3, versionNonce: 12, isDeleted: true, data: { title: 'Synced Card' } }],
      'user-1',
    );
    expect(res3.accepted).toHaveLength(1);
    expect(fokeraStore.size).toBe(0);
  });

  it('should batch create new elements using createAll', async () => {
    boardFirstMock.mockResolvedValue({
      id: 'board-batch',
      _type: 'PERSONAL',
      userId: 'user-1',
      seq: 0,
      engineVersion: 2,
      updatedAt: new Date().toISOString(),
    });

    const ops = [
      { id: 'el-b1', type: 'rect', parentId: null, index: 'a0001', version: 1, versionNonce: 1, isDeleted: false, data: { x: 10, y: 10 } },
      { id: 'el-b2', type: 'ellipse', parentId: null, index: 'a0002', version: 1, versionNonce: 2, isDeleted: false, data: { x: 20, y: 20 } },
    ];

    const res = await service.applyBoardOps('board-batch', ops, 'user-1');
    expect(res.accepted).toHaveLength(2);
    expect(boardElementStore.has('el-b1')).toBe(true);
    expect(boardElementStore.has('el-b2')).toBe(true);
  });

  it('should support shareToken read access, sinceSeq catch-up filtering, and reject oversized batches', async () => {
    boardFirstMock.mockResolvedValue({
      id: 'board-pub',
      _type: 'PERSONAL',
      userId: 'owner-1',
      isPublic: true,
      shareToken: 'tok-123',
      seq: 2,
      engineVersion: 2,
      strings: [],
      updatedAt: new Date().toISOString(),
    });

    boardElementStore.set('el-1', {
      id: 'el-1',
      thoughtsBoardId: 'board-pub',
      type: 'rect',
      parentId: null,
      index: 'a0001',
      data: { x: 10, y: 10 },
      version: 1,
      versionNonce: 1,
      seq: 1,
      isDeleted: false,
    });
    boardElementStore.set('el-2', {
      id: 'el-2',
      thoughtsBoardId: 'board-pub',
      type: 'ellipse',
      parentId: null,
      index: 'a0002',
      data: { x: 40, y: 40 },
      version: 1,
      versionNonce: 2,
      seq: 2,
      isDeleted: true,
    });

    const visible = await service.getBoardElements('board-pub', undefined, undefined, 'tok-123');
    expect(visible).toHaveLength(1);
    expect(visible[0]!.id).toBe('el-1');

    const delta = await service.getBoardElements('board-pub', undefined, 1, 'tok-123');
    expect(delta).toHaveLength(1);
    expect(delta[0]!.id).toBe('el-2');
    expect(delta[0]!.isDeleted).toBe(true);

    await expect(service.getBoardElements('board-pub', undefined, undefined, 'wrong-token')).rejects.toThrow(ForbiddenException);

    boardFirstMock.mockResolvedValueOnce(null);
    await expect(service.getBoardElements('missing-board', 'user-1')).rejects.toThrow(NotFoundException);

    const tooManyOps = Array.from({ length: 501 }, (_, i) => ({
      id: `el-${i}`,
      type: 'rect',
      index: 'a0',
      version: 1,
      versionNonce: 1,
      isDeleted: false,
      data: {},
    }));
    await expect(service.applyBoardOps('board-pub', tooManyOps, 'owner-1')).rejects.toThrow(BadRequestException);
  });
});
