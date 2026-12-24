import { Inject, Injectable } from '@nestjs/common';
import type { ActorContext, BookmarkEntity, LogyxKernel } from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type BookmarkRecord = BookmarkEntity;

function createUserActor(
  userId: string,
  actor?: ActorContext | null,
): ActorContext {
  if (actor) {
    return actor;
  }
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

@Injectable()
export class BookmarksService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public async toggleBookmark(
    userId: string,
    documentId: string,
    actor?: ActorContext | null,
  ): Promise<{ bookmarked: boolean }> {
    try {
      return await this.kernel.executeCommand<{ bookmarked: boolean }>(
        'bookmarks.toggle',
        { documentId },
        createUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async myBookmarks(
    userId: string,
    projectId?: string,
    actor?: ActorContext | null,
  ): Promise<BookmarkEntity[]> {
    try {
      return await this.kernel.executeQuery<BookmarkEntity[]>(
        'bookmarks.listMine',
        { projectId: projectId ?? undefined },
        createUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async isBookmarked(
    userId: string,
    documentId: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    try {
      return await this.kernel.executeQuery<boolean>(
        'bookmarks.isBookmarked',
        { documentId },
        createUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
