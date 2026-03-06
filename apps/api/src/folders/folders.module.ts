import { Module } from '@nestjs/common';
import { FoldersService } from './folders.service.js';
import { FoldersResolver } from './folders.resolver.js';
import { FoldersScheduler } from './folders.scheduler.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';

@Module({
  imports: [OrganizationsModule],
  providers: [FoldersResolver, FoldersService, FoldersScheduler],
  exports: [FoldersService],
})
export class FoldersModule {}
