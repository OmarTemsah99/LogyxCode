import { Module } from '@nestjs/common';
import { AuthResolver } from './auth.resolver.js';
import { WsAuthService } from './ws-auth.service.js';

@Module({
  providers: [AuthResolver, WsAuthService],
  exports: [WsAuthService],
})
export class CustomAuthModule {}
