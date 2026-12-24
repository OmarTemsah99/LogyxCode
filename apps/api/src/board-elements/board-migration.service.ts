import { Inject, Injectable } from '@nestjs/common';
import {
  flattenFokeraContentToText,
  type ActorContext,
  type LogyxKernel,
  type ThoughtsBoardEntity,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type { ThoughtsBoardRecord } from '../thoughts-board/thoughts-board.service.js';

export { flattenFokeraContentToText };

/**
 * BoardMigrationService is a thin NestJS facade over `@logyx/core`'s
 * `boardElements.ensureMigrated` command.
 */
@Injectable()
export class BoardMigrationService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async ensureBoardMigrated(
    board: ThoughtsBoardRecord,
    actor: ActorContext | null = null,
  ): Promise<void> {
    try {
      await this.kernel.executeCommand<ThoughtsBoardEntity>(
        'boardElements.ensureMigrated',
        { boardId: board.id },
        actor,
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
