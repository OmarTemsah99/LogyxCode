import { Injectable } from '@nestjs/common';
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
      select: { projectId: true },
    });
    if (!document) throw new Error('Document not found');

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
        document: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async isBookmarked(userId: string, documentId: string): Promise<boolean> {
    const b = await this.prisma.bookmark.findUnique({
      where: { userId_documentId: { userId, documentId } },
    });
    return !!b;
  }
}
