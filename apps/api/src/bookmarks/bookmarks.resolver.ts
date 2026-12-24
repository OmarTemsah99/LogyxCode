import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { BookmarkEntity } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { toActorContext } from '../core/actor-context.helper.js';
import { BookmarksService } from './bookmarks.service.js';
import { Bookmark } from './entities/bookmark.entity.js';

@Resolver()
export class BookmarksResolver {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public async toggleBookmark(
    @Args('documentId') documentId: string,
    @Session() session: UserSession,
  ): Promise<boolean> {
    const result = await this.bookmarksService.toggleBookmark(
      session.user.id,
      documentId,
      toActorContext(session),
    );
    return result.bookmarked;
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [Bookmark], { name: 'myBookmarks' })
  public myBookmarks(
    @Args('projectId', { nullable: true }) projectId: string,
    @Session() session: UserSession,
  ): Promise<BookmarkEntity[]> {
    return this.bookmarksService.myBookmarks(
      session.user.id,
      projectId,
      toActorContext(session),
    );
  }
}
