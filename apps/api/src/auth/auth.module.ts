import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthResolver } from './auth.resolver';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaService } from '../prisma.service';

@Module({
  imports: [
    JwtModule.register({}),
    PassportModule,
  ],
  providers: [AuthService, AuthResolver, PrismaService],
  exports: [AuthService],
})
export class AuthModule {}
