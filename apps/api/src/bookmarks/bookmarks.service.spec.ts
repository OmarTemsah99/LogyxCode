import { Test, TestingModule } from '@nestjs/testing';
import { BookmarksService } from './bookmarks.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('BookmarksService', () => {
  let service: BookmarksService;
  let mockPrisma8: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookmarksService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<BookmarksService>(BookmarksService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('toggleBookmark', () => {
    it('should delete bookmark if it exists', async () => {
      mockPrisma8.orm.public.Bookmark.first.mockResolvedValue({ id: 'b1' });
      mockPrisma8.orm.public.Bookmark.delete.mockResolvedValue({});

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: false });
      expect(mockPrisma8.orm.public.Bookmark.where).toHaveBeenCalledWith({
        userId: 'u1',
        documentId: 'd1',
      });
      expect(mockPrisma8.orm.public.Bookmark.where).toHaveBeenCalledWith({
        id: 'b1',
      });
      expect(mockPrisma8.orm.public.Bookmark.delete).toHaveBeenCalled();
    });

    it('should create bookmark if it does not exist', async () => {
      mockPrisma8.orm.public.Bookmark.first.mockResolvedValue(null);
      mockPrisma8.orm.public.Document.first.mockResolvedValue({
        projectId: 'p1',
        isPublic: true,
      });
      mockPrisma8.orm.public.Bookmark.create.mockResolvedValue({});

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: true });
      expect(mockPrisma8.orm.public.Bookmark.create).toHaveBeenCalledWith({
        userId: 'u1',
        documentId: 'd1',
        projectId: 'p1',
      });
    });

    it('should throw an error if document does not exist', async () => {
      mockPrisma8.orm.public.Bookmark.first.mockResolvedValue(null);
      mockPrisma8.orm.public.Document.first.mockResolvedValue(null);

      await expect(service.toggleBookmark('u1', 'd1')).rejects.toThrow(
        'Document not found',
      );
    });

    it('should throw unauthorized if document is not public and user is not member', async () => {
      mockPrisma8.orm.public.Bookmark.first.mockResolvedValue(null);
      mockPrisma8.orm.public.Document.first.mockResolvedValue({
        projectId: 'p1',
        isPublic: false,
        project: { organizationId: 'org1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

      await expect(service.toggleBookmark('u1', 'd1')).rejects.toThrow(
        'Unauthorized',
      );
    });
  });

  describe('myBookmarks', () => {
    it('should return bookmarks for a user', async () => {
      const bookmarks = [{ id: 'b1' }];
      mockPrisma8.orm.public.Bookmark.all.mockResolvedValue(bookmarks);

      const result = await service.myBookmarks('u1');
      expect(result).toEqual(bookmarks);
      expect(mockPrisma8.orm.public.Bookmark.where).toHaveBeenCalledWith({
        userId: 'u1',
      });
      expect(mockPrisma8.orm.public.Bookmark.all).toHaveBeenCalled();
    });
  });

  describe('isBookmarked', () => {
    it('should return true if bookmark exists', async () => {
      mockPrisma8.orm.public.Bookmark.first.mockResolvedValue({ id: 'b1' });

      const result = await service.isBookmarked('u1', 'd1');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.Bookmark.where).toHaveBeenCalledWith({
        userId: 'u1',
        documentId: 'd1',
      });
    });

    it('should return false if bookmark does not exist', async () => {
      mockPrisma8.orm.public.Bookmark.first.mockResolvedValue(null);

      const result = await service.isBookmarked('u1', 'd1');
      expect(result).toBe(false);
      expect(mockPrisma8.orm.public.Bookmark.where).toHaveBeenCalledWith({
        userId: 'u1',
        documentId: 'd1',
      });
    });
  });
});

