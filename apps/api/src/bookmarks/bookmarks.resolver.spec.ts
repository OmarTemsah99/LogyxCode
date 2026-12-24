import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BookmarksResolver } from './bookmarks.resolver.js';
import { BookmarksService } from './bookmarks.service.js';

describe('BookmarksResolver', () => {
  let resolver: BookmarksResolver;
  let service: BookmarksService;

  const session = { user: { id: 'u1' } } as unknown as UserSession;
  const expectedActor = expect.objectContaining({
    userId: 'u1',
    mode: 'cloud',
    readOnly: false,
  });

  const mockBookmarksService = {
    toggleBookmark: jest.fn(),
    myBookmarks: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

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
    it('should toggle a bookmark and return its new state with ActorContext', async () => {
      mockBookmarksService.toggleBookmark.mockResolvedValue({
        bookmarked: true,
      } as never);

      const result = await resolver.toggleBookmark('d1', session);
      expect(result).toBe(true);
      expect(service.toggleBookmark).toHaveBeenCalledWith(
        'u1',
        'd1',
        expectedActor,
      );
    });
  });

  describe('myBookmarks', () => {
    it('should return a users bookmarks with ActorContext', async () => {
      const bookmarks = [{ id: 'b1' }];
      mockBookmarksService.myBookmarks.mockResolvedValue(bookmarks as never);

      const result = await resolver.myBookmarks('p1', session);
      expect(result).toEqual(bookmarks);
      expect(service.myBookmarks).toHaveBeenCalledWith(
        'u1',
        'p1',
        expectedActor,
      );
    });
  });
});
