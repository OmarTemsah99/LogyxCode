import { Global, Module } from '@nestjs/common';
import { TenantCryptoService } from './tenant-crypto.service.js';

@Global()
@Module({
  providers: [TenantCryptoService],
  exports: [TenantCryptoService],
})
export class TenantCryptoModule {}
