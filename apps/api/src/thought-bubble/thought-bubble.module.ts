import { Module } from '@nestjs/common';
import { DataloaderModule } from '../dataloader/dataloader.module.js';
import { ThoughtBubbleResolver } from './thought-bubble.resolver.js';
import { ThoughtBubbleService } from './thought-bubble.service.js';

@Module({
  imports: [DataloaderModule],
  providers: [ThoughtBubbleResolver, ThoughtBubbleService],
  exports: [ThoughtBubbleService],
})
export class ThoughtBubbleModule {}
