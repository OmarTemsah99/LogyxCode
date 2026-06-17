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
