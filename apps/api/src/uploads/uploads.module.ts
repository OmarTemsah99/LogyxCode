import { Module } from '@nestjs/common';
import { UploadsService } from './uploads.service.js';
import { UploadsResolver } from './uploads.resolver.js';

@Module({
  providers: [UploadsResolver, UploadsService],
})
export class UploadsModule {}
