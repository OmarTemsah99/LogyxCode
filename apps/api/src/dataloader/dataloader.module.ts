import { Module } from '@nestjs/common';
import { DataloaderService } from './dataloader.service.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [DataloaderService],
  exports: [DataloaderService],
})
export class DataloaderModule {}
