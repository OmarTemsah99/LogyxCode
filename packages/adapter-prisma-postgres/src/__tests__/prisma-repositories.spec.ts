import { describe, expect, it, jest } from '@jest/globals';
import { UploadContext, UploadType } from '@logyx/core/domain';
import {
  BOOKMARK_DOCUMENT_FIELDS,
  DOCUMENT_METADATA_FIELDS,
  createPrismaPostgresPersistence,
  createPrismaProjectGraphReadAdapter,
} from '../index.js';
import type {
  Prisma8AggregateBuilder,
  Prisma8ClientLike,
  Prisma8FilterInput,
  Prisma8IncludeBuilder,
  Prisma8OrderBuilder,
  Prisma8OrderInput,
  Prisma8QueryChain,
  Prisma8Row,
  Prisma8WhereBuilder,
} from '../types/prisma8-client.js';
import {
  mapDocumentEntity,
  toCount,
  toDate,
  toNullableDate,
  toNumber,
  toSumNumber,
} from '../types/mappers.js';

interface RecordedCall {
  readonly method: string;
  readonly args: unknown[];
}

interface MockDelegateState {
  readonly calls: RecordedCall[];
  readonly whereBuilder: Prisma8WhereBuilder;
  readonly orderBuilder: Prisma8OrderBuilder;
  readonly delegate: Prisma8QueryChain;
  firstResult: Prisma8Row | null;
  allResult: Prisma8Row[] | null | undefined;
  createResult: Prisma8Row;
  updateResult: Prisma8Row;
  deleteAllResult: unknown;
  aggregateResult: unknown;
  throwOnAll?: Error;
  throwOnFirst?: Error;
  omitCreateAll?: boolean;
  omitForUpdate?: boolean;
  omitSum?: boolean;
  includeNestedSelects: string[][];
}

function createExprMock(field: string, recorder: RecordedCall[]) {
  return {
    eq: jest.fn((value: unknown) => {
      recorder.push({ method: `expr:${field}.eq`, args: [value] });
      return { op: 'eq', field, value };
    }),
    in: jest.fn((values: readonly unknown[]) => {
      recorder.push({ method: `expr:${field}.in`, args: [values] });
      return { op: 'in', field, values };
    }),
    isNull: jest.fn(() => {
      recorder.push({ method: `expr:${field}.isNull`, args: [] });
      return { op: 'isNull', field };
    }),
    isNotNull: jest.fn(() => {
      recorder.push({ method: `expr:${field}.isNotNull`, args: [] });
      return { op: 'isNotNull', field };
    }),
    gte: jest.fn((value: unknown) => {
      recorder.push({ method: `expr:${field}.gte`, args: [value] });
      return { op: 'gte', field, value };
    }),
    lte: jest.fn((value: unknown) => {
      recorder.push({ method: `expr:${field}.lte`, args: [value] });
      return { op: 'lte', field, value };
    }),
  };
}

function createWhereBuilder(recorder: RecordedCall[]): Prisma8WhereBuilder {
  const builder: Prisma8WhereBuilder = {
    id: createExprMock('id', recorder),
    sid: createExprMock('sid', recorder),
    docId: createExprMock('docId', recorder),
    sourceId: createExprMock('sourceId', recorder),
    targetId: createExprMock('targetId', recorder),
    projectId: createExprMock('projectId', recorder),
    documentId: createExprMock('documentId', recorder),
    folderId: createExprMock('folderId', recorder),
    authorId: createExprMock('authorId', recorder),
    uploadedBy: createExprMock('uploadedBy', recorder),
    organizationId: createExprMock('organizationId', recorder),
    userId: createExprMock('userId', recorder),
    ticketId: createExprMock('ticketId', recorder),
    thoughtsBoardId: createExprMock('thoughtsBoardId', recorder),
    context: createExprMock('context', recorder),
    deletedAt: createExprMock('deletedAt', recorder),
    createdAt: createExprMock('createdAt', recorder),
    project: {
      some: jest.fn((predicate: (row: Prisma8WhereBuilder) => unknown) => {
        recorder.push({ method: 'expr:project.some', args: [] });
        return predicate(builder);
      }),
    },
  };
  return builder;
}

function createOrderBuilder(recorder: RecordedCall[]): Prisma8OrderBuilder {
  return {
    createdAt: {
      asc: jest.fn(() => {
        recorder.push({ method: 'order:createdAt.asc', args: [] });
        return { field: 'createdAt', dir: 'asc' };
      }),
      desc: jest.fn(() => {
        recorder.push({ method: 'order:createdAt.desc', args: [] });
        return { field: 'createdAt', dir: 'desc' };
      }),
    },
    deletedAt: {
      asc: jest.fn(() => {
        recorder.push({ method: 'order:deletedAt.asc', args: [] });
        return { field: 'deletedAt', dir: 'asc' };
      }),
      desc: jest.fn(() => {
        recorder.push({ method: 'order:deletedAt.desc', args: [] });
        return { field: 'deletedAt', dir: 'desc' };
      }),
    },
  };
}

