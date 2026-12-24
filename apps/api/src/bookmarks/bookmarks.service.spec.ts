import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import { LogyxKernel, createBookmarksPlugin } from '@logyx/core';
import {
  createInMemoryAdapters,
  type InMemoryDbState,
} from '@logyx/core/testing';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { BookmarksService } from './bookmarks.service.js';

describe('BookmarksService', () => {
  let service: BookmarksService;
  let state: InMemoryDbState;

  beforeEach(async () => {
    let idSeq = 0;
    jest.mocked(createId).mockImplementation(() => `cuid-${++idSeq}`);

    const setup = createInMemoryAdapters(new Date('2026-01-01T00:00:00.000Z'));
    state = setup.state;

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(createBookmarksPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [BookmarksService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<BookmarksService>(BookmarksService);
  });

  function seedProject(id: string, organizationId: string): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.projects.set(id, {
      id,
      name: `Project ${id}`,
      authorId: 'u1',
      organizationId,
      position: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  function seedMember(
    organizationId: string,
    userId: string,
    role: string,
  ): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.members.set(`${organizationId}:${userId}`, {
      id: 'm1',
      organizationId,
      userId,
      role,
      email: `${userId}@test.local`,
      createdAt: now,
    });
  }

  function seedDocument(
    id: string,
    projectId: string,
    isPublic: boolean,
  ): void {
    const now = new Date('2026-01-01T00:00:00.000Z');
    state.documents.set(id, {
      id,
      sid: state.nextSid++,
      name: `Doc ${id}`,
      authorId: 'u1',
      projectId,
      folderId: null,
      isPublic,
      shareToken: null,
      version: 1,
      updatedBy: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('toggleBookmark', () => {
    it('should delete bookmark if it exists', async () => {
      state.bookmarks.set('b1', {
        id: 'b1',
        userId: 'u1',
        documentId: 'd1',
        projectId: 'p1',
        createdAt: new Date(),
      });

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: false });
      expect(state.bookmarks.has('b1')).toBe(false);
    });

    it('should create bookmark if it does not exist on a public document', async () => {
      seedDocument('d1', 'p1', true);

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: true });
      const created = Array.from(state.bookmarks.values());
      expect(created).toHaveLength(1);
      expect(created[0]).toMatchObject({
        userId: 'u1',
        documentId: 'd1',
        projectId: 'p1',
      });
    });

    it('should create bookmark on a private document for workspace member', async () => {
      seedProject('p1', 'org1');
      seedMember('org1', 'u1', 'member');
      seedDocument('d1', 'p1', false);

      const result = await service.toggleBookmark('u1', 'd1');
      expect(result).toEqual({ bookmarked: true });
    });

    it('should throw NotFoundException if document does not exist', async () => {
      await expect(service.toggleBookmark('u1', 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw UNAUTHORIZED GraphQLError if document is private and user is not member', async () => {
      seedProject('p1', 'org1');
      seedDocument('d1', 'p1', false);

      await expect(service.toggleBookmark('u1', 'd1')).rejects.toThrow(
        GraphQLError,
      );
    });
  });

  describe('myBookmarks', () => {
    it('should return bookmarks for a user and optionally filter by project', async () => {
      seedDocument('d1', 'p1', true);
      seedDocument('d2', 'p2', true);
      await service.toggleBookmark('u1', 'd1');
      await service.toggleBookmark('u1', 'd2');

      const all = await service.myBookmarks('u1');
      expect(all).toHaveLength(2);

      const filtered = await service.myBookmarks('u1', 'p1');
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.documentId).toBe('d1');
    });
  });

  describe('isBookmarked', () => {
    it('should return true if bookmark exists', async () => {
      seedDocument('d1', 'p1', true);
      await service.toggleBookmark('u1', 'd1');

      await expect(service.isBookmarked('u1', 'd1')).resolves.toBe(true);
    });

    it('should return false if bookmark does not exist', async () => {
      await expect(service.isBookmarked('u1', 'd1')).resolves.toBe(false);
    });
  });
});
