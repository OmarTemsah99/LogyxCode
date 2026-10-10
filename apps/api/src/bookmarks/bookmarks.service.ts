import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma8Service } from '../prisma8.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';

export type BookmarkRecord = Scalars<Models.public_Bookmark>;

@Injectable()
export class BookmarksService {
  constructor(private readonly prisma8: Prisma8Service) {}

  async toggleBookmark(
    userId: string,
    documentId: string,
  ): Promise<{ bookmarked: boolean }> {
    const existing = await this.prisma8.orm.public.Bookmark
      .where({ userId, documentId })
      .first();

    if (existing) {
      await this.prisma8.orm.public.Bookmark
        .where({ id: existing.id })
        .delete();
      return { bookmarked: false };
    }

    // Fetch projectId from the document (needed for denormalization)
    const document: any = await (this.prisma8.orm.public.Document as any)
      .where({ id: documentId })
      .include('project')
      .first();
    if (!document) throw new Error('Document not found');

    if (!document.isPublic) {
      const member = await this.prisma8.orm.public.Member
        .where({
          organizationId: document.project?.organizationId,
          userId,
        })
        .first();

      if (!member) {
        throw new GraphQLError('Unauthorized');
      }
    }

    await (this.prisma8.orm.public.Bookmark as any).create({
      userId,
      documentId,
      projectId: document.projectId,
    });
    return { bookmarked: true };
  }

  async myBookmarks(userId: string, projectId?: string) {
    let query: any = this.prisma8.orm.public.Bookmark.where({ userId });
    if (projectId) {
      query = query.where({ projectId });
    }

    return query
      .include('document', (d: any) =>
        d.select(
          'id',
          'sid',
          'name',
          'authorId',
          'projectId',
          'folderId',
          'isPublic',
          'shareToken',
          'createdAt',
          'updatedAt',
          'updatedBy',
          'deletedAt',
          'version',
        ),
      )
      .orderBy((b: any) => b.createdAt.desc())
      .all();
  }

  async isBookmarked(userId: string, documentId: string): Promise<boolean> {
    const b = await this.prisma8.orm.public.Bookmark
      .where({ userId, documentId })
      .first();
    return !!b;
  }
}

