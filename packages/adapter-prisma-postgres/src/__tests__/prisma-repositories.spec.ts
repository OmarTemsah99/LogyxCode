import { describe, expect, it, jest } from '@jest/globals';
import {
  BoardType,
  TicketPriority,
  UploadContext,
  UploadType,
} from '@logyx/core/domain';
import {
  BOOKMARK_DOCUMENT_FIELDS,
  DOCUMENT_METADATA_FIELDS,
  FOKERA_METADATA_FIELDS,
  TICKET_METADATA_FIELDS,
  createPrismaFolderReadAdapter,
  createPrismaMembershipReadAdapter,
  createPrismaPostgresPersistence,
  createPrismaProjectGraphReadAdapter,
  createPrismaProjectReadAdapter,
  createPrismaUserProfileAdapter,
} from '../index.js';
import {
  updateMany,
  type Prisma8AggregateBuilder,
  type Prisma8ClientLike,
  type Prisma8FilterInput,
  type Prisma8IncludeBuilder,
  type Prisma8OrderBuilder,
  type Prisma8OrderInput,
  type Prisma8PublicNamespace,
  type Prisma8QueryChain,
  type Prisma8Row,
  type Prisma8WhereBuilder,
} from '../types/prisma8-client.js';
import {
  mapBoardElementEntity,
  mapDocumentEntity,
  mapFokeraEntity,
  mapKanbanColumnEntity,
  mapKanbanTicketEntity,
  mapNotificationEntity,
  mapPluginRecordEntity,
  mapSyncChangeEntity,
  mapSyncCursorEntity,
  mapThoughtBubbleEntity,
  mapThoughtsBoardEntity,
  mapTicketAssigneeEntity,
  mapTicketAttachmentEntity,
  mapTicketCommentEntity,
  mapTicketDocumentLinkEntity,
  mapTicketFokeraLinkEntity,
  mapTicketWatcherEntity,
  toCount,
  toDate,
  toMaxNumber,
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
  createAllResult?: unknown;
  updateResult: Prisma8Row;
  updateAllResult: unknown;
  deleteAllResult: unknown;
  aggregateResult: unknown;
  throwOnAll?: Error;
  throwOnFirst?: Error;
  omitCreateAll?: boolean;
  omitUpdateAll?: boolean;
  omitForUpdate?: boolean;
  omitSum?: boolean;
  omitMax?: boolean;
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
    like: jest.fn((pattern: string) => {
      recorder.push({ method: `expr:${field}.like`, args: [pattern] });
      return { op: 'like', field, pattern };
    }),
    ilike: jest.fn((pattern: string) => {
      recorder.push({ method: `expr:${field}.ilike`, args: [pattern] });
      return { op: 'ilike', field, pattern };
    }),
    gt: jest.fn((value: unknown) => {
      recorder.push({ method: `expr:${field}.gt`, args: [value] });
      return { op: 'gt', field, value };
    }),
    lt: jest.fn((value: unknown) => {
      recorder.push({ method: `expr:${field}.lt`, args: [value] });
      return { op: 'lt', field, value };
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
    parentId: createExprMock('parentId', recorder),
    authorId: createExprMock('authorId', recorder),
    actorId: createExprMock('actorId', recorder),
    updatedBy: createExprMock('updatedBy', recorder),
    uploadedBy: createExprMock('uploadedBy', recorder),
    organizationId: createExprMock('organizationId', recorder),
    userId: createExprMock('userId', recorder),
    ticketId: createExprMock('ticketId', recorder),
    uploadId: createExprMock('uploadId', recorder),
    fokeraId: createExprMock('fokeraId', recorder),
    status: createExprMock('status', recorder),
    position: createExprMock('position', recorder),
    completedAt: createExprMock('completedAt', recorder),
    dueDate: createExprMock('dueDate', recorder),
    thoughtsBoardId: createExprMock('thoughtsBoardId', recorder),
    elementId: createExprMock('elementId', recorder),
    thoughtBubbleId: createExprMock('thoughtBubbleId', recorder),
    shareToken: createExprMock('shareToken', recorder),
    isPublic: createExprMock('isPublic', recorder),
    _type: createExprMock('_type', recorder),
    context: createExprMock('context', recorder),
    email: createExprMock('email', recorder),
    name: createExprMock('name', recorder),
    title: createExprMock('title', recorder),
    rawContent: createExprMock('rawContent', recorder),
    slug: createExprMock('slug', recorder),
    keyHash: createExprMock('keyHash', recorder),
    deletedAt: createExprMock('deletedAt', recorder),
    createdAt: createExprMock('createdAt', recorder),
    project: {
      some: jest.fn((predicate: (row: Prisma8WhereBuilder) => unknown) => {
        recorder.push({ method: 'expr:project.some', args: [] });
        return predicate(builder);
      }),
    },
    thoughtsBoard: {
      some: jest.fn((predicate: (row: Prisma8WhereBuilder) => unknown) => {
        recorder.push({ method: 'expr:thoughtsBoard.some', args: [] });
        return predicate(builder);
      }),
    },
    workspaceId: createExprMock('workspaceId', recorder),
    pluginId: createExprMock('pluginId', recorder),
    namespace: createExprMock('namespace', recorder),
    key: createExprMock('key', recorder),
    deviceId: createExprMock('deviceId', recorder),
    seq: createExprMock('seq', recorder),
    mutationId: createExprMock('mutationId', recorder),
    entityType: createExprMock('entityType', recorder),
    entityId: createExprMock('entityId', recorder),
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
    updatedAt: {
      asc: jest.fn(() => {
        recorder.push({ method: 'order:updatedAt.asc', args: [] });
        return { field: 'updatedAt', dir: 'asc' };
      }),
      desc: jest.fn(() => {
        recorder.push({ method: 'order:updatedAt.desc', args: [] });
        return { field: 'updatedAt', dir: 'desc' };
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
    position: {
      asc: jest.fn(() => {
        recorder.push({ method: 'order:position.asc', args: [] });
        return { field: 'position', dir: 'asc' };
      }),
      desc: jest.fn(() => {
        recorder.push({ method: 'order:position.desc', args: [] });
        return { field: 'position', dir: 'desc' };
      }),
    },
    seq: {
      asc: jest.fn(() => {
        recorder.push({ method: 'order:seq.asc', args: [] });
        return { field: 'seq', dir: 'asc' };
      }),
      desc: jest.fn(() => {
        recorder.push({ method: 'order:seq.desc', args: [] });
        return { field: 'seq', dir: 'desc' };
      }),
    },
    key: {
      asc: jest.fn(() => {
        recorder.push({ method: 'order:key.asc', args: [] });
        return { field: 'key', dir: 'asc' };
      }),
      desc: jest.fn(() => {
        recorder.push({ method: 'order:key.desc', args: [] });
        return { field: 'key', dir: 'desc' };
      }),
    },
  };
}

function createMockDelegate(
  options?: Pick<
    MockDelegateState,
    'omitCreateAll' | 'omitUpdateAll' | 'omitForUpdate' | 'omitSum' | 'omitMax'
  >,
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
    updateAllResult: { count: 0 },
    deleteAllResult: { count: 0 },
    aggregateResult: { size: 0 },
    omitCreateAll: options?.omitCreateAll,
    omitUpdateAll: options?.omitUpdateAll,
    omitForUpdate: options?.omitForUpdate,
    omitSum: options?.omitSum,
    omitMax: options?.omitMax,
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
      const agg: Prisma8AggregateBuilder = {
        count: jest.fn(() => {
          calls.push({ method: 'aggregate:count', args: [] });
          return 'count';
        }),
      };
      if (!state.omitSum) {
        agg.sum = jest.fn((field: string) => {
          calls.push({ method: 'aggregate:sum', args: [field] });
          return `sum:${field}`;
        });
      }
      if (!state.omitMax) {
        agg.max = jest.fn((field: string) => {
          calls.push({ method: 'aggregate:max', args: [field] });
          return `max:${field}`;
        });
      }
      calls.push({ method: 'aggregate', args: [builder(agg)] });
      return state.aggregateResult;
    },
  };

  if (!options?.omitCreateAll) {
    chain.createAll = async (rows: Record<string, unknown>[]): Promise<unknown> => {
      calls.push({ method: 'createAll', args: [rows] });
      return state.createAllResult !== undefined
        ? state.createAllResult
        : { count: rows.length };
    };
  }
  if (!options?.omitUpdateAll) {
    chain.updateAll = async (data: Record<string, unknown>): Promise<unknown> => {
      calls.push({ method: 'updateAll', args: [data] });
      return state.updateAllResult;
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
    | 'Organization'
    | 'ApiKey'
    | 'Project'
    | 'Folder'
    | 'Member'
    | 'User'
    | 'KanbanColumn'
    | 'KanbanTicket'
    | 'TicketAssignee'
    | 'TicketAttachment'
    | 'TicketComment'
    | 'TicketWatcher'
    | 'ThoughtsBoard'
    | 'ThoughtBubble'
    | 'Fokera'
    | 'BoardElement'
    | 'TicketDocumentLink'
    | 'TicketFokeraLink'
    | 'Notification'
    | 'Session'
    | 'PluginRecord'
    | 'SyncCursor'
    | 'SyncChange',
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
    Organization: createMockDelegate(),
    ApiKey: createMockDelegate(),
    Project: createMockDelegate(),
    Folder: createMockDelegate(),
    Member: createMockDelegate(),
    User: createMockDelegate(),
    KanbanColumn: createMockDelegate(),
    KanbanTicket: createMockDelegate(),
    TicketAssignee: createMockDelegate(),
    TicketAttachment: createMockDelegate(),
    TicketComment: createMockDelegate(),
    TicketWatcher: createMockDelegate(),
    ThoughtsBoard: createMockDelegate(),
    ThoughtBubble: createMockDelegate(),
    Fokera: createMockDelegate(),
    BoardElement: createMockDelegate(),
    TicketDocumentLink: createMockDelegate(),
    TicketFokeraLink: createMockDelegate(),
    Notification: createMockDelegate(),
    Session: createMockDelegate(),
    PluginRecord: createMockDelegate(),
    SyncCursor: createMockDelegate(),
    SyncChange: createMockDelegate(),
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
        Organization: models.Organization.delegate,
        ApiKey: models.ApiKey.delegate,
        Project: models.Project.delegate,
        Folder: models.Folder.delegate,
        Member: models.Member.delegate,
        User: models.User.delegate,
        KanbanColumn: models.KanbanColumn.delegate,
        KanbanTicket: models.KanbanTicket.delegate,
        TicketAssignee: models.TicketAssignee.delegate,
        TicketAttachment: models.TicketAttachment.delegate,
        TicketComment: models.TicketComment.delegate,
        TicketWatcher: models.TicketWatcher.delegate,
        ThoughtsBoard: models.ThoughtsBoard.delegate,
        BoardElement: models.BoardElement.delegate,
        ThoughtBubble: models.ThoughtBubble.delegate,
        Fokera: models.Fokera.delegate,
        TicketDocumentLink: models.TicketDocumentLink.delegate,
        TicketFokeraLink: models.TicketFokeraLink.delegate,
        Notification: models.Notification.delegate,
        Session: models.Session.delegate,
        PluginRecord: models.PluginRecord.delegate,
        SyncCursor: models.SyncCursor.delegate,
        SyncChange: models.SyncChange.delegate,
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
        Organization: models.Organization.delegate,
        ApiKey: models.ApiKey.delegate,
        Project: models.Project.delegate,
        Folder: models.Folder.delegate,
        Member: models.Member.delegate,
        User: models.User.delegate,
        KanbanColumn: models.KanbanColumn.delegate,
        KanbanTicket: models.KanbanTicket.delegate,
        TicketAssignee: models.TicketAssignee.delegate,
        TicketAttachment: models.TicketAttachment.delegate,
        TicketComment: models.TicketComment.delegate,
        TicketWatcher: models.TicketWatcher.delegate,
        ThoughtsBoard: models.ThoughtsBoard.delegate,
        BoardElement: models.BoardElement.delegate,
        ThoughtBubble: models.ThoughtBubble.delegate,
        Fokera: models.Fokera.delegate,
        TicketDocumentLink: models.TicketDocumentLink.delegate,
        TicketFokeraLink: models.TicketFokeraLink.delegate,
        Notification: models.Notification.delegate,
        Session: models.Session.delegate,
        PluginRecord: models.PluginRecord.delegate,
        SyncCursor: models.SyncCursor.delegate,
        SyncChange: models.SyncChange.delegate,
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
            Organization: harness.models.Organization.delegate,
            ApiKey: harness.models.ApiKey.delegate,
            Project: harness.models.Project.delegate,
            Folder: harness.models.Folder.delegate,
            Member: harness.models.Member.delegate,
            User: harness.models.User.delegate,
          } as unknown as Prisma8PublicNamespace,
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
      harness.models.Upload.firstResult = { id: 'up_key', key: 'u_1/a.png', _type: UploadType.IMAGE };
      expect((await repositories.uploads.findByKey('u_1/a.png'))?.id).toBe('up_key');
      expect(
        (await repositories.uploads.findByKey('u_1/a.png', { includeDeleted: true }))?.id,
      ).toBe('up_key');
      await repositories.uploads.create({
        id: 'up_custom',
        key: 'u_1/custom.png',
        url: 'https://cdn.test/custom.png',
        filename: 'custom.png',
        mimeType: 'image/png',
        size: 10,
        type: UploadType.IMAGE,
        context: UploadContext.DOCUMENT_ATTACHMENT,
        uploadedBy: 'u_1',
      });
      await repositories.uploads.update('up_custom', {
        url: 'https://cdn.test/custom-v2.png',
      });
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

  describe('Wave 2A repositories', () => {
    it('supports UserRepository CRUD, filters, ordering, image update, and missing delete', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.User.firstResult = {
        id: 'u_1',
        name: 'Alice',
        email: 'alice@logyx.dev',
        emailVerified: true,
        image: null,
        settings: '{}',
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.User.allResult = [harness.models.User.firstResult];
      harness.models.User.createResult = {
        id: 'u_2',
        email: 'bob@logyx.dev',
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.User.updateResult = {
        id: 'u_1',
        email: 'alice@logyx.dev',
        name: 'Alice 2',
        createdAt: iso,
        updatedAt: iso,
      };

      expect((await repositories.users.findById('u_1'))?.email).toBe('alice@logyx.dev');
      expect((await repositories.users.findByEmail('alice@logyx.dev'))?.id).toBe('u_1');

      await repositories.users.list({
        id: 'u_1',
        email: 'alice@logyx.dev',
        name: 'Alice',
        orderByCreatedAt: 'asc',
        skip: 0,
        take: 5,
      });
      expect(hasCall(harness.models.User, 'expr:email.eq')).toBe(true);
      expect(hasCall(harness.models.User, 'expr:name.eq')).toBe(true);
      expect(hasCall(harness.models.User, 'order:createdAt.asc')).toBe(true);

      await repositories.users.list({ orderByCreatedAt: 'desc' });
      expect(hasCall(harness.models.User, 'order:createdAt.desc')).toBe(true);

      const created = await repositories.users.create({
        id: 'u_2',
        email: 'bob@logyx.dev',
        name: 'Bob',
        settings: '{"theme":"dark"}',
      });
      expect(created.id).toBe('u_2');

      const updated = await repositories.users.update('u_1', {
        name: 'Alice 2',
        email: 'alice2@logyx.dev',
        emailVerified: false,
        image: 'https://cdn.test/a.png',
        settings: '{}',
      });
      expect(updated.name).toBe('Alice 2');

      await repositories.users.updateImage('u_1', 'https://cdn.test/avatar.png');
      const updatePayloads = harness.models.User.calls.filter((c) => c.method === 'update');
      expect((updatePayloads[1]?.args[0] as Record<string, unknown>).image).toBe(
        'https://cdn.test/avatar.png',
      );
      expect(
        typeof (updatePayloads[1]?.args[0] as Record<string, unknown>).updatedAt,
      ).toBe('string');

      expect((await repositories.users.delete('u_1'))?.id).toBe('u_1');
      harness.models.User.firstResult = null;
      expect(await repositories.users.delete('missing')).toBeNull();
    });

    it('supports ApiKeyRepository lifecycle and user projection', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.ApiKey.createResult = { id: 'k_1', createdAt: iso };
      const created = await repositories.apiKeys.create({
        name: 'CLI',
        keyHash: 'hash_1',
        prefix: 'lyx_live_1',
        userId: 'u_1',
        expiresAt: new Date(iso),
      });
      expect(created.id).toBe('k_1');
      const createPayload = harness.models.ApiKey.calls.find(
        (c) => c.method === 'create',
      )?.args[0] as Record<string, unknown>;
      expect(createPayload.expiresAt).toBe(iso);
      expect(typeof createPayload.createdAt).toBe('string');

      harness.models.ApiKey.allResult = [
        { id: 'k_1', name: 'CLI', keyHash: 'hash_1', prefix: 'p', userId: 'u_1', createdAt: iso },
      ];
      expect(await repositories.apiKeys.listByUser('u_1')).toHaveLength(1);
      expect(hasCall(harness.models.ApiKey, 'order:createdAt.desc')).toBe(true);

      harness.models.ApiKey.firstResult = {
        id: 'k_1',
        name: 'CLI',
        keyHash: 'hash_1',
        prefix: 'p',
        userId: 'u_1',
        createdAt: iso,
        user: {
          id: 'u_1',
          email: 'u@logyx.dev',
          name: 'U',
          image: null,
          emailVerified: true,
        },
      };
      expect((await repositories.apiKeys.findByIdAndUser('k_1', 'u_1'))?.id).toBe('k_1');
      const withUser = await repositories.apiKeys.findByKeyHashWithUser('hash_1');
      expect(withUser?.user?.emailVerified).toBe(true);
      expect(hasCall(harness.models.ApiKey, 'expr:keyHash.eq')).toBe(true);

      await repositories.apiKeys.deleteById('k_1');
      expect(hasCall(harness.models.ApiKey, 'delete')).toBe(true);
    });

    it('supports OrganizationRepository and MembershipRepository', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.Organization.firstResult = {
        id: 'org_1',
        name: 'Acme',
        slug: 'acme',
        logo: null,
        metadata: null,
        createdAt: iso,
      };
      harness.models.Organization.updateResult = {
        id: 'org_1',
        name: 'Acme',
        slug: 'acme',
        createdAt: iso,
      };
      harness.models.Member.allResult = [
        {
          id: 'm_1',
          organizationId: 'org_1',
          userId: 'u_1',
          email: 'u@logyx.dev',
          role: 'owner',
          createdAt: iso,
          organization: {
            id: 'org_1',
            name: 'Acme',
            slug: 'acme',
            createdAt: iso,
          },
          user: { id: 'u_1', name: 'Alice', email: 'u@logyx.dev', image: null },
        },
        {
          id: 'm_2',
          organizationId: 'org_2',
          userId: 'u_1',
          role: 'member',
          createdAt: iso,
          organization: null,
        },
      ];
      harness.models.Member.firstResult = harness.models.Member.allResult[0] ?? null;

      expect((await repositories.organizations.findById('org_1'))?.slug).toBe('acme');
      const orgs = await repositories.organizations.listByUserId('u_1');
      expect(orgs.map((o) => o.id)).toEqual(['org_1']);
      expect(hasCall(harness.models.Member, 'order:createdAt.asc')).toBe(true);

      const updated = await repositories.organizations.updateMetadata('org_1', '{"k":1}');
      expect(updated.metadata).toBe('{"k":1}');

      expect((await repositories.organizations.delete('org_1'))?.id).toBe('org_1');
      harness.models.Organization.firstResult = null;
      expect(await repositories.organizations.delete('missing')).toBeNull();

      expect((await repositories.memberships.findMember('org_1', 'u_1'))?.role).toBe('owner');
      const members = await repositories.memberships.listMembers('org_1');
      expect(members[0]?.user?.id).toBe('u_1');
    });

    it('supports ProjectRepository full lifecycle with ISO timestamps and guarded purgeExpired', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.Project.firstResult = {
        id: 'p_1',
        name: 'Alpha',
        authorId: 'u_1',
        organizationId: 'org_1',
        position: 2,
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        author: { id: 'u_1', name: 'Alice' },
      };
      harness.models.Project.allResult = [harness.models.Project.firstResult];
      harness.models.Project.aggregateResult = { count: BigInt(3) };
      harness.models.Document.aggregateResult = { count: '4' };
      harness.models.Project.deleteAllResult = { count: 2 };

      expect((await repositories.projects.findById('p_1'))?.id).toBe('p_1');
      expect(hasCall(harness.models.Project, 'expr:deletedAt.isNull')).toBe(false);

      await repositories.projects.findById('p_1', { includeDeleted: false });
      expect(hasCall(harness.models.Project, 'expr:deletedAt.isNull')).toBe(true);

      await repositories.projects.list({
        organizationId: 'org_1',
        skip: 1,
        take: 5,
      });
      expect(hasCall(harness.models.Project, 'order:createdAt.desc')).toBe(true);

      expect(await repositories.projects.countActiveByWorkspace('org_1')).toBe(3);
      expect(await repositories.projects.countActiveDocuments('p_1')).toBe(4);

      const created = await repositories.projects.create({
        name: 'Beta',
        authorId: 'u_1',
        organizationId: 'org_1',
        position: 1,
      });
      expect(created.name).toBe('Beta');

      await repositories.projects.update('p_1', { name: 'Alpha 2', position: 9 });
      await repositories.projects.softDelete('p_1', new Date(iso));
      const softDeleteArg = harness.models.Project.calls
        .filter((c) => c.method === 'update')
        .at(-1)?.args[0] as Record<string, unknown>;
      expect(softDeleteArg.deletedAt).toBe(iso);

      await repositories.projects.restore('p_1');
      await repositories.projects.listDeletedByWorkspace('org_1', new Date(iso));
      expect(hasCall(harness.models.Project, 'expr:deletedAt.isNotNull')).toBe(true);
      expect(hasCall(harness.models.Project, 'expr:deletedAt.gte')).toBe(true);

      harness.models.Project.calls.length = 0;
      expect(await repositories.projects.purgeExpired(new Date(iso))).toBe(2);
      expect(hasCall(harness.models.Project, 'expr:deletedAt.isNotNull')).toBe(true);
      expect(hasCall(harness.models.Project, 'expr:deletedAt.lte')).toBe(true);

      await repositories.projects.hardDelete('p_1');
      expect(await repositories.projects.deleteDeletedByAuthor('u_1')).toBe(2);
    });

    it('supports FolderRepository nesting, optional project include, and guarded purgeExpired', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.Folder.firstResult = {
        id: 'f_1',
        name: 'Docs',
        authorId: 'u_1',
        projectId: 'p_1',
        parentId: 'f_0',
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        author: { id: 'u_1', name: 'Alice' },
        project: { id: 'p_1', organizationId: 'org_1' },
      };
      harness.models.Folder.allResult = [harness.models.Folder.firstResult];
      harness.models.Folder.deleteAllResult = { count: 1 };

      const found = await repositories.folders.findById('f_1');
      expect(found?.project?.organizationId).toBe('org_1');
      expect(hasCall(harness.models.Folder, 'expr:deletedAt.isNull')).toBe(false);

      harness.models.Folder.calls.length = 0;
      await repositories.folders.findById('f_1', {
        includeDeleted: false,
        includeProject: false,
      });
      expect(hasCall(harness.models.Folder, 'expr:deletedAt.isNull')).toBe(true);
      expect(
        harness.models.Folder.calls.some(
          (c) => c.method === 'include' && c.args[0] === 'project',
        ),
      ).toBe(false);

      await repositories.folders.list({ projectId: 'p_1', skip: 0, take: 10 });
      expect(hasCall(harness.models.Folder, 'order:createdAt.desc')).toBe(true);

      await repositories.folders.create({
        name: 'Sub',
        authorId: 'u_1',
        projectId: 'p_1',
        parentId: 'f_1',
      });
      await repositories.folders.update('f_1', { name: 'Docs 2', parentId: null });
      await repositories.folders.softDelete('f_1', new Date(iso));
      await repositories.folders.restore('f_1');

      await repositories.folders.listDeletedByWorkspace('org_1', new Date(iso));
      expect(hasCall(harness.models.Folder, 'expr:project.some')).toBe(true);
      expect(hasCall(harness.models.Folder, 'expr:deletedAt.gte')).toBe(true);

      harness.models.Folder.calls.length = 0;
      expect(await repositories.folders.purgeExpired(new Date(iso))).toBe(1);
      expect(hasCall(harness.models.Folder, 'expr:deletedAt.isNotNull')).toBe(true);
      expect(hasCall(harness.models.Folder, 'expr:deletedAt.lte')).toBe(true);

      expect(await repositories.folders.findParentId('f_1')).toBe('f_0');
      harness.models.Folder.firstResult = null;
      expect(await repositories.folders.findParentId('missing')).toBeNull();

      await repositories.folders.hardDelete('f_1');
      expect(await repositories.folders.deleteDeletedByAuthor('u_1')).toBe(1);
    });
  });

  describe('Legacy workspace read adapters & UnitOfWork', () => {
    it('reads memberships, projects, folders, and user profiles via legacy helpers', async () => {
      const harness = createHarness();
      const memberships = createPrismaMembershipReadAdapter(harness.client);
      const projects = createPrismaProjectReadAdapter(harness.client);
      const folders = createPrismaFolderReadAdapter(harness.client);
      const users = createPrismaUserProfileAdapter(harness.client);

      harness.models.Member.firstResult = {
        id: 'm_1',
        organizationId: 'ws_1',
        userId: 'u_1',
        role: 'owner',
      };
      harness.models.Member.allResult = [harness.models.Member.firstResult];
      expect((await memberships.findMember('ws_1', 'u_1'))?.role).toBe('owner');
      expect(await memberships.listMembers('ws_1')).toHaveLength(1);

      harness.models.Project.firstResult = { id: 'p_1', organizationId: 'ws_1' };
      harness.models.Project.deleteAllResult = { count: 2 };
      expect((await projects.findById('p_1'))?.organizationId).toBe('ws_1');
      await projects.hardDelete('p_1');
      expect(await projects.deleteDeletedByAuthor('u_1')).toBe(2);

      harness.models.Folder.firstResult = {
        id: 'f_1',
        projectId: 'p_1',
        project: { id: 'p_1', organizationId: 'ws_1' },
      };
      harness.models.Folder.deleteAllResult = { count: 1 };
      expect((await folders.findById('f_1'))?.project?.organizationId).toBe('ws_1');
      await folders.hardDelete('f_1');
      expect(await folders.deleteDeletedByAuthor('u_1')).toBe(1);

      harness.models.User.firstResult = { id: 'u_1', name: 'Omar', email: 'o@test.io' };
      expect((await users.findById('u_1'))?.name).toBe('Omar');
      await users.updateImage('u_1', 'https://cdn.test/avatar.png');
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

  describe('Wave 2B repositories', () => {
    it('supports ThoughtsBoardRepository _type mapping and public-only shareToken lookup', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.ThoughtsBoard.firstResult = {
        id: 'tb_1',
        _type: 'PERSONAL',
        projectId: null,
        userId: 'u_1',
        isPublic: true,
        shareToken: 'tok_1',
        strings: [],
        seq: 2,
        engineVersion: 2,
        updatedAt: iso,
      };
      harness.models.ThoughtsBoard.allResult = [harness.models.ThoughtsBoard.firstResult];

      expect((await repositories.thoughtsBoards.findById('tb_1'))?.type).toBe(
        BoardType.PERSONAL,
      );
      expect(await repositories.thoughtsBoards.findByIds([])).toEqual([]);
      expect(await repositories.thoughtsBoards.findByIds(['tb_1'])).toHaveLength(1);
      expect(await repositories.thoughtsBoards.findByProjectId('p_1')).not.toBeNull();

      await repositories.thoughtsBoards.findPersonalByUserId('u_1');
      expect(hasCall(harness.models.ThoughtsBoard, 'expr:_type.eq')).toBe(true);

      await repositories.thoughtsBoards.findByShareToken('tok_1');
      expect(hasCall(harness.models.ThoughtsBoard, 'expr:shareToken.eq')).toBe(true);
      expect(hasCall(harness.models.ThoughtsBoard, 'expr:isPublic.eq')).toBe(true);

      await repositories.thoughtsBoards.create({
        id: 'tb_2',
        type: BoardType.TEAM,
        projectId: 'p_1',
      });
      const createArg = harness.models.ThoughtsBoard.calls.find(
        (c) => c.method === 'create',
      )?.args[0] as Record<string, unknown>;
      expect(createArg._type).toBe('TEAM');
      expect(typeof createArg.updatedAt).toBe('string');

      await repositories.thoughtsBoards.update('tb_1', {
        isPublic: false,
        shareToken: null,
        seq: 3,
      });
      expect(hasCall(harness.models.ThoughtsBoard, 'update')).toBe(true);
    });

    it('supports BoardElementRepository createMany fallback and deleteByBoard', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.BoardElement.allResult = [
        {
          id: 'el_1',
          thoughtsBoardId: 'tb_1',
          type: 'card',
          parentId: null,
          index: 'a0',
          data: { ok: true },
          version: 1,
          versionNonce: 1,
          seq: 1,
          isDeleted: false,
          createdById: 'u_1',
          createdAt: iso,
          updatedAt: iso,
        },
      ];
      harness.models.BoardElement.createAllResult = harness.models.BoardElement.allResult;
      harness.models.BoardElement.deleteAllResult = { count: 2 };

      expect(await repositories.boardElements.listByBoard('tb_1')).toHaveLength(1);
      expect(await repositories.boardElements.createMany([])).toEqual([]);
      expect(
        await repositories.boardElements.createMany([
          {
            id: 'el_1',
            thoughtsBoardId: 'tb_1',
            type: 'card',
            index: 'a0',
            data: { ok: true },
            version: 1,
            versionNonce: 1,
            seq: 1,
            isDeleted: false,
          },
        ]),
      ).toHaveLength(1);
      expect(hasCall(harness.models.BoardElement, 'createAll')).toBe(true);

      await repositories.boardElements.create({
        thoughtsBoardId: 'tb_1',
        type: 'card',
        index: 'a1',
        data: {},
        version: 1,
        versionNonce: 2,
        seq: 2,
        isDeleted: false,
      });
      await repositories.boardElements.update('el_1', { seq: 5, isDeleted: true });
      await repositories.boardElements.deleteById('el_1');
      expect(await repositories.boardElements.deleteByBoard('tb_1')).toBe(2);

      // Fallback when createAll is unavailable
      const noCreateAll = createMockDelegate({ omitCreateAll: true });
      const fallbackClient: Prisma8ClientLike = {
        ...harness.client,
        orm: {
          public: {
            ...harness.client.orm.public,
            BoardElement: noCreateAll.delegate,
          },
        },
      };
      const fallbackRepos = createPrismaPostgresPersistence(fallbackClient).repositories;
      const created = await fallbackRepos.boardElements.createMany([
        {
          id: 'el_fb',
          thoughtsBoardId: 'tb_1',
          type: 'card',
          index: 'a2',
          data: {},
          version: 1,
          versionNonce: 3,
          seq: 3,
          isDeleted: false,
        },
      ]);
      expect(created).toHaveLength(1);
      expect(hasCall(noCreateAll, 'create')).toBe(true);
    });

    it('supports ThoughtBubbleRepository hierarchy ops and empty guards', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.ThoughtBubble.firstResult = {
        id: 'bub_1',
        thoughtsBoardId: 'tb_1',
        label: 'Group',
        color: '#fff',
        positionX: 1,
        positionY: 2,
        width: 600,
        height: 500,
        thoughtBubbleId: null,
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.ThoughtBubble.allResult = [harness.models.ThoughtBubble.firstResult];
      harness.models.ThoughtBubble.updateAllResult = { count: 2 };
      harness.models.ThoughtBubble.deleteAllResult = { count: 1 };

      expect(await repositories.thoughtBubbles.findById('bub_1')).not.toBeNull();
      expect(await repositories.thoughtBubbles.findByIds([])).toEqual([]);
      expect(await repositories.thoughtBubbles.findByIds(['bub_1'])).toHaveLength(1);
      expect(await repositories.thoughtBubbles.listByBoard('tb_1')).toHaveLength(1);
      await repositories.thoughtBubbles.create({
        id: 'bub_2',
        thoughtsBoardId: 'tb_1',
        positionX: 0,
        positionY: 0,
      });
      await repositories.thoughtBubbles.createMany([
        {
          thoughtsBoardId: 'tb_1',
          positionX: 1,
          positionY: 1,
        },
      ]);
      await repositories.thoughtBubbles.update('bub_1', { label: 'Renamed' });
      expect(await repositories.thoughtBubbles.clearParentReference([])).toBe(0);
      expect(await repositories.thoughtBubbles.clearParentReference(['bub_1'])).toBe(2);
      expect(hasCall(harness.models.ThoughtBubble, 'updateAll')).toBe(true);
      await repositories.thoughtBubbles.deleteById('bub_1');
      expect(await repositories.thoughtBubbles.deleteByIds([])).toBe(0);
      expect(await repositories.thoughtBubbles.deleteByIds(['bub_1'])).toBe(1);
      expect(await repositories.thoughtBubbles.deleteByBoard('tb_1')).toBe(1);
    });

    it('supports FokeraRepository workspace query, includeContent select, and batch ops', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.Fokera.firstResult = {
        id: 'fok_1',
        thoughtsBoardId: 'tb_1',
        elementId: 'card_1',
        name: 'Idea',
        positionX: 0,
        positionY: 0,
        width: 400,
        height: 300,
        color: null,
        thoughtBubbleId: 'bub_1',
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.Fokera.allResult = [harness.models.Fokera.firstResult];
      harness.models.Fokera.updateAllResult = { count: 1 };
      harness.models.Fokera.deleteAllResult = { count: 1 };

      expect(await repositories.fokeras.findById('fok_1')).not.toBeNull();
      expect(await repositories.fokeras.findByIds([])).toEqual([]);
      expect(await repositories.fokeras.findByIds(['fok_1'])).toHaveLength(1);
      expect(await repositories.fokeras.findByElementId('card_1')).not.toBeNull();
      expect(await repositories.fokeras.findByElementIds([])).toEqual([]);
      expect(await repositories.fokeras.findByElementIds(['card_1'])).toHaveLength(1);
      expect(await repositories.fokeras.listByBoard('tb_1')).toHaveLength(1);

      const withoutContent = await repositories.fokeras.listByWorkspace({
        organizationId: 'org_1',
        projectId: 'proj_1',
        includeContent: false,
      });
      expect(withoutContent[0]?.content).toBeUndefined();
      expect(hasCall(harness.models.Fokera, 'expr:thoughtsBoard.some')).toBe(true);
      expect(hasCall(harness.models.Fokera, 'expr:project.some')).toBe(true);
      expect(hasCall(harness.models.Fokera, 'order:createdAt.desc')).toBe(true);
      const selectCall = harness.models.Fokera.calls.find((c) => c.method === 'select');
      expect(selectCall?.args).toEqual([...FOKERA_METADATA_FIELDS]);

      harness.models.Fokera.calls.length = 0;
      await repositories.fokeras.listByWorkspace({
        organizationId: 'org_1',
        includeContent: true,
      });
      expect(hasCall(harness.models.Fokera, 'select')).toBe(false);

      await repositories.fokeras.create({
        id: 'fok_2',
        thoughtsBoardId: 'tb_1',
        positionX: 1,
        positionY: 2,
      });
      await repositories.fokeras.createMany([
        { thoughtsBoardId: 'tb_1', positionX: 3, positionY: 4 },
      ]);
      await repositories.fokeras.update('fok_1', { name: 'Idea 2', content: [] });
      expect(await repositories.fokeras.clearBubbleReference([])).toBe(0);
      expect(await repositories.fokeras.clearBubbleReference(['bub_1'])).toBe(1);
      await repositories.fokeras.deleteById('fok_1');
      expect(await repositories.fokeras.deleteByIds([])).toBe(0);
      expect(await repositories.fokeras.deleteByIds(['fok_1'])).toBe(1);
      await repositories.fokeras.deleteByElementId('card_1');
      expect(await repositories.fokeras.deleteByBoard('tb_1')).toBe(1);
      expect(await repositories.fokeras.deleteByBubbleIds([])).toBe(0);
      expect(await repositories.fokeras.deleteByBubbleIds(['bub_1'])).toBe(1);
    });
  });

  describe('Wave 2C repositories', () => {
    it('supports KanbanColumnRepository CRUD, max aggregate, shiftPositions, and delete boolean', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.KanbanColumn.firstResult = {
        id: 'col_1',
        name: 'Todo',
        projectId: 'p_1',
        position: 0,
        color: '#fff',
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.KanbanColumn.allResult = [
        { id: 'col_1', name: 'Todo', projectId: 'p_1', position: 0, createdAt: iso, updatedAt: iso },
        { id: 'col_2', name: 'Doing', projectId: 'p_1', position: 1, createdAt: iso, updatedAt: iso },
      ];
      harness.models.KanbanColumn.aggregateResult = { max: 1 };

      expect((await repositories.kanbanColumns.findById('col_1'))?.name).toBe('Todo');
      expect(await repositories.kanbanColumns.listByProject('p_1')).toHaveLength(2);
      expect(await repositories.kanbanColumns.listAll()).toHaveLength(2);
      expect(await repositories.kanbanColumns.getMaxPosition('p_1')).toBe(1);
      expect(hasCall(harness.models.KanbanColumn, 'aggregate:max')).toBe(true);

      await repositories.kanbanColumns.create({
        id: 'col_3',
        name: 'Done',
        projectId: 'p_1',
        position: 2,
      });
      await repositories.kanbanColumns.update('col_1', {
        name: 'Backlog',
        color: null,
        position: 3,
      });
      await repositories.kanbanColumns.shiftPositions('p_1', { gt: 0, lte: 2 }, -1);
      expect(hasCall(harness.models.KanbanColumn, 'expr:position.gt')).toBe(true);
      expect(hasCall(harness.models.KanbanColumn, 'expr:position.lte')).toBe(true);
      expect(hasCall(harness.models.KanbanColumn, 'order:position.asc')).toBe(true);

      await repositories.kanbanColumns.shiftPositions('p_1', { gte: 0, lt: 2 }, 1);
      expect(hasCall(harness.models.KanbanColumn, 'expr:position.gte')).toBe(true);
      expect(hasCall(harness.models.KanbanColumn, 'expr:position.lt')).toBe(true);
      expect(hasCall(harness.models.KanbanColumn, 'order:position.desc')).toBe(true);

      expect(await repositories.kanbanColumns.delete('col_1')).toBe(true);
      harness.models.KanbanColumn.firstResult = null;
      expect(await repositories.kanbanColumns.delete('missing')).toBe(false);

      const noMax = createMockDelegate({ omitMax: true });
      noMax.aggregateResult = { count: 0 };
      const fallbackClient: Prisma8ClientLike = {
        ...harness.client,
        orm: {
          public: {
            ...harness.client.orm.public,
            KanbanColumn: noMax.delegate,
          },
        },
      };
      expect(
        await createPrismaPostgresPersistence(fallbackClient).repositories.kanbanColumns.getMaxPosition('p_1'),
      ).toBeNull();
    });

    it('supports KanbanTicketRepository listByProject, findByIdHydrated, completed candidates, and deletes', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.KanbanTicket.firstResult = {
        id: 't_1',
        title: 'Task',
        description: { blocks: [] },
        priority: 'HIGH',
        position: 0,
        projectId: 'p_1',
        authorId: 'u_1',
        status: 'col_1',
        dueDate: iso,
        completedAt: null,
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.KanbanTicket.allResult = [harness.models.KanbanTicket.firstResult];
      harness.models.KanbanTicket.aggregateResult = { max: 0 };
      harness.models.KanbanTicket.deleteAllResult = { count: 2 };
      harness.models.User.allResult = [
        { id: 'u_1', name: 'Alice', email: 'a@test.io', emailVerified: true, createdAt: iso, updatedAt: iso },
      ];
      harness.models.TicketAssignee.allResult = [{ id: 'ta_1', ticketId: 't_1', userId: 'u_1' }];
      harness.models.TicketComment.allResult = [
        { id: 'tc_1', ticketId: 't_1', authorId: 'u_1', content: 'Hi', createdAt: iso, updatedAt: iso },
      ];
      harness.models.TicketAttachment.allResult = [{ id: 'tat_1', ticketId: 't_1', uploadId: 'up_1' }];
      harness.models.TicketDocumentLink.allResult = [{ id: 'tdl_1', ticketId: 't_1', documentId: 'd_1' }];
      harness.models.TicketFokeraLink.allResult = [{ id: 'tfl_1', ticketId: 't_1', fokeraId: 'f_1' }];
      harness.models.TicketWatcher.allResult = [{ id: 'tw_1', ticketId: 't_1', userId: 'u_1' }];
      harness.models.Upload.allResult = [{ id: 'up_1', _type: 'IMAGE', context: 'TICKET_ATTACHMENT', createdAt: iso }];
      harness.models.Document.allResult = [{ id: 'd_1', name: 'Spec', createdAt: iso, updatedAt: iso }];
      harness.models.Fokera.allResult = [{ id: 'f_1', thoughtsBoardId: 'tb_1', createdAt: iso, updatedAt: iso }];

      const listed = await repositories.kanbanTickets.listByProject('p_1', {
        includeDescription: false,
        includeAuthor: true,
        includeAssignees: true,
        includeCounts: true,
      });
      expect(listed[0]?._count).toEqual({ comments: 1, attachments: 1 });
      expect(
        harness.models.KanbanTicket.calls.find((c) => c.method === 'select')?.args,
      ).toEqual([...TICKET_METADATA_FIELDS]);

      const hydrated = await repositories.kanbanTickets.findByIdHydrated('t_1');
      expect(hydrated?.assignees).toHaveLength(1);
      expect(hydrated?.comments).toHaveLength(1);
      expect(hydrated?.attachments).toHaveLength(1);
      expect(hydrated?.documentLinks).toHaveLength(1);
      expect(hydrated?.fokeraLinks).toHaveLength(1);
      expect(hydrated?.watchers).toHaveLength(1);
      expect(hasCall(harness.models.TicketComment, 'order:createdAt.asc')).toBe(true);

      harness.models.KanbanTicket.allResult = [
        { id: 't_cmp', status: 'col_cmp_p1', title: 'Done', createdAt: iso, updatedAt: iso },
      ];
      const candidates = await repositories.kanbanTickets.listCompletedCandidates(['col_done']);
      expect(candidates).toHaveLength(1);
      expect(hasCall(harness.models.KanbanTicket, 'expr:status.in')).toBe(true);
      expect(hasCall(harness.models.KanbanTicket, 'expr:status.like')).toBe(true);

      expect(await repositories.kanbanTickets.getMaxPosition('p_1', 'col_1')).toBe(0);
      await repositories.kanbanTickets.create({
        id: 't_2',
        title: 'New',
        position: 1,
        projectId: 'p_1',
        authorId: 'u_1',
        status: 'col_1',
        dueDate: new Date(iso),
        completedAt: new Date(iso),
      });
      await repositories.kanbanTickets.update('t_2', {
        title: 'Edited',
        description: null,
        priority: TicketPriority.URGENT,
        position: 2,
        status: 'col_2',
        dueDate: null,
        completedAt: new Date(iso),
      });
      const updatePayload = harness.models.KanbanTicket.calls
        .filter((c) => c.method === 'update')
        .at(-1)?.args[0] as Record<string, unknown>;
      expect(updatePayload.dueDate).toBeNull();
      expect(updatePayload.completedAt).toBe(iso);

      expect(await repositories.kanbanTickets.delete('t_1')).toBe(true);
      expect(await repositories.kanbanTickets.deleteMany([])).toBe(0);
      expect(await repositories.kanbanTickets.deleteMany(['t_1'])).toBe(2);
      expect(await repositories.kanbanTickets.deleteByProjectAndStatuses('p_1', [])).toBe(0);
      expect(await repositories.kanbanTickets.deleteByProjectAndStatuses('p_1', ['col_1'])).toBe(2);

      harness.models.KanbanTicket.firstResult = null;
      expect(await repositories.kanbanTickets.findByIdHydrated('missing')).toBeNull();
      harness.models.KanbanTicket.allResult = [];
      expect(await repositories.kanbanTickets.listByProject('p_1')).toEqual([]);
    });

    it('supports TicketCollaborationRepository and TicketLinksRepository edge cases', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-01-10T00:00:00.000Z';

      harness.models.TicketAssignee.createAllResult = [
        { id: 'ta_1', ticketId: 't_1', userId: 'u_1' },
      ];
      harness.models.TicketAssignee.allResult = [
        { id: 'ta_1', ticketId: 't_1', userId: 'u_1' },
        { id: 'ta_2', ticketId: 't_1', userId: 'orphan' },
      ];
      harness.models.User.allResult = [
        { id: 'u_1', name: 'Alice', email: 'a@test.io', createdAt: iso, updatedAt: iso },
      ];
      expect(await repositories.ticketCollaboration.replaceAssignees('t_1', ['u_1', 'u_1'])).toHaveLength(1);
      expect(await repositories.ticketCollaboration.replaceAssignees('t_1', [])).toEqual([]);
      expect(await repositories.ticketCollaboration.findAssigneesByTicketIds([])).toEqual([]);
      expect(await repositories.ticketCollaboration.findAssigneesByTicketIds(['t_1'])).toHaveLength(1);

      harness.models.TicketWatcher.firstResult = null;
      expect(await repositories.ticketCollaboration.toggleWatcher('t_1', 'u_1')).toEqual({ added: true });
      harness.models.TicketWatcher.firstResult = { id: 'tw_1', ticketId: 't_1', userId: 'u_1' };
      expect(await repositories.ticketCollaboration.toggleWatcher('t_1', 'u_1')).toEqual({ added: false });
      harness.models.TicketWatcher.allResult = [{ id: 'tw_1', ticketId: 't_1', userId: 'u_1' }];
      expect(await repositories.ticketCollaboration.findWatcherUserIds('t_1')).toEqual(['u_1']);

      harness.models.User.firstResult = null;
      await expect(
        repositories.ticketCollaboration.addComment({
          id: 'tc_x',
          ticketId: 't_1',
          authorId: 'missing',
          content: 'boom',
        }),
      ).rejects.toThrow('User missing not found');

      harness.models.User.firstResult = {
        id: 'u_1',
        email: 'a@test.io',
        createdAt: iso,
        updatedAt: iso,
      };
      harness.models.TicketComment.firstResult = {
        id: 'tc_1',
        ticketId: 't_1',
        authorId: 'u_1',
        content: 'ok',
        createdAt: iso,
        updatedAt: iso,
      };
      const comment = await repositories.ticketCollaboration.addComment({
        id: 'tc_1',
        ticketId: 't_1',
        authorId: 'u_1',
        content: 'ok',
      });
      expect(comment.author.id).toBe('u_1');
      expect((await repositories.ticketCollaboration.findCommentById('tc_1'))?.id).toBe('tc_1');
      expect(await repositories.ticketCollaboration.deleteComment('tc_1')).toBe(true);

      harness.models.TicketAttachment.firstResult = { id: 'a_1', ticketId: 't_1', uploadId: 'up_1' };
      harness.models.TicketDocumentLink.firstResult = { id: 'dl_1', ticketId: 't_1', documentId: 'd_1' };
      harness.models.TicketFokeraLink.firstResult = { id: 'fl_1', ticketId: 't_1', fokeraId: 'f_1' };

      expect((await repositories.ticketLinks.addAttachment('t_1', 'up_1')).uploadId).toBe('up_1');
      expect(await repositories.ticketLinks.removeAttachment('t_1', 'up_1')).toBe(true);
      expect((await repositories.ticketLinks.linkDocument('t_1', 'd_1')).documentId).toBe('d_1');
      expect(await repositories.ticketLinks.unlinkDocument('t_1', 'd_1')).toBe(true);
      expect((await repositories.ticketLinks.linkFokera('t_1', 'f_1')).fokeraId).toBe('f_1');
      expect(await repositories.ticketLinks.unlinkFokera('t_1', 'f_1')).toBe(true);
    });
  });

  describe('mappers edge cases', () => {
    it('coerces invalid dates, numbers, counts, sums, and projects cleanly', () => {
      const fallback = new Date('2026-01-01T00:00:00.000Z');
      expect(toDate('not-a-date', fallback)).toBe(fallback);
      expect(toDate('2026-06-15 00:00:00.000').toISOString()).toBe(
        '2026-06-15T00:00:00.000Z',
      );
      expect(toNullableDate('2026-06-15T00:00:00.000')?.toISOString()).toBe(
        '2026-06-15T00:00:00.000Z',
      );
      expect(toNullableDate('not-a-date')).toBeNull();
      expect(toNumber('bad', 9)).toBe(9);
      expect(toCount({ count: 5 })).toBe(5);
      expect(toCount({ count: BigInt(6) })).toBe(6);
      expect(toCount(BigInt(8))).toBe(8);
      expect(toCount('12')).toBe(12);
      expect(toCount(undefined, 7)).toBe(7);
      expect(toSumNumber({ other: 1 })).toBe(0);

      const doc = mapDocumentEntity({
        id: 'd_1',
        rawContent: 'md',
        project: { id: 'p_1', organizationId: 'ws_1' },
      });
      expect(doc.rawContent).toBe('md');
      expect(doc.project?.organizationId).toBe('ws_1');

      expect(mapThoughtsBoardEntity({ id: 'tb_1', type: 'PERSONAL' }).type).toBe(
        BoardType.PERSONAL,
      );
      expect(mapBoardElementEntity({ id: 'e_1', data: 'not-object' }).data).toEqual({});
      expect(mapThoughtBubbleEntity({ id: 'b_1' }).width).toBe(600);
      expect(mapFokeraEntity({ id: 'f_1', content: { a: 1 } }).content).toEqual({
        a: 1,
      });
      expect(mapFokeraEntity({ id: 'f_2' }).content).toBeUndefined();
      expect(toMaxNumber({ max: null })).toBeNull();
      expect(toMaxNumber({ max: 0 })).toBe(0);
      expect(toMaxNumber({ _max: { position: 4 } })).toBe(4);
      expect(toMaxNumber(null)).toBeNull();
      expect(mapKanbanColumnEntity({ id: 'c_1' }).position).toBe(0);
      expect(mapKanbanTicketEntity({ id: 't_1', priority: 'INVALID' }).priority).toBe(
        TicketPriority.MEDIUM,
      );
      expect(mapTicketAssigneeEntity({ id: 'a_1', ticketId: 't_1', userId: 'u_1' }).userId).toBe('u_1');
      expect(mapTicketAttachmentEntity({ id: 'at_1', ticketId: 't_1', uploadId: 'up_1' }).uploadId).toBe('up_1');
      expect(mapTicketCommentEntity({ id: 'cm_1', content: 'hi', ticketId: 't_1', authorId: 'u_1' }).content).toBe('hi');
      expect(mapTicketDocumentLinkEntity({ id: 'dl_1', ticketId: 't_1', documentId: 'd_1' }).documentId).toBe('d_1');
      expect(mapTicketFokeraLinkEntity({ id: 'fl_1', ticketId: 't_1', fokeraId: 'f_1' }).fokeraId).toBe('f_1');
      expect(mapTicketWatcherEntity({ id: 'w_1', ticketId: 't_1', userId: 'u_1' }).userId).toBe('u_1');
      expect(
        mapNotificationEntity({
          id: 'n_1',
          userId: 'u_1',
          actorId: 'u_2',
          _type: 'DOC_UPDATED',
          message: 'msg',
          action: 'OPEN_DOC',
          metadata: { k: 'v' },
          read: true,
          createdAt: '2026-06-15 00:00:00.000',
        }),
      ).toEqual({
        id: 'n_1',
        userId: 'u_1',
        actorId: 'u_2',
        type: 'DOC_UPDATED',
        message: 'msg',
        action: 'OPEN_DOC',
        priority: null,
        projectId: null,
        ticketId: null,
        ticketTitle: null,
        docId: null,
        docName: null,
        boardId: null,
        metadata: { k: 'v' },
        read: true,
        createdAt: new Date('2026-06-15T00:00:00.000Z'),
      });
      expect(
        mapNotificationEntity({
          id: 'n_2',
          type: 'SYSTEM',
          metadata: ['not-a-record'],
        }),
      ).toMatchObject({ type: 'SYSTEM', metadata: {}, read: false });
    });

    it('supports NotificationRepository create, createMany, listByUser, exists, deleteByIdForUser, and deleteAllByUser', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-06-15T12:00:00.000Z';

      expect(await repositories.notifications.createMany([])).toEqual([]);
      expect(await repositories.notifications.listByUser('u_1', 0)).toEqual([]);

      harness.models.Notification.createResult = {
        id: 'n_1',
        _type: 'DOC_UPDATED',
        read: false,
        createdAt: iso,
      };
      harness.models.User.allResult = [
        { id: 'u_actor', name: 'Ada', email: 'ada@test.io' },
        { id: 'u_email', name: null, email: 'only@test.io' },
      ];

      const single = await repositories.notifications.create({
        userId: 'u_1',
        actorId: 'u_actor',
        type: 'DOC_UPDATED',
        message: 'Updated',
        action: 'OPEN_DOC',
        docId: 'd_1',
        metadata: { version: 2 },
        createdAt: new Date(iso),
      });
      expect(single.actorName).toBe('Ada');
      expect(single.type).toBe('DOC_UPDATED');
      expect(single.metadata).toEqual({ version: 2 });

      const batchPayload = await repositories.notifications.createMany([
        {
          userId: 'u_1',
          actorId: 'u_email',
          type: 'TICKET_ASSIGNED',
          message: 'Assigned',
          action: 'OPEN_TICKET',
        },
        {
          userId: 'u_1',
          actorId: 'u_missing',
          type: 'SYSTEM',
          message: 'System',
          action: 'NONE',
        },
      ]);
      expect(batchPayload).toHaveLength(2);
      expect(batchPayload[0]?.id).toBeTruthy();
      expect(batchPayload[0]?.read).toBe(false);
      expect(batchPayload[0]?.actorName).toBe('only@test.io');
      expect(batchPayload[1]?.actorName).toBe('Unknown');
      expect(hasCall(harness.models.Notification, 'createAll')).toBe(true);

      harness.models.Notification.allResult = [
        {
          id: 'n_1',
          userId: 'u_1',
          actorId: 'u_actor',
          _type: 'DOC_UPDATED',
          message: 'Updated',
          action: 'OPEN_DOC',
          metadata: null,
          read: false,
          createdAt: iso,
        },
      ];
      const listed = await repositories.notifications.listByUser('u_1', 10);
      expect(listed).toHaveLength(1);
      expect(hasCall(harness.models.Notification, 'order:createdAt.desc')).toBe(true);

      harness.models.Notification.firstResult = { id: 'n_1' };
      expect(
        await repositories.notifications.exists({
          actorId: 'u_actor',
          type: 'DOC_UPDATED',
          docId: 'd_1',
        }),
      ).toBe(true);
      expect(
        await repositories.notifications.exists({
          actorId: 'u_actor',
          type: 'DOC_UPDATED',
        }),
      ).toBe(true);
      harness.models.Notification.firstResult = null;
      expect(
        await repositories.notifications.exists({
          actorId: 'u_actor',
          type: 'DOC_UPDATED',
        }),
      ).toBe(false);

      expect(
        await repositories.notifications.deleteByIdForUser('missing', 'u_1'),
      ).toBeNull();
      harness.models.Notification.firstResult = {
        id: 'n_1',
        userId: 'u_1',
        actorId: 'u_actor',
        _type: 'DOC_UPDATED',
        message: 'Updated',
        action: 'OPEN_DOC',
        createdAt: iso,
      };
      const deleted = await repositories.notifications.deleteByIdForUser(
        'n_1',
        'u_1',
      );
      expect(deleted?.id).toBe('n_1');

      harness.models.Notification.deleteAllResult = { count: 3 };
      expect(await repositories.notifications.deleteAllByUser('u_1')).toBe(3);
    });

    it('supports WorkspaceSearchPort searchEntities, resolveResource, session org lookup, and recent activity', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const isoOld = '2026-06-15T10:00:00.000Z';
      const isoNew = '2026-06-15T12:00:00.000Z';

      expect(
        await repositories.workspaceSearch.searchEntities({
          organizationIds: [],
          query: 'alpha',
          limit: 10,
        }),
      ).toEqual([]);
      expect(
        await repositories.workspaceSearch.searchEntities({
          organizationIds: ['org_1'],
          query: 'alpha',
          limit: 0,
        }),
      ).toEqual([]);

      harness.models.Project.allResult = [
        { id: 'p_1', name: 'Alpha_Proj', updatedAt: isoOld },
      ];
      harness.models.Folder.allResult = [
        { id: 'fl_1', name: 'Alpha Folder', projectId: 'p_1', updatedAt: isoOld },
      ];
      harness.models.Document.allResult = [
        {
          id: 'd_1',
          name: 'Notes',
          rawContent: 'Contains alpha_proj keyword details',
          projectId: 'p_1',
          updatedAt: isoNew,
        },
      ];
      harness.models.KanbanTicket.allResult = [
        {
          id: 't_1',
          title: 'Alpha_Proj Task',
          projectId: 'p_1',
          status: 'col_todo',
          priority: 'HIGH',
          updatedAt: isoOld,
        },
      ];
      harness.models.Fokera.allResult = [
        {
          id: 'fk_1',
          name: 'Alpha_Proj Node',
          thoughtsBoard: { id: 'tb_1', projectId: 'p_1' },
          updatedAt: isoNew,
        },
        {
          id: 'fk_skip',
          name: 'Personal',
          thoughtsBoard: null,
          updatedAt: isoNew,
        },
      ];

      const results = await repositories.workspaceSearch.searchEntities({
        organizationIds: ['org_1', 'org_1'],
        query: 'alpha_proj',
        limit: 10,
      });
      expect(results).toHaveLength(5);
      expect(results.find((r) => r.id === 'd_1')?.excerpt).toContain('alpha_proj');
      expect(results.find((r) => r.id === 't_1')?.excerpt).toBe(
        '[col_todo] [HIGH] Alpha_Proj Task',
      );
      expect(
        harness.models.Project.calls.find((c) => c.method === 'expr:name.ilike')
          ?.args[0],
      ).toBe('%alpha\\_proj%');
      expect(hasCall(harness.models.Document, 'expr:rawContent.ilike')).toBe(true);

      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: [],
          hint: 'x',
          type: 'project',
          treatAsId: false,
        }),
      ).toBeNull();
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 'org_other',
          type: 'workspace',
          treatAsId: true,
        }),
      ).toBeNull();

      harness.models.Organization.firstResult = { id: 'org_1', name: 'Org One' };
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 'org_1',
          type: 'workspace',
          treatAsId: true,
        }),
      ).toEqual({ id: 'org_1', name: 'Org One' });

      harness.models.Organization.firstResult = null;
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 'org',
          type: 'workspace',
          treatAsId: false,
        }),
      ).toBeNull();
      expect(
        harness.models.Organization.calls.filter(
          (c) => c.method === 'expr:slug.ilike',
        )[0]?.args[0],
      ).toBe('org');

      harness.models.Project.firstResult = { id: 'p_1', name: 'Alpha' };
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 'alpha',
          type: 'project',
          treatAsId: false,
        }),
      ).toEqual({ id: 'p_1', name: 'Alpha' });

      harness.models.Document.firstResult = { id: 'd_1', name: 'Spec' };
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 'spec',
          type: 'document',
          projectId: 'p_1',
          treatAsId: false,
        }),
      ).toEqual({ id: 'd_1', name: 'Spec' });

      harness.models.KanbanTicket.firstResult = { id: 't_1', title: 'Ship' };
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 't_1',
          type: 'ticket',
          projectId: 'p_1',
          treatAsId: true,
        }),
      ).toEqual({ id: 't_1', name: 'Ship' });

      harness.models.Folder.firstResult = { id: 'fl_1', name: 'Docs' };
      expect(
        await repositories.workspaceSearch.resolveResource({
          organizationIds: ['org_1'],
          hint: 'fl_1',
          type: 'folder',
          projectId: 'p_1',
          treatAsId: true,
        }),
      ).toEqual({ id: 'fl_1', name: 'Docs' });

      harness.models.Session.firstResult = null;
      expect(
        await repositories.workspaceSearch.findLatestActiveOrganizationId('u_1'),
      ).toBeNull();
      harness.models.Session.firstResult = { activeOrganizationId: 'org_1' };
      expect(
        await repositories.workspaceSearch.findLatestActiveOrganizationId('u_1'),
      ).toBe('org_1');
      expect(hasCall(harness.models.Session, 'order:updatedAt.desc')).toBe(true);

      expect(
        await repositories.workspaceSearch.listRecentActivity({
          userId: 'u_1',
          organizationIds: [],
        }),
      ).toEqual([]);
      expect(
        await repositories.workspaceSearch.listRecentActivity({
          userId: 'u_1',
          organizationIds: ['org_1'],
          limitPerType: 0,
        }),
      ).toEqual([]);

      harness.models.Document.allResult = [
        { id: 'd_1', name: 'Doc 1', updatedAt: isoNew },
      ];
      harness.models.KanbanTicket.allResult = [
        { id: 't_1', title: 'Ticket 1', updatedAt: isoOld },
      ];
      const recent = await repositories.workspaceSearch.listRecentActivity({
        userId: 'u_1',
        organizationIds: ['org_1'],
      });
      expect(recent).toEqual([
        { id: 'd_1', type: 'document', title: 'Doc 1', updatedAt: isoNew },
        { id: 't_1', type: 'ticket', title: 'Ticket 1', updatedAt: isoOld },
      ]);
      expect(hasCall(harness.models.Document, 'expr:updatedBy.eq')).toBe(true);
    });

    it('supports EntityBatchReadPort loaders, empty guards, and active doc counts', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-06-15T12:00:00.000Z';

      expect(await repositories.entityBatch.findFokerasByBubbleIds([])).toEqual([]);
      expect(await repositories.entityBatch.findSubBubblesByBubbleIds([])).toEqual([]);
      expect(await repositories.entityBatch.findFokerasByBoardIds([])).toEqual([]);
      expect(await repositories.entityBatch.findBubblesByBoardIds([])).toEqual([]);
      expect(
        await repositories.entityBatch.countActiveDocumentsByProjectIds([]),
      ).toEqual({});

      harness.models.Fokera.allResult = [
        { id: 'f_1', thoughtsBoardId: 'tb_1', createdAt: iso, updatedAt: iso },
      ];
      harness.models.ThoughtBubble.allResult = [
        { id: 'b_1', thoughtsBoardId: 'tb_1', createdAt: iso, updatedAt: iso },
      ];
      harness.models.Document.allResult = [
        { projectId: 'p_1' },
        { projectId: 'p_1' },
      ];

      expect(
        await repositories.entityBatch.findFokerasByBubbleIds(['b_0', 'b_0']),
      ).toHaveLength(1);
      expect(
        await repositories.entityBatch.findSubBubblesByBubbleIds(['b_0']),
      ).toHaveLength(1);
      expect(
        await repositories.entityBatch.findFokerasByBoardIds(['tb_1']),
      ).toHaveLength(1);
      expect(
        await repositories.entityBatch.findBubblesByBoardIds(['tb_1']),
      ).toHaveLength(1);
      expect(
        await repositories.entityBatch.countActiveDocumentsByProjectIds([
          'p_1',
          'p_2',
        ]),
      ).toEqual({ p_1: 2, p_2: 0 });
    });

    it('throws when updateMany is called on a chain without updateAll', async () => {
      const noUpdateAll = createMockDelegate({ omitUpdateAll: true });
      await expect(updateMany(noUpdateAll.delegate, { a: 1 })).rejects.toThrow(
        'updateAll',
      );
    });
  });

  describe('Phase 3 sync & plugin record adapters', () => {
    it('maps PluginRecordEntity, SyncCursorEntity, and SyncChangeEntity with UTC timestamps and falsy-safe values', () => {
      const naiveIso = '2026-06-15 12:30:00.250';
      const expectedDate = new Date('2026-06-15T12:30:00.250Z');

      expect(
        mapPluginRecordEntity({
          id: 'pr_1',
          workspaceId: 'ws_1',
          pluginId: 'core.sample',
          namespace: 'prefs',
          key: 'enabled',
          value: false,
          version: 2,
          updatedAt: naiveIso,
          deletedAt: null,
        }),
      ).toEqual({
        id: 'pr_1',
        workspaceId: 'ws_1',
        pluginId: 'core.sample',
        namespace: 'prefs',
        key: 'enabled',
        value: false,
        version: 2,
        updatedAt: expectedDate,
        deletedAt: null,
      });

      expect(mapPluginRecordEntity({ id: 'pr_2' })).toMatchObject({
        value: null,
        version: 1,
        deletedAt: null,
      });

      expect(
        mapSyncCursorEntity({
          id: 'sc_1',
          workspaceId: 'ws_1',
          deviceId: 'dev_1',
          userId: 'u_1',
          lastSeq: 7,
          lastPulledAt: naiveIso,
          lastPushedAt: naiveIso,
          createdAt: naiveIso,
          updatedAt: naiveIso,
        }),
      ).toEqual({
        id: 'sc_1',
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        userId: 'u_1',
        lastSeq: 7,
        lastPulledAt: expectedDate,
        lastPushedAt: expectedDate,
        createdAt: expectedDate,
        updatedAt: expectedDate,
      });

      expect(
        mapSyncChangeEntity({
          id: 'chg_1',
          workspaceId: 'ws_1',
          seq: 3,
          entityType: 'document',
          entityId: 'doc_1',
          operation: 'delete',
          payload: { id: 'doc_1' },
          mutationId: 'mut_1',
          deviceId: null,
          actorId: 'u_1',
          baseVersion: 0,
          serverVersion: 2,
          createdAt: naiveIso,
        }),
      ).toEqual({
        id: 'chg_1',
        workspaceId: 'ws_1',
        seq: 3,
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'delete',
        payload: { id: 'doc_1' },
        mutationId: 'mut_1',
        deviceId: null,
        actorId: 'u_1',
        baseVersion: 0,
        serverVersion: 2,
        createdAt: expectedDate,
      });

      expect(
        mapSyncChangeEntity({
          id: 'chg_2',
          operation: 'unexpected',
          payload: ['bad'],
          baseVersion: undefined,
        }),
      ).toMatchObject({
        operation: 'upsert',
        payload: {},
        baseVersion: null,
        serverVersion: 1,
      });
    });

    it('supports SyncRepository methods, idempotent appendChange, limit guards, and cursor upserts', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-06-15T12:00:00.000Z';
      const pushedAt = new Date('2026-06-15T13:00:00.000Z');

      harness.models.SyncChange.firstResult = null;
      expect(await repositories.sync.getLatestSeq('ws_1')).toBe(0);
      expect(await repositories.sync.findChangeByMutationId('ws_1', 'mut_0')).toBeNull();
      expect(
        await repositories.sync.findLatestChangeForEntity('ws_1', 'document', 'doc_1'),
      ).toBeNull();

      harness.models.SyncChange.createResult = {
        id: 'chg_1',
        workspaceId: 'ws_1',
        seq: 1,
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'A' },
        mutationId: 'mut_1',
        deviceId: null,
        actorId: 'u_1',
        baseVersion: null,
        serverVersion: 1,
        createdAt: iso,
      };
      const created = await repositories.sync.appendChange({
        workspaceId: 'ws_1',
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'A' },
        mutationId: 'mut_1',
        actorId: 'u_1',
        createdAt: new Date(iso),
      });
      expect(created.seq).toBe(1);
      expect(hasCall(harness.models.SyncChange, 'order:seq.desc')).toBe(true);

      harness.models.SyncChange.firstResult = harness.models.SyncChange.createResult;
      const deduped = await repositories.sync.appendChange({
        workspaceId: 'ws_1',
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'A' },
        mutationId: 'mut_1',
        actorId: 'u_1',
      });
      expect(deduped.id).toBe('chg_1');
      expect(await repositories.sync.getLatestSeq('ws_1')).toBe(1);
      expect(
        (await repositories.sync.findLatestChangeForEntity('ws_1', 'document', 'doc_1'))
          ?.id,
      ).toBe('chg_1');

      expect(await repositories.sync.listChangesSince('ws_1', 0, 0)).toEqual([]);
      harness.models.SyncChange.allResult = [harness.models.SyncChange.createResult];
      const listed = await repositories.sync.listChangesSince('ws_1', 0);
      expect(listed).toHaveLength(1);
      expect(hasCall(harness.models.SyncChange, 'expr:seq.gt')).toBe(true);
      expect(hasCall(harness.models.SyncChange, 'order:seq.asc')).toBe(true);
      expect(
        harness.models.SyncChange.calls.filter((c) => c.method === 'limit').at(-1)?.args,
      ).toEqual([200]);

      harness.models.SyncCursor.firstResult = null;
      expect(await repositories.sync.getCursor('ws_1', 'dev_1')).toBeNull();
      harness.models.SyncCursor.createResult = {
        id: 'cur_1',
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        userId: 'u_1',
        lastSeq: 2,
        lastPulledAt: iso,
        lastPushedAt: null,
        createdAt: iso,
        updatedAt: iso,
      };
      const firstCursor = await repositories.sync.upsertCursor({
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        userId: 'u_1',
        lastSeq: 2,
      });
      expect(firstCursor.lastPushedAt).toBeNull();

      harness.models.SyncCursor.firstResult = harness.models.SyncCursor.createResult;
      const updatedCursor = await repositories.sync.upsertCursor({
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        userId: 'u_1',
        lastSeq: 5,
        lastPushedAt: pushedAt,
      });
      expect(updatedCursor.lastSeq).toBe(5);
      expect(updatedCursor.lastPushedAt?.toISOString()).toBe(pushedAt.toISOString());

      harness.models.SyncCursor.firstResult = {
        ...harness.models.SyncCursor.createResult,
        lastPushedAt: pushedAt.toISOString(),
      };
      const preserved = await repositories.sync.upsertCursor({
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        userId: 'u_1',
        lastSeq: 6,
      });
      expect(preserved.lastPushedAt?.toISOString()).toBe(pushedAt.toISOString());

      const cleared = await repositories.sync.upsertCursor({
        workspaceId: 'ws_1',
        deviceId: 'dev_1',
        userId: 'u_1',
        lastSeq: 7,
        lastPushedAt: null,
      });
      expect(cleared.lastPushedAt).toBeNull();

      harness.models.SyncCursor.allResult = [harness.models.SyncCursor.createResult];
      expect(await repositories.sync.listCursorsByUser('u_1')).toHaveLength(1);

      expect(await repositories.sync.findChangesByMutationIds?.('ws_1', [])).toEqual(new Map());
      expect(await repositories.sync.findLatestChangesForEntities?.('ws_1', [])).toEqual(new Map());
      harness.models.SyncChange.allResult = [
        { ...harness.models.SyncChange.createResult, seq: 9, mutationId: 'mut_9' },
        { ...harness.models.SyncChange.createResult, seq: 5, mutationId: 'mut_5' },
      ];
      const byMut = await repositories.sync.findChangesByMutationIds?.('ws_1', ['mut_9', 'mut_5']);
      expect(byMut?.size).toBe(2);
      const latestMap = await repositories.sync.findLatestChangesForEntities?.('ws_1', [
        { entityType: 'document', entityId: 'doc_1' },
      ]);
      expect(latestMap?.get('document:doc_1')?.seq).toBe(9);
      const fastAppended = await repositories.sync.appendChange({
        workspaceId: 'ws_1',
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'Fast' },
        mutationId: 'mut_fast',
        actorId: 'u_1',
        seq: 42,
        skipDuplicateCheck: true,
      });
      expect(fastAppended.seq).toBe(1); // mock returns createResult (seq: 1)
    });

    it('supports PluginRecordRepository and exposes durable pluginStorage on persistence', async () => {
      const harness = createHarness();
      const persistence = createPrismaPostgresPersistence(harness.client);
      const { repositories, pluginStorage } = persistence;
      const iso = '2026-06-15T12:00:00.000Z';
      const keyInput = {
        workspaceId: 'ws_1',
        pluginId: 'core.sample',
        namespace: 'prefs',
        key: 'theme',
      };

      harness.models.PluginRecord.firstResult = null;
      expect(await repositories.pluginRecords.get(keyInput)).toBeNull();
      expect(await repositories.pluginRecords.softDelete(keyInput)).toBe(false);

      harness.models.PluginRecord.createResult = {
        id: 'pr_1',
        ...keyInput,
        value: { dark: true },
        version: 1,
        updatedAt: iso,
        deletedAt: null,
      };
      const inserted = await repositories.pluginRecords.upsert({
        ...keyInput,
        value: { dark: true },
        updatedAt: new Date(iso),
      });
      expect(inserted.version).toBe(1);

      harness.models.PluginRecord.firstResult = harness.models.PluginRecord.createResult;
      const updated = await repositories.pluginRecords.upsert({
        ...keyInput,
        value: { dark: false },
      });
      expect(updated.version).toBe(2);
      expect(await repositories.pluginRecords.softDelete(keyInput, new Date(iso))).toBe(true);

      harness.models.PluginRecord.allResult = [
        { key: 'sidebar' },
        { key: 'theme' },
        { key: 'theme.accent' },
      ];
      expect(
        await repositories.pluginRecords.listKeys({
          workspaceId: 'ws_1',
          pluginId: 'core.sample',
          namespace: 'prefs',
        }),
      ).toEqual(['sidebar', 'theme', 'theme.accent']);
      expect(
        await repositories.pluginRecords.listKeys({
          workspaceId: 'ws_1',
          pluginId: 'core.sample',
          namespace: 'prefs',
          prefix: 'theme',
        }),
      ).toEqual(['theme', 'theme.accent']);
      expect(hasCall(harness.models.PluginRecord, 'order:key.asc')).toBe(true);

      harness.models.PluginRecord.allResult = [harness.models.PluginRecord.createResult];
      expect(await repositories.pluginRecords.listByWorkspace('ws_1')).toHaveLength(1);
      harness.models.PluginRecord.calls.length = 0;
      expect(
        await repositories.pluginRecords.listByWorkspace('ws_1', {
          includeDeleted: true,
        }),
      ).toHaveLength(1);
      expect(hasCall(harness.models.PluginRecord, 'expr:deletedAt.isNull')).toBe(false);

      harness.models.PluginRecord.deleteAllResult = { count: 4 };
      expect(await repositories.pluginRecords.hardDeleteByWorkspace('ws_1')).toBe(4);

      const scope = {
        workspaceId: 'ws_1',
        pluginId: 'core.sample',
        namespace: 'prefs',
      };
      harness.models.PluginRecord.firstResult = harness.models.PluginRecord.createResult;
      expect(await pluginStorage.get<{ dark: boolean }>(scope, 'theme')).toEqual({
        dark: true,
      });
      await pluginStorage.set(scope, 'theme', { dark: false });
      await pluginStorage.delete(scope, 'theme');
      harness.models.PluginRecord.allResult = [{ key: 'theme' }];
      expect(await pluginStorage.list(scope, 'th')).toEqual(['theme']);
    });

    it('honors optional input.id on project, folder, document, and bookmark creates', async () => {
      const harness = createHarness();
      const { repositories } = createPrismaPostgresPersistence(harness.client);
      const iso = '2026-06-15T12:00:00.000Z';

      harness.models.Project.createResult = { createdAt: iso, updatedAt: iso };
      await repositories.projects.create({
        id: 'proj_custom',
        name: 'Custom',
        authorId: 'u_1',
        organizationId: 'ws_1',
      });
      expect(
        harness.models.Project.calls.find((c) => c.method === 'create')?.args[0],
      ).toMatchObject({ id: 'proj_custom' });

      harness.models.Folder.createResult = { createdAt: iso, updatedAt: iso };
      await repositories.folders.create({
        id: 'fold_custom',
        name: 'Custom',
        authorId: 'u_1',
        projectId: 'proj_custom',
      });
      expect(
        harness.models.Folder.calls.find((c) => c.method === 'create')?.args[0],
      ).toMatchObject({ id: 'fold_custom' });

      harness.models.Document.createResult = {
        sid: 1,
        createdAt: iso,
        updatedAt: iso,
      };
      await repositories.documents.create({
        id: 'doc_custom',
        name: 'Custom',
        authorId: 'u_1',
        projectId: 'proj_custom',
      });
      expect(
        harness.models.Document.calls.find((c) => c.method === 'create')?.args[0],
      ).toMatchObject({ id: 'doc_custom' });

      harness.models.Bookmark.createResult = { createdAt: iso };
      await repositories.bookmarks.create({
        id: 'bm_custom',
        userId: 'u_1',
        documentId: 'doc_custom',
        projectId: 'proj_custom',
      });
      expect(
        harness.models.Bookmark.calls.find((c) => c.method === 'create')?.args[0],
      ).toMatchObject({ id: 'bm_custom' });
    });
  });
});
