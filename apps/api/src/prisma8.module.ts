import { Module, Global } from '@nestjs/common';
import { Prisma8Service } from './prisma8.service.js';

@Global()
@Module({
  providers: [Prisma8Service],
  exports: [Prisma8Service],
})
export class Prisma8Module {}
