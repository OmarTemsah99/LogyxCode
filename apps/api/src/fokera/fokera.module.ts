import { Module } from '@nestjs/common';
import { FokeraService } from './fokera.service.js';
import { FokeraResolver } from './fokera.resolver.js';

@Module({
  providers: [FokeraResolver, FokeraService],
  exports: [FokeraService],
})
export class FokeraModule {}
