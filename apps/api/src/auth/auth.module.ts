import { Module } from '@nestjs/common';
import { AuthResolver } from './auth.resolver';
import { BetterAuthGuard } from './guards/better-auth.guard';
import { PrismaService } from '../prisma.service';

@Module({
  providers: [AuthResolver, BetterAuthGuard, PrismaService],
  exports: [BetterAuthGuard],
})
export class AuthModule {}
