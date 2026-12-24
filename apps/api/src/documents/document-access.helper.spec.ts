import { describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';
import {
  NotFoundError,
  UnauthorizedError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import type { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { assertCanAccessDocumentOrBoard } from './document-access.helper.js';

const actor: ActorContext = {
  userId: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

function createDeps() {
  const kernel = {
    executeQuery: jest.fn<LogyxKernel['executeQuery']>(),
  } as unknown as LogyxKernel;
  const thoughtsBoardService = {
    checkReadPermission:
      jest.fn<ThoughtsBoardService['checkReadPermission']>(),
  } as unknown as ThoughtsBoardService;
  return { kernel, thoughtsBoardService };
}

describe('assertCanAccessDocumentOrBoard', () => {
  it('throws Unauthorized when actor is null', async () => {
    const { kernel, thoughtsBoardService } = createDeps();
    await expect(
      assertCanAccessDocumentOrBoard(kernel, thoughtsBoardService, 'd1', null),
    ).rejects.toThrow(GraphQLError);
  });

  it('allows access when documents.findOne succeeds', async () => {
    const { kernel, thoughtsBoardService } = createDeps();
    (kernel.executeQuery as jest.MockedFunction<LogyxKernel['executeQuery']>).mockResolvedValue({ id: 'd1' });

    await expect(
      assertCanAccessDocumentOrBoard(kernel, thoughtsBoardService, 'd1', actor),
    ).resolves.toBeUndefined();
    expect(thoughtsBoardService.checkReadPermission).not.toHaveBeenCalled();
  });

  it('does not fall back to ThoughtsBoard on non-NotFound errors', async () => {
    const { kernel, thoughtsBoardService } = createDeps();
    (kernel.executeQuery as jest.MockedFunction<LogyxKernel['executeQuery']>).mockRejectedValue(
      new UnauthorizedError('No access'),
    );

    await expect(
      assertCanAccessDocumentOrBoard(kernel, thoughtsBoardService, 'd1', actor),
    ).rejects.toThrow('Unauthorized');
    expect(thoughtsBoardService.checkReadPermission).not.toHaveBeenCalled();
  });

  it('falls back to ThoughtsBoardService when document is not found', async () => {
    const { kernel, thoughtsBoardService } = createDeps();
    (kernel.executeQuery as jest.MockedFunction<LogyxKernel['executeQuery']>).mockRejectedValue(
      new NotFoundError('Document not found'),
    );
    (
      thoughtsBoardService.checkReadPermission as jest.MockedFunction<
        ThoughtsBoardService['checkReadPermission']
      >
    ).mockResolvedValue(undefined);

    await expect(
      assertCanAccessDocumentOrBoard(kernel, thoughtsBoardService, 'b1', actor),
    ).resolves.toBeUndefined();
    expect(thoughtsBoardService.checkReadPermission).toHaveBeenCalledWith(
      'b1',
      'u1',
    );
  });

  it('throws Unauthorized when neither document nor board grants access', async () => {
    const { kernel, thoughtsBoardService } = createDeps();
    (kernel.executeQuery as jest.MockedFunction<LogyxKernel['executeQuery']>).mockRejectedValue(
      new NotFoundError('Document not found'),
    );
    (
      thoughtsBoardService.checkReadPermission as jest.MockedFunction<
        ThoughtsBoardService['checkReadPermission']
      >
    ).mockRejectedValue(new Error('Not found'));

    await expect(
      assertCanAccessDocumentOrBoard(kernel, thoughtsBoardService, 'x1', actor),
    ).rejects.toThrow('Unauthorized');
  });
});
