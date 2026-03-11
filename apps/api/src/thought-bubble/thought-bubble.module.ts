import { Module } from '@nestjs/common';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { ThoughtBubbleResolver } from './thought-bubble.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [ThoughtBubbleResolver, ThoughtBubbleService],
  exports: [ThoughtBubbleService],
})
export class ThoughtBubbleModule {}
