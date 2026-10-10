import { Module } from '@nestjs/common';
import { SearchService } from './search.service.js';
import { SearchResolver } from './search.resolver.js';
import { Prisma8Module } from '../prisma8.module.js';

@Module({
  imports: [Prisma8Module],
  providers: [SearchResolver, SearchService],
  exports: [SearchService],
})
export class SearchModule {}

