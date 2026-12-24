import { Module } from '@nestjs/common';
import { UploadsService } from './uploads.service.js';
import { UploadsResolver } from './uploads.resolver.js';
import { UploadsScheduler } from './uploads.scheduler.js';

@Module({
  providers: [UploadsResolver, UploadsService, UploadsScheduler],
  exports: [UploadsService],
})
export class UploadsModule {}
