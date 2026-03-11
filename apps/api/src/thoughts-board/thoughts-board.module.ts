import { Module } from '@nestjs/common';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { ThoughtsBoardResolver } from './thoughts-board.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [ThoughtsBoardResolver, ThoughtsBoardService],
  exports: [ThoughtsBoardService],
})
export class ThoughtsBoardModule {}
