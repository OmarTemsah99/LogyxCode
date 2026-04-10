import { Test, TestingModule } from '@nestjs/testing';
import { BookmarksService } from './bookmarks.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it } from '@jest/globals';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

describe('BookmarksService', () => {
  let service: BookmarksService;
  let prisma: PrismaService;

  const mockPrisma = createPrismaMock();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookmarksService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BookmarksService>(BookmarksService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('toggleBookmark', () => {
    it('should delete bookmark if it exists', async () => {
      (prisma.bookmark.findUnique as any).mockResolvedValue({ id: 'b1' });
      (prisma.bookmark.delete as any).mockResolvedValue({});

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: false });
      expect(prisma.bookmark.delete).toHaveBeenCalledWith({
        where: { userId_documentId: { userId: 'u1', documentId: 'd1' } },
      });
    });

    it('should create bookmark if it does not exist', async () => {
      (prisma.bookmark.findUnique as any).mockResolvedValue(null);
      (prisma.document.findUnique as any).mockResolvedValue({
        projectId: 'p1',
      });
      (prisma.bookmark.create as any).mockResolvedValue({});

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: true });
      expect(prisma.bookmark.create).toHaveBeenCalledWith({
        data: { userId: 'u1', documentId: 'd1', projectId: 'p1' },
      });
    });

    it('should throw an error if document does not exist', async () => {
      (prisma.bookmark.findUnique as any).mockResolvedValue(null);
      (prisma.document.findUnique as any).mockResolvedValue(null);

      await expect(service.toggleBookmark('u1', 'd1')).rejects.toThrow(
        'Document not found',
      );
    });
  });

  describe('myBookmarks', () => {
    it('should return bookmarks for a user', async () => {
      const bookmarks = [{ id: 'b1' }];
      (prisma.bookmark.findMany as any).mockResolvedValue(bookmarks);

      const result = await service.myBookmarks('u1');
      expect(result).toEqual(bookmarks);
      expect(prisma.bookmark.findMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        include: { document: true },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('isBookmarked', () => {
    it('should return true if bookmark exists', async () => {
      (prisma.bookmark.findUnique as any).mockResolvedValue({ id: 'b1' });

      const result = await service.isBookmarked('u1', 'd1');
      expect(result).toBe(true);
    });

    it('should return false if bookmark does not exist', async () => {
      (prisma.bookmark.findUnique as any).mockResolvedValue(null);

      const result = await service.isBookmarked('u1', 'd1');
      expect(result).toBe(false);
    });
  });
});
