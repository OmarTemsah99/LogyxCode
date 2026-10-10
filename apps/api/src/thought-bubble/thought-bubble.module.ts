import { Module } from '@nestjs/common';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { ThoughtBubbleResolver } from './thought-bubble.resolver.js';
import { Prisma8Module } from '../prisma8.module.js';

import { ThoughtsBoardModule } from '../thoughts-board/thoughts-board.module.js';
import { DataloaderModule } from '../dataloader/dataloader.module.js';

@Module({
  imports: [Prisma8Module, ThoughtsBoardModule, DataloaderModule],
  providers: [ThoughtBubbleResolver, ThoughtBubbleService],
  exports: [ThoughtBubbleService],
})
export class ThoughtBubbleModule {}
