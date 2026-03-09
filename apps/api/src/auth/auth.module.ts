import { Module } from '@nestjs/common';
import { AuthResolver } from './auth.resolver.js';
import { PrismaModule } from '../prisma.module.js';
import { WsAuthService } from './ws-auth.service.js';

@Module({
  imports: [PrismaModule],
  providers: [AuthResolver, WsAuthService],
  exports: [WsAuthService],
})
export class CustomAuthModule {}
