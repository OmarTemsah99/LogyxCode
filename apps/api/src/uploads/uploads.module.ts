import { Module } from '@nestjs/common';
import { UploadsService } from './uploads.service.js';
import { UploadsResolver } from './uploads.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [UploadsResolver, UploadsService],
  exports: [UploadsService],
})
export class UploadsModule {}