function createMockDelegate(
  options?: Pick<MockDelegateState, 'omitCreateAll' | 'omitForUpdate' | 'omitSum'>,
): MockDelegateState {
  const calls: RecordedCall[] = [];
  const whereBuilder = createWhereBuilder(calls);
  const orderBuilder = createOrderBuilder(calls);
  const includeNestedSelects: string[][] = [];

  const state: MockDelegateState = {
    calls,
    whereBuilder,
    orderBuilder,
    includeNestedSelects,
    firstResult: null,
    allResult: [],
    createResult: { id: 'created_1' },
    updateResult: { id: 'updated_1' },
    deleteAllResult: { count: 0 },
    aggregateResult: { size: 0 },
    omitCreateAll: options?.omitCreateAll,
    omitForUpdate: options?.omitForUpdate,
    omitSum: options?.omitSum,
    delegate: null as unknown as Prisma8QueryChain,
  };

  const chain: Prisma8QueryChain = {
    where(filter: Prisma8FilterInput): Prisma8QueryChain {
      if (typeof filter === 'function') {
        calls.push({ method: 'where:fn', args: [filter(whereBuilder)] });
      } else {
        calls.push({ method: 'where:obj', args: [filter] });
      }
      return chain;
    },
    select(...columns: string[]): Prisma8QueryChain {
      calls.push({ method: 'select', args: columns });
      return chain;
    },
    include(relation: string, nested?: Prisma8IncludeBuilder): Prisma8QueryChain {
      calls.push({ method: 'include', args: [relation] });
      if (nested) {
        const nestedChain: Prisma8QueryChain = {
          ...chain,
          select(...columns: string[]): Prisma8QueryChain {
            includeNestedSelects.push(columns);
            calls.push({ method: `include:${relation}.select`, args: columns });
            return nestedChain;
          },
          include(nestedRel: string): Prisma8QueryChain {
            calls.push({ method: `include:${relation}.${nestedRel}`, args: [] });
            return nestedChain;
          },
        };
        nested(nestedChain);
      }
      return chain;
    },
    orderBy(order: Prisma8OrderInput): Prisma8QueryChain {
      calls.push({ method: 'orderBy', args: [order(orderBuilder)] });
      return chain;
    },
    offset(count: number): Prisma8QueryChain {
      calls.push({ method: 'offset', args: [count] });
      return chain;
    },
    limit(count: number): Prisma8QueryChain {
      calls.push({ method: 'limit', args: [count] });
      return chain;
    },
    async first(filter?: Prisma8FilterInput): Promise<Prisma8Row | null> {
      calls.push({ method: 'first', args: filter ? [filter] : [] });
      if (state.throwOnFirst) {
        throw state.throwOnFirst;
      }
      return state.firstResult;
    },
    async all(): Promise<Prisma8Row[] | null | undefined> {
      calls.push({ method: 'all', args: [] });
      if (state.throwOnAll) {
        throw state.throwOnAll;
      }
      return state.allResult;
    },
    async create(data: Record<string, unknown>): Promise<Prisma8Row> {
      calls.push({ method: 'create', args: [data] });
      return { ...data, ...state.createResult };
    },
    async update(data: Record<string, unknown>): Promise<Prisma8Row> {
      calls.push({ method: 'update', args: [data] });
      return { ...state.updateResult, ...data };
    },
    async delete(): Promise<unknown> {
      calls.push({ method: 'delete', args: [] });
      return { deleted: true };
    },
    async deleteAll(): Promise<unknown> {
      calls.push({ method: 'deleteAll', args: [] });
      return state.deleteAllResult;
    },
    async aggregate(
      builder: (agg: Prisma8AggregateBuilder) => Record<string, unknown>,
    ): Promise<unknown> {
      const agg: Prisma8AggregateBuilder = state.omitSum
        ? {
            count: jest.fn(() => {
              calls.push({ method: 'aggregate:count', args: [] });
              return 'count';
            }),
          }
        : {
            sum: jest.fn((field: string) => {
              calls.push({ method: 'aggregate:sum', args: [field] });
              return `sum:${field}`;
            }),
            count: jest.fn(() => {
              calls.push({ method: 'aggregate:count', args: [] });
              return 'count';
            }),
          };
      calls.push({ method: 'aggregate', args: [builder(agg)] });
      return state.aggregateResult;
    },
  };

  if (!options?.omitCreateAll) {
    chain.createAll = async (rows: Record<string, unknown>[]): Promise<unknown> => {
      calls.push({ method: 'createAll', args: [rows] });
      return { count: rows.length };
    };
  }
  if (!options?.omitForUpdate) {
    chain.forUpdate = (): Prisma8QueryChain => {
      calls.push({ method: 'forUpdate', args: [] });
      return chain;
    };
  }

  state.delegate = chain;
  return state;
}

