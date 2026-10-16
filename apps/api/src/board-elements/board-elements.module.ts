import { Module } from '@nestjs/common';
import { CustomAuthModule } from '../auth/auth.module.js';
import { ThoughtsBoardModule } from '../thoughts-board/thoughts-board.module.js';
import { BoardElementsResolver } from './board-elements.resolver.js';
import { BoardElementsService } from './board-elements.service.js';
import { BoardMigrationService } from './board-migration.service.js';

@Module({
  imports: [CustomAuthModule, ThoughtsBoardModule],
  providers: [
    BoardElementsResolver,
    BoardElementsService,
    BoardMigrationService,
  ],
  exports: [BoardElementsService, BoardMigrationService],
})
export class BoardElementsModule {}
