import { Module } from '@nestjs/common';
import { FoldersService } from './folders.service.js';
import { FoldersResolver } from './folders.resolver.js';

@Module({
  providers: [FoldersResolver, FoldersService],
  exports: [FoldersService],
})
export class FoldersModule {}
