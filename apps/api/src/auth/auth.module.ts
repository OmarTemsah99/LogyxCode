import { Module } from '@nestjs/common';
import { AuthResolver } from './auth.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [AuthResolver],
})
export class CustomAuthModule {}
