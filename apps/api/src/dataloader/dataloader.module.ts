import { Module } from '@nestjs/common';
import { DataloaderService } from './dataloader.service.js';
import { Prisma8Module } from '../prisma8.module.js';

@Module({
  imports: [Prisma8Module],
  providers: [DataloaderService],
  exports: [DataloaderService],
})
export class DataloaderModule {}
