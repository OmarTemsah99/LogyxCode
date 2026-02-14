import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsResolver } from './documents.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [DocumentsResolver, DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
