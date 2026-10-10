import { Test, TestingModule } from '@nestjs/testing';
import { BookmarksResolver } from './bookmarks.resolver.js';
import { BookmarksService } from './bookmarks.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('BookmarksResolver', () => {
  let resolver: BookmarksResolver;
  let service: BookmarksService;

  const mockBookmarksService = {
    toggleBookmark: jest.fn(),
    myBookmarks: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookmarksResolver,
        { provide: BookmarksService, useValue: mockBookmarksService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<BookmarksResolver>(BookmarksResolver);
    service = module.get<BookmarksService>(BookmarksService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('toggleBookmark', () => {
    it('should toggle a bookmark and return its new state', async () => {
      const session = { user: { id: 'u1' } };
      (service.toggleBookmark as any).mockResolvedValue({ bookmarked: true });

      const result = await resolver.toggleBookmark('d1', session as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.toggleBookmark).toHaveBeenCalledWith('u1', 'd1');
    });
  });

  describe('myBookmarks', () => {
    it('should return a users bookmarks', async () => {
      const session = { user: { id: 'u1' } };
      const bookmarks = [{ id: 'b1' }];
      (service.myBookmarks as any).mockResolvedValue(bookmarks);

      const result = await resolver.myBookmarks('p1', session as unknown as UserSession);
      expect(result).toEqual(bookmarks);
      expect(service.myBookmarks).toHaveBeenCalledWith('u1', 'p1');
    });
  });
});
