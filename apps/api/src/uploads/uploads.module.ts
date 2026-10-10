import { Module } from '@nestjs/common';
import { UploadsService } from './uploads.service.js';
import { UploadsResolver } from './uploads.resolver.js';
import { UploadsScheduler } from './uploads.scheduler.js';
import { Prisma8Module } from '../prisma8.module.js';

@Module({
  imports: [Prisma8Module],
  providers: [UploadsResolver, UploadsService, UploadsScheduler],
  exports: [UploadsService],
})
export class UploadsModule {}

