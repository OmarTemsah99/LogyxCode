import { Module } from '@nestjs/common';
import { SearchService } from './search.service.js';
import { SearchResolver } from './search.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [SearchResolver, SearchService],
  exports: [SearchService],
})
export class SearchModule {}