interface MockHarness {
  readonly client: Prisma8ClientLike;
  readonly txClient: Prisma8ClientLike;
  readonly transactionSpy: jest.Mock<
    <TResult>(callback: (tx: Prisma8ClientLike) => Promise<TResult>) => Promise<TResult>
  >;
  readonly models: Record<
    | 'Document'
    | 'DocumentOperation'
    | 'DocumentLink'
    | 'Bookmark'
    | 'Upload'
    | 'Project'
    | 'Folder'
    | 'Member'
    | 'User'
    | 'KanbanTicket'
    | 'ThoughtsBoard'
    | 'Fokera'
    | 'BoardElement'
    | 'TicketDocumentLink'
    | 'TicketFokeraLink',
    MockDelegateState
  >;
  readonly txDocument: MockDelegateState;
}

function createHarness(): MockHarness {
  const models = {
    Document: createMockDelegate(),
    DocumentOperation: createMockDelegate(),
    DocumentLink: createMockDelegate(),
    Bookmark: createMockDelegate(),
    Upload: createMockDelegate(),
    Project: createMockDelegate(),
    Folder: createMockDelegate(),
    Member: createMockDelegate(),
    User: createMockDelegate(),
    KanbanTicket: createMockDelegate(),
    ThoughtsBoard: createMockDelegate(),
    Fokera: createMockDelegate(),
    BoardElement: createMockDelegate(),
    TicketDocumentLink: createMockDelegate(),
    TicketFokeraLink: createMockDelegate(),
  };

  const txDocument = createMockDelegate();

  const txClient: Prisma8ClientLike = {
    orm: {
      public: {
        Document: txDocument.delegate,
        DocumentOperation: models.DocumentOperation.delegate,
        DocumentLink: models.DocumentLink.delegate,
        Bookmark: models.Bookmark.delegate,
        Upload: models.Upload.delegate,
        Project: models.Project.delegate,
        Folder: models.Folder.delegate,
        Member: models.Member.delegate,
        User: models.User.delegate,
      },
    },
    async transaction<TResult>(
      callback: (tx: Prisma8ClientLike) => Promise<TResult>,
    ): Promise<TResult> {
      return callback(txClient);
    },
  };

  const transactionSpy = jest.fn(
    async <TResult>(
      callback: (tx: Prisma8ClientLike) => Promise<TResult>,
    ): Promise<TResult> => callback(txClient),
  );

  const client: Prisma8ClientLike = {
    orm: {
      public: {
        Document: models.Document.delegate,
        DocumentOperation: models.DocumentOperation.delegate,
        DocumentLink: models.DocumentLink.delegate,
        Bookmark: models.Bookmark.delegate,
        Upload: models.Upload.delegate,
        Project: models.Project.delegate,
        Folder: models.Folder.delegate,
        Member: models.Member.delegate,
        User: models.User.delegate,
        KanbanTicket: models.KanbanTicket.delegate,
        ThoughtsBoard: models.ThoughtsBoard.delegate,
        Fokera: models.Fokera.delegate,
        BoardElement: models.BoardElement.delegate,
        TicketDocumentLink: models.TicketDocumentLink.delegate,
        TicketFokeraLink: models.TicketFokeraLink.delegate,
      },
    },
    transaction: transactionSpy,
  };

  return { client, txClient, transactionSpy, models, txDocument };
}

function hasCall(state: MockDelegateState, method: string): boolean {
  return state.calls.some((call) => call.method === method);
}

