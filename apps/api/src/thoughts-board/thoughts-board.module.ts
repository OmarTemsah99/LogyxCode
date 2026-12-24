import { Module } from '@nestjs/common';
import { DataloaderModule } from '../dataloader/dataloader.module.js';
import { ThoughtsBoardResolver } from './thoughts-board.resolver.js';
import { ThoughtsBoardService } from './thoughts-board.service.js';

@Module({
  imports: [DataloaderModule],
  providers: [ThoughtsBoardResolver, ThoughtsBoardService],
  exports: [ThoughtsBoardService],
})
export class ThoughtsBoardModule {}
