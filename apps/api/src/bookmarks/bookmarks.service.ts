import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { PrismaService } from '../prisma.service.js';

@Injectable()
export class BookmarksService {
  constructor(private prisma: PrismaService) {}

  async toggleBookmark(
    userId: string,
    documentId: string,
  ): Promise<{ bookmarked: boolean }> {
    const existing = await this.prisma.bookmark.findUnique({
      where: { userId_documentId: { userId, documentId } },
    });

    if (existing) {
      await this.prisma.bookmark.delete({
        where: { userId_documentId: { userId, documentId } },
      });
      return { bookmarked: false };
    }

    // Fetch projectId from the document (needed for denormalization)
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      select: {
        projectId: true,
        isPublic: true,
        project: { select: { organizationId: true } },
      },
    });
    if (!document) throw new Error('Document not found');

    if (!document.isPublic) {
      const member = await this.prisma.member.findFirst({
        where: {
          organizationId: document.project.organizationId,
          userId,
        },
      });

      if (!member) {
        throw new GraphQLError('Unauthorized');
      }
    }

    await this.prisma.bookmark.create({
      data: { userId, documentId, projectId: document.projectId },
    });
    return { bookmarked: true };
  }

  async myBookmarks(userId: string, projectId?: string) {
    return this.prisma.bookmark.findMany({
      where: {
        userId,
        ...(projectId ? { projectId } : {}),
      },
      include: {
        document: {
          // PERF: Exclude 'content' and 'rawContent' when fetching bookmarks
          select: {
            id: true,
            sid: true,
            name: true,
            authorId: true,
            projectId: true,
            folderId: true,
            isPublic: true,
            shareToken: true,
            createdAt: true,
            updatedAt: true,
            updatedBy: true,
            deletedAt: true,
            version: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }) as any;
  }

  async isBookmarked(userId: string, documentId: string): Promise<boolean> {
    const b = await this.prisma.bookmark.findUnique({
      where: { userId_documentId: { userId, documentId } },
    });
    return !!b;
  }
}