describe('Prisma 8 Postgres Adapters', () => {
  describe('DocumentRepository', () => {
    it('enforces soft-delete filtering on findById and supports includeDeleted & forUpdate', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T12:00:00.000Z';

      harness.models.Document.firstResult = {
        id: 'doc_1',
        sid: 42,
        name: 'Architecture',
        authorId: 'u_1',
        projectId: 'p_1',
        folderId: null,
        isPublic: false,
        shareToken: null,
        version: 3,
        updatedBy: 'u_1',
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        content: [{ id: 'b1' }],
        rawContent: 'hello',
        author: { id: 'u_1', name: 'Omar', email: 'omar@test.io', image: null },
      };

      const doc = await repositories.documents.findById('doc_1');
      expect(doc?.id).toBe('doc_1');
      expect(doc?.sid).toBe(42);
      expect(doc?.createdAt).toBeInstanceOf(Date);
      expect(doc?.author?.name).toBe('Omar');
      expect(hasCall(harness.models.Document, 'expr:deletedAt.isNull')).toBe(true);
      expect(hasCall(harness.models.Document, 'include')).toBe(true);

      harness.models.Document.calls.length = 0;
      await repositories.documents.findById('doc_1', {
        includeDeleted: true,
        forUpdate: true,
      });
      expect(hasCall(harness.models.Document, 'expr:deletedAt.isNull')).toBe(false);
      expect(hasCall(harness.models.Document, 'forUpdate')).toBe(true);
      expect(hasCall(harness.models.Document, 'include')).toBe(false);
    });

    it('finds documents by sid and shareToken', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Document.firstResult = null;
      expect(await repositories.documents.findBySid(7)).toBeNull();
      expect(hasCall(harness.models.Document, 'expr:sid.eq')).toBe(true);
      expect(hasCall(harness.models.Document, 'expr:deletedAt.isNull')).toBe(true);

      harness.models.Document.calls.length = 0;
      harness.models.Document.firstResult = {
        id: 'doc_pub',
        sid: 7,
        name: 'Public',
        authorId: 'u_1',
        projectId: 'p_1',
        isPublic: true,
        shareToken: 'tok_1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      const pub = await repositories.documents.findByShareToken('tok_1');
      expect(pub?.shareToken).toBe('tok_1');
      expect(
        harness.models.Document.calls.find((c) => c.method === 'where:obj')?.args[0],
      ).toEqual({ shareToken: 'tok_1', isPublic: true, deletedAt: null });
    });

    it('projects metadata columns when includeContent is false and skips select when true', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Document.allResult = [
        {
          id: 'doc_1',
          sid: 1,
          name: 'List Item',
          authorId: 'u_1',
          projectId: 'p_1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          version: 1,
          deletedAt: null,
        },
      ];

      const metadataList = await repositories.documents.list({
        workspaceId: 'ws_1',
        projectId: 'p_1',
        skip: 5,
        take: 10,
        includeContent: false,
      });
      expect(metadataList).toHaveLength(1);
      expect('content' in (metadataList[0] ?? {})).toBe(false);
      expect(hasCall(harness.models.Document, 'expr:project.some')).toBe(true);
      expect(hasCall(harness.models.Document, 'expr:organizationId.eq')).toBe(true);
      expect(hasCall(harness.models.Document, 'expr:projectId.eq')).toBe(true);
      expect(hasCall(harness.models.Document, 'expr:deletedAt.isNull')).toBe(true);
      expect(
        harness.models.Document.calls.find((c) => c.method === 'select')?.args,
      ).toEqual([...DOCUMENT_METADATA_FIELDS]);
      expect(
        harness.models.Document.calls.find((c) => c.method === 'offset')?.args,
      ).toEqual([5]);
      expect(
        harness.models.Document.calls.find((c) => c.method === 'limit')?.args,
      ).toEqual([10]);

      harness.models.Document.calls.length = 0;
      await repositories.documents.list({
        workspaceId: 'ws_1',
        includeContent: true,
      });
      expect(hasCall(harness.models.Document, 'select')).toBe(false);
    });

    it('handles listDeletedByWorkspace, create, update, softDelete, restore, hardDelete, and purges', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const since = new Date('2026-01-01T00:00:00.000Z');
      const deletedAt = new Date('2026-01-05T00:00:00.000Z');

      harness.models.Document.allResult = [{ id: 'del_1', deletedAt }];
      const deleted = await repositories.documents.listDeletedByWorkspace('ws_1', since);
      expect(deleted).toHaveLength(1);
      expect(hasCall(harness.models.Document, 'expr:deletedAt.isNotNull')).toBe(true);
      expect(hasCall(harness.models.Document, 'expr:deletedAt.gte')).toBe(true);

      harness.models.Document.createResult = {
        id: 'doc_new',
        sid: 10,
        createdAt: deletedAt,
        updatedAt: deletedAt,
      };
      const created = await repositories.documents.create({
        name: 'New',
        content: [{ id: 'b1' }],
        rawContent: 'New md',
        authorId: 'u_1',
        projectId: 'p_1',
      });
      expect(created.id).toBe('doc_new');
      expect(created.content).toEqual([{ id: 'b1' }]);

      harness.models.Document.updateResult = {
        id: 'doc_new',
        name: 'Renamed',
        version: 2,
      };
      const updated = await repositories.documents.update('doc_new', {
        name: 'Renamed',
        version: 2,
      });
      expect(updated.name).toBe('Renamed');

      await repositories.documents.softDelete('doc_new', deletedAt);
      await repositories.documents.restore('doc_new');
      await repositories.documents.hardDelete('doc_new');

      harness.models.Document.deleteAllResult = { count: 3 };
      expect(await repositories.documents.deleteDeletedByAuthor('u_1')).toBe(3);

      harness.models.Document.deleteAllResult = [{ id: 'a' }, { id: 'b' }];
      expect(await repositories.documents.purgeExpired(since)).toBe(2);
    });

    it('manages DocumentOperations and DocumentLinks with batch & fallback paths', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      await repositories.documents.createOperations([]);
      expect(harness.models.DocumentOperation.calls).toHaveLength(0);

      await repositories.documents.createOperations([
        {
          docId: 'd_1',
          blockId: 'b_1',
          userId: 'u_1',
          opType: 'insert',
          beforeData: null,
          afterData: { id: 'b_1' },
        },
      ]);
      expect(hasCall(harness.models.DocumentOperation, 'createAll')).toBe(true);

      harness.models.DocumentOperation.allResult = [
        {
          id: 'op_1',
          docId: 'd_1',
          blockId: 'b_1',
          userId: 'u_1',
          opType: 'insert',
          beforeData: null,
          afterData: { id: 'b_1' },
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ];
      expect(await repositories.documents.listOperations('d_1')).toHaveLength(1);
      harness.models.DocumentOperation.deleteAllResult = 4;
      expect(
        await repositories.documents.purgeExpiredOperations(new Date()),
      ).toBe(4);

      harness.models.DocumentLink.allResult = [
        {
          id: 'l_1',
          sourceId: 'd_1',
          targetId: 'd_2',
          projectId: 'p_1',
          createdAt: '2026-01-01T00:00:00.000Z',
          source: { id: 'd_1', name: 'Source' },
          target: { id: 'd_2', name: 'Target' },
        },
      ];
      expect(await repositories.documents.listLinksBySource('d_1')).toHaveLength(1);
      expect(
        (await repositories.documents.listBacklinkDocuments('d_2'))[0]?.id,
      ).toBe('d_1');
      expect(
        (await repositories.documents.listOutgoingLinkDocuments('d_1'))[0]?.id,
      ).toBe('d_2');

      await repositories.documents.replaceLinks('d_1', 'p_1', ['d_3'], ['d_2']);
      expect(hasCall(harness.models.DocumentLink, 'expr:targetId.in')).toBe(true);
      expect(hasCall(harness.models.DocumentLink, 'deleteAll')).toBe(true);
      expect(hasCall(harness.models.DocumentLink, 'createAll')).toBe(true);

      // Fallback without createAll
      const fallbackOp = createMockDelegate({ omitCreateAll: true });
      const fallbackClient: Prisma8ClientLike = {
        ...harness.client,
        orm: {
          public: {
            ...harness.client.orm.public,
            DocumentOperation: fallbackOp.delegate,
          },
        },
      };
      const fallbackRepos = createPrismaPostgresPersistence(fallbackClient).repositories;
      await fallbackRepos.documents.createOperations([
        {
          docId: 'd_1',
          blockId: 'b_2',
          userId: 'u_1',
          opType: 'update',
          beforeData: {},
          afterData: {},
        },
      ]);
      expect(hasCall(fallbackOp, 'create')).toBe(true);
    });
  });

  describe('ProjectGraphReadPort', () => {
    it('loads full snapshot, skips deleted board elements, and applies optional decrypt callback', async () => {
      const harness = createHarness();
      const decryptFn = jest.fn(async (_ws: string, data: unknown) => ({
        ...(data as Record<string, unknown>),
        decrypted: true,
      }));
      const graphAdapter = createPrismaProjectGraphReadAdapter(harness.client, {
        decryptBoardElementData: decryptFn,
      });

      harness.models.Document.allResult = [
        { id: 'd_1', name: 'Spec' },
        { id: 'd_2', name: '' },
      ];
      harness.models.DocumentLink.allResult = [{ sourceId: 'd_1', targetId: 'd_2' }];
      harness.models.KanbanTicket.allResult = [
        { id: 't_1', title: 'Build adapter' },
        { id: 't_2', title: '' },
      ];
      harness.models.TicketDocumentLink.allResult = [
        { ticketId: 't_1', documentId: 'd_1' },
      ];
      harness.models.TicketFokeraLink.allResult = [
        { ticketId: 't_1', fokeraId: 'f_1' },
      ];
      harness.models.ThoughtsBoard.firstResult = { id: 'board_1' };
      harness.models.Fokera.allResult = [
        { id: 'f_1', elementId: 'el_1', name: 'Idea' },
        { id: 'f_2', elementId: null, name: '' },
      ];
      harness.models.BoardElement.allResult = [
        { id: 'el_1', type: 'card', parentId: 'bub_1', isDeleted: false, data: { title: 'Raw' } },
        { id: 'el_del', type: 'card', parentId: null, isDeleted: true, data: { title: 'Deleted' } },
      ];

      const snapshot = await graphAdapter.loadSnapshot('p_1', 'ws_1');
      expect(snapshot.documents).toEqual([
        { id: 'd_1', name: 'Spec' },
        { id: 'd_2', name: 'Untitled Document' },
      ]);
      expect(snapshot.tickets).toEqual([
        { id: 't_1', title: 'Build adapter' },
        { id: 't_2', title: 'Ticket' },
      ]);
      expect(snapshot.fokeras).toEqual([
        { id: 'f_1', elementId: 'el_1', name: 'Idea' },
        { id: 'f_2', elementId: 'f_2', name: 'Fokera Card' },
      ]);
      expect(snapshot.boardElements).toEqual([
        {
          id: 'el_1',
          type: 'card',
          parentId: 'bub_1',
          isDeleted: false,
          data: { title: 'Raw', decrypted: true },
        },
      ]);
      expect(decryptFn).toHaveBeenCalledTimes(1);
    });

    it('gracefully handles partial mocked tables and failing optional loaders', async () => {
      const harness = createHarness();
      harness.models.Document.allResult = [{ id: 'd_1', name: 'Only Doc' }];
      harness.models.DocumentLink.allResult = [];

      const partialClient: Prisma8ClientLike = {
        orm: {
          public: {
            Document: harness.models.Document.delegate,
            DocumentOperation: harness.models.DocumentOperation.delegate,
            DocumentLink: harness.models.DocumentLink.delegate,
            Bookmark: harness.models.Bookmark.delegate,
            Upload: harness.models.Upload.delegate,
            Project: harness.models.Project.delegate,
            Folder: harness.models.Folder.delegate,
            Member: harness.models.Member.delegate,
            User: harness.models.User.delegate,
          },
        },
        transaction: harness.transactionSpy,
      };

      const partialSnapshot = await createPrismaProjectGraphReadAdapter(
        partialClient,
      ).loadSnapshot('p_1', 'ws_1');
      expect(partialSnapshot.tickets).toEqual([]);
      expect(partialSnapshot.fokeras).toEqual([]);
      expect(partialSnapshot.boardElements).toEqual([]);

      harness.models.KanbanTicket.throwOnAll = new Error('missing table');
      harness.models.ThoughtsBoard.throwOnFirst = new Error('missing board');
      const errorResilient = await createPrismaProjectGraphReadAdapter(
        harness.client,
      ).loadSnapshot('p_1', 'ws_1');
      expect(errorResilient.tickets).toEqual([]);
      expect(errorResilient.boardElements).toEqual([]);
    });
  });

  describe('BookmarkRepository', () => {
    it('supports findByUserAndDocument, create, deleteById, and listByUser projection', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Bookmark.firstResult = {
        id: 'bm_1',
        userId: 'u_1',
        documentId: 'd_1',
        projectId: 'p_1',
        createdAt: '2026-01-01T00:00:00.000Z',
      };
      expect(
        (await repositories.bookmarks.findByUserAndDocument('u_1', 'd_1'))?.id,
      ).toBe('bm_1');

      harness.models.Bookmark.createResult = {
        id: 'bm_2',
        createdAt: '2026-01-02T00:00:00.000Z',
      };
      const created = await repositories.bookmarks.create({
        userId: 'u_1',
        documentId: 'd_2',
        projectId: 'p_1',
      });
      expect(created.id).toBe('bm_2');

      await repositories.bookmarks.deleteById('bm_2');
      expect(hasCall(harness.models.Bookmark, 'delete')).toBe(true);

      harness.models.Bookmark.allResult = [
        {
          id: 'bm_1',
          userId: 'u_1',
          documentId: 'd_1',
          projectId: 'p_1',
          createdAt: '2026-01-01T00:00:00.000Z',
          document: { id: 'd_1', name: 'Pinned' },
        },
      ];
      const listed = await repositories.bookmarks.listByUser('u_1', 'p_1');
      expect(listed[0]?.document?.name).toBe('Pinned');
      expect(harness.models.Bookmark.includeNestedSelects[0]).toEqual([
        ...BOOKMARK_DOCUMENT_FIELDS,
      ]);
      expect(hasCall(harness.models.Bookmark, 'order:createdAt.desc')).toBe(true);
    });
  });

  describe('UploadRepository', () => {
    it('maps _type ↔ type on create and falls back updatedAt to createdAt', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const createdAt = '2026-02-01T00:00:00.000Z';

      harness.models.Upload.createResult = {
        id: 'up_1',
        _type: UploadType.IMAGE,
        createdAt,
      };

      const created = await repositories.uploads.create({
        key: 'u_1/a.png',
        url: 'https://cdn.test/a.png',
        filename: 'a.png',
        mimeType: 'image/png',
        size: 2048,
        type: UploadType.IMAGE,
        context: UploadContext.EDITOR_INLINE,
        uploadedBy: 'u_1',
        documentId: 'd_1',
        projectId: 'p_1',
      });

      const createPayload = harness.models.Upload.calls.find(
        (c) => c.method === 'create',
      )?.args[0] as Record<string, unknown>;
      expect(createPayload._type).toBe(UploadType.IMAGE);
      expect('type' in createPayload).toBe(false);
      expect(created.type).toBe(UploadType.IMAGE);
      expect(created.updatedAt.toISOString()).toBe(createdAt);
    });

    it('supports findById, findByIdWithRelations, update, softDelete, restore, and deletes', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Upload.firstResult = {
        id: 'up_1',
        _type: UploadType.VIDEO,
        context: UploadContext.TICKET_ATTACHMENT,
        project: { id: 'p_1', organizationId: 'ws_1', name: 'Proj' },
        document: {
          id: 'd_1',
          name: 'Doc',
          projectId: 'p_1',
          project: { id: 'p_1', organizationId: 'ws_1' },
        },
        folder: {
          id: 'f_1',
          projectId: 'p_1',
          project: { id: 'p_1', organizationId: 'ws_1' },
        },
        user: { id: 'u_1', name: 'Alice', email: 'a@test.io' },
      };

      const found = await repositories.uploads.findById('up_1');
      expect(found?.type).toBe(UploadType.VIDEO);
      expect(hasCall(harness.models.Upload, 'expr:deletedAt.isNull')).toBe(true);

      harness.models.Upload.calls.length = 0;
      const withRel = await repositories.uploads.findByIdWithRelations('up_1');
      expect(withRel?.project?.organizationId).toBe('ws_1');
      expect(withRel?.document?.project?.organizationId).toBe('ws_1');
      expect(withRel?.folder?.project?.organizationId).toBe('ws_1');
      expect(withRel?.user?.name).toBe('Alice');

      await repositories.uploads.update('up_1', {
        filename: 'renamed.mp4',
        folderId: 'f_2',
      });
      await repositories.uploads.softDelete('up_1', new Date());
      await repositories.uploads.restore('up_1');
      await repositories.uploads.hardDelete('up_1');

      expect(await repositories.uploads.hardDeleteManyByIds([])).toBe(0);
      harness.models.Upload.deleteAllResult = { count: 2 };
      expect(
        await repositories.uploads.hardDeleteManyByIds(['up_1', 'up_2']),
      ).toBe(2);
    });

    it('filters deleted uploads by workspace across project/document/folder relations and lists scoped uploads', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Upload.allResult = [
        { id: 'u_ws1_proj', project: { id: 'p1', organizationId: 'ws_1' } },
        {
          id: 'u_ws1_doc',
          document: {
            id: 'd1',
            name: 'D',
            projectId: 'p1',
            project: { id: 'p1', organizationId: 'ws_1' },
          },
        },
        {
          id: 'u_ws1_folder',
          folder: {
            id: 'f1',
            projectId: 'p1',
            project: { id: 'p1', organizationId: 'ws_1' },
          },
        },
        { id: 'u_ws2', project: { id: 'p2', organizationId: 'ws_2' } },
      ];

      const ws1Deleted = await repositories.uploads.listDeletedByWorkspace('ws_1');
      expect(ws1Deleted.map((u) => u.id)).toEqual([
        'u_ws1_proj',
        'u_ws1_doc',
        'u_ws1_folder',
      ]);
      expect(await repositories.uploads.listDeletedByWorkspace('')).toHaveLength(4);

      harness.models.Upload.allResult = [{ id: 'u_a', _type: UploadType.FILE }];
      expect(await repositories.uploads.listDeletedByUploader('u_1')).toHaveLength(1);
      expect(await repositories.uploads.listExpiredDeleted(new Date())).toHaveLength(1);
      expect(await repositories.uploads.listByDocument('d_1')).toHaveLength(1);
      expect(await repositories.uploads.listByProject('p_1')).toHaveLength(1);
      expect(await repositories.uploads.listInlineByDocument('d_1')).toHaveLength(1);
      expect(
        await repositories.uploads.listByUploaderAndContext(
          'u_1',
          UploadContext.USER_AVATAR,
        ),
      ).toHaveLength(1);
    });

    it('computes sumActiveSizeByWorkspace with sum, _sum fallback, bigint, string, and count fallback', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Upload.aggregateResult = { size: 4096 };
      expect(await repositories.uploads.sumActiveSizeByWorkspace('ws_1')).toBe(4096);
      expect(hasCall(harness.models.Upload, 'aggregate:sum')).toBe(true);

      harness.models.Upload.aggregateResult = { _sum: { size: '8192' } };
      expect(await repositories.uploads.sumActiveSizeByWorkspace('ws_1')).toBe(8192);

      harness.models.Upload.aggregateResult = { size: BigInt(16384) };
      expect(await repositories.uploads.sumActiveSizeByWorkspace('ws_1')).toBe(16384);

      harness.models.Upload.aggregateResult = null;
      expect(await repositories.uploads.sumActiveSizeByWorkspace('ws_1')).toBe(0);

      const noSumUpload = createMockDelegate({ omitSum: true });
      noSumUpload.aggregateResult = { size: 512 };
      const fallbackClient: Prisma8ClientLike = {
        ...harness.client,
        orm: {
          public: {
            ...harness.client.orm.public,
            Upload: noSumUpload.delegate,
          },
        },
      };
      const sum = await createPrismaPostgresPersistence(
        fallbackClient,
      ).repositories.uploads.sumActiveSizeByWorkspace('ws_1');
      expect(sum).toBe(512);
      expect(hasCall(noSumUpload, 'aggregate:count')).toBe(true);
    });
  });

  describe('Workspace read adapters & UnitOfWork', () => {
    it('reads memberships, projects, folders, and user profiles', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);

      harness.models.Member.firstResult = {
        id: 'm_1',
        organizationId: 'ws_1',
        userId: 'u_1',
        role: 'owner',
      };
      harness.models.Member.allResult = [harness.models.Member.firstResult];
      expect((await repositories.memberships.findMember('ws_1', 'u_1'))?.role).toBe(
        'owner',
      );
      expect(await repositories.memberships.listMembers('ws_1')).toHaveLength(1);

      harness.models.Project.firstResult = { id: 'p_1', organizationId: 'ws_1' };
      harness.models.Project.deleteAllResult = { count: 2 };
      expect((await repositories.projects.findById('p_1'))?.organizationId).toBe('ws_1');
      await repositories.projects.hardDelete('p_1');
      expect(await repositories.projects.deleteDeletedByAuthor('u_1')).toBe(2);

      harness.models.Folder.firstResult = {
        id: 'f_1',
        projectId: 'p_1',
        project: { id: 'p_1', organizationId: 'ws_1' },
      };
      harness.models.Folder.deleteAllResult = { count: 1 };
      expect((await repositories.folders.findById('f_1'))?.project?.organizationId).toBe(
        'ws_1',
      );
      await repositories.folders.hardDelete('f_1');
      expect(await repositories.folders.deleteDeletedByAuthor('u_1')).toBe(1);

      harness.models.User.firstResult = { id: 'u_1', name: 'Omar', email: 'o@test.io' };
      expect((await repositories.users.findById('u_1'))?.name).toBe('Omar');
      await repositories.users.updateImage('u_1', 'https://cdn.test/avatar.png');
      expect(
        harness.models.User.calls.find((c) => c.method === 'update')?.args[0],
      ).toEqual({ image: 'https://cdn.test/avatar.png' });
    });

    it('delegates UnitOfWork.run to client.transaction with tx-scoped repositories', async () => {
      const harness = createHarness();
      const { unitOfWork } = createPrismaPostgresPersistence(harness.client);
      harness.txDocument.updateResult = { id: 'doc_1', version: 2 };

      const result = await unitOfWork.run(async (repos) =>
        repos.documents.update('doc_1', { version: 2 }),
      );

      expect(harness.transactionSpy).toHaveBeenCalledTimes(1);
      expect(result.version).toBe(2);
      expect(hasCall(harness.txDocument, 'update')).toBe(true);
      expect(hasCall(harness.models.Document, 'update')).toBe(false);
    });
  });

  describe('mappers edge cases', () => {
    it('coerces invalid dates, numbers, counts, sums, and projects cleanly', () => {
      const fallback = new Date('2026-01-01T00:00:00.000Z');
      expect(toDate('not-a-date', fallback)).toBe(fallback);
      expect(toNullableDate('not-a-date')).toBeNull();
      expect(toNumber('bad', 9)).toBe(9);
      expect(toCount({ count: 5 })).toBe(5);
      expect(toCount(undefined, 7)).toBe(7);
      expect(toSumNumber({ other: 1 })).toBe(0);

      const doc = mapDocumentEntity({
        id: 'd_1',
        rawContent: 'md',
        project: { id: 'p_1', organizationId: 'ws_1' },
      });
      expect(doc.rawContent).toBe('md');
      expect(doc.project?.organizationId).toBe('ws_1');
    });
  });
});
