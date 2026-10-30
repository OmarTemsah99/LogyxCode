import { Global, Module } from '@nestjs/common';
import { Prisma8Module } from '../../prisma8.module.js';
import { TenantCryptoService } from './tenant-crypto.service.js';

@Global()
@Module({
  imports: [Prisma8Module],
  providers: [TenantCryptoService],
  exports: [TenantCryptoService],
})
export class TenantCryptoModule {}
