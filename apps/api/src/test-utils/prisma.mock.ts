import { jest } from '@jest/globals';

const createModelMock = () => ({
  findUnique: jest.fn(),
  findFirst: jest.fn(),
  findMany: jest.fn(),
  create: jest.fn(),
  createMany: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  upsert: jest.fn(),
  delete: jest.fn(),
  deleteMany: jest.fn(),
  count: jest.fn(),
  aggregate: jest.fn(),
  groupBy: jest.fn(),
});

export const createPrismaMock = () => {
  const mock: any = {
    user: createModelMock(),
    project: createModelMock(),
    document: createModelMock(),
    bookmark: createModelMock(),
    notification: createModelMock(),
    folder: createModelMock(),
    organization: createModelMock(),
    board: createModelMock(),
    fokera: createModelMock(),
    thoughtBubble: createModelMock(),
    thoughtsBoard: createModelMock(),
    member: createModelMock(),
    upload: createModelMock(),
    kanbanTicket: createModelMock(),
    kanbanColumn: createModelMock(),
    ticketAssignee: createModelMock(),
    ticketComment: createModelMock(),
    ticketDocumentLink: createModelMock(),
    ticketFokeraLink: createModelMock(),
    ticketAttachment: createModelMock(),
    ticketWatcher: createModelMock(),
    documentOperation: createModelMock(),
    documentLink: createModelMock(),
    invitation: createModelMock(),
    verification: createModelMock(),
    account: createModelMock(),
    session: createModelMock(),

    $transaction: jest.fn(async (callback) => {
      if (typeof callback === 'function') {
        return callback(mock);
      }
      return Promise.all(callback as any);
    }),
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
  };

  return mock;
};

export const createPrisma8Mock = () => {
  const createChain = () => {
    const chain: any = {};
    chain.where = jest.fn(() => chain);
    chain.include = jest.fn(() => chain);
    chain.select = jest.fn(() => chain);
    chain.orderBy = jest.fn(() => chain);
    chain.offset = jest.fn(() => chain);
    chain.limit = jest.fn(() => chain);
    chain.first = jest.fn();
    chain.firstOrThrow = jest.fn();
    chain.all = jest.fn();
    chain.create = jest.fn();
    chain.createAll = jest.fn();
    chain.update = jest.fn();
    chain.updateFirst = jest.fn();
    chain.updateAll = jest.fn();
    chain.delete = jest.fn();
    chain.deleteFirst = jest.fn();
    chain.deleteAll = jest.fn();
    chain.count = jest.fn();
    chain.aggregate = jest.fn();
    chain.groupBy = jest.fn(() => chain);
    return chain;
  };

  const publicModels: any = {
    User: createChain(),
    Project: createChain(),
    Document: createChain(),
    Bookmark: createChain(),
    Notification: createChain(),
    Folder: createChain(),
    Organization: createChain(),
    Fokera: createChain(),
    ThoughtBubble: createChain(),
    ThoughtsBoard: createChain(),
    Member: createChain(),
    Upload: createChain(),
    KanbanTicket: createChain(),
    KanbanColumn: createChain(),
    TicketAssignee: createChain(),
    TicketComment: createChain(),
    TicketDocumentLink: createChain(),
    TicketFokeraLink: createChain(),
    TicketAttachment: createChain(),
    TicketWatcher: createChain(),
    DocumentOperation: createChain(),
    DocumentLink: createChain(),
    Invitation: createChain(),
    Verification: createChain(),
    Account: createChain(),
    Session: createChain(),
    ApiKey: createChain(),
  };

  const mock: any = {
    orm: {
      public: publicModels,
    },
    client: {
      orm: {
        public: publicModels,
      },
    },
    transaction: jest.fn(async (callback: any) => {
      if (typeof callback === 'function') {
        return callback(mock);
      }
      return Promise.all(callback as any);
    }),
    sql: jest.fn(),
  };

  return mock;
};
