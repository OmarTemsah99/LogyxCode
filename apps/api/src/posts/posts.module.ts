import { Module } from '@nestjs/common';
import { PostsService } from './posts.service.js';
import { PostsResolver } from './posts.resolver.js';
import { PrismaModule } from '../prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [PostsResolver, PostsService],
})
export class PostsModule {}
