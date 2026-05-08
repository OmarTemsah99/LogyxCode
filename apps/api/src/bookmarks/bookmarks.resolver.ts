import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { BookmarksService } from './bookmarks.service.js';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Bookmark } from './entities/bookmark.entity.js';

@Resolver()
export class BookmarksResolver {
  constructor(private bookmarksService: BookmarksService) {}

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async toggleBookmark(
    @Args('documentId') documentId: string,
    @Session() session: UserSession,
  ): Promise<boolean> {
    const result = await this.bookmarksService.toggleBookmark(
      session.user.id,
      documentId,
    );
    return result.bookmarked;
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Bookmark], { name: 'myBookmarks' })
  async myBookmarks(
    @Args('projectId', { nullable: true }) projectId: string,
    @Session() session: UserSession,
  ) {
    return this.bookmarksService.myBookmarks(session.user.id, projectId);
  }
}
