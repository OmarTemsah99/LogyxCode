import type { ActorContext, LogyxKernel } from '@logyx/core';
import { NotFoundError } from '@logyx/core';
import { GraphQLError } from 'graphql';
import type { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';

export async function assertCanAccessDocumentOrBoard(
  kernel: LogyxKernel,
  thoughtsBoardService: ThoughtsBoardService,
  docId: string,
  actor: ActorContext | null,
): Promise<void> {
  if (!actor) {
    throw new GraphQLError('Unauthorized');
  }

  try {
    await kernel.executeQuery('documents.findOne', { id: docId }, actor);
    return;
  } catch (error) {
    if (!(error instanceof NotFoundError)) {
      throw new GraphQLError('Unauthorized');
    }
  }

  try {
    await thoughtsBoardService.checkReadPermission(docId, actor.userId);
  } catch {
    throw new GraphQLError('Unauthorized');
  }
}
