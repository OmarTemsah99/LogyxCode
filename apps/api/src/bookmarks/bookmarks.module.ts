import { Module } from '@nestjs/common';
import { BookmarksService } from './bookmarks.service.js';
import { BookmarksResolver } from './bookmarks.resolver.js';

@Module({
  providers: [BookmarksResolver, BookmarksService],
})
export class BookmarksModule {}
