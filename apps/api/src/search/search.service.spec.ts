import { Test, TestingModule } from '@nestjs/testing';
import { SearchService } from './search.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';
import { GraphQLError } from 'graphql';

describe('SearchService', () => {
  let service: SearchService;
  let mockPrisma8: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getUserOrgIds', () => {
    it('should return array of organization ids for user', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
        { organizationId: 'org2' },
      ]);

      const result = await service.getUserOrgIds('u1');
      expect(result).toEqual(['org1', 'org2']);
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        userId: 'u1',
      });
      expect(mockPrisma8.orm.public.Member.all).toHaveBeenCalled();
    });
  });

  describe('searchWorkspace', () => {
    it('should throw GraphQLError when workspaceId is not in user orgs', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);

      await expect(
        service.searchWorkspace('u1', 'test', 'org2'),
      ).rejects.toThrow(GraphQLError);
    });

    it('should return empty array if user has no organizations', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([]);

      const result = await service.searchWorkspace('u1', 'test');
      expect(result).toEqual([]);
    });

    it('should return search results across projects, folders, documents, tickets, and fokeras', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);

      const now = new Date();
      mockPrisma8.orm.public.Project.all.mockResolvedValue([
        {
          id: 'p1',
          name: 'Project Test',
          organizationId: 'org1',
          updatedAt: now,
        },
      ]);
      mockPrisma8.orm.public.Folder.all.mockResolvedValue([
        {
          id: 'f1',
          name: 'Folder Test',
          projectId: 'p1',
          project: { organizationId: 'org1' },
          updatedAt: now,
        },
      ]);
      mockPrisma8.orm.public.Document.all.mockResolvedValue([
        {
          id: 'd1',
          name: 'Doc Test',
          rawContent: 'Some test content',
          projectId: 'p1',
          project: { organizationId: 'org1' },
          updatedAt: now,
        },
      ]);
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue([
        {
          id: 't1',
          title: 'Ticket Test',
          status: 'TODO',
          priority: 'HIGH',
          projectId: 'p1',
          project: { organizationId: 'org1' },
          updatedAt: now,
        },
      ]);
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue([
        {
          id: 'fok1',
          name: 'Fokera Test',
          thoughtsBoard: { projectId: 'p1' },
          updatedAt: now,
        },
      ]);

      const results = await service.searchWorkspace('u1', 'Test', 'org1');
      expect(results.length).toBe(5);
      expect(results.map((r) => r.type)).toEqual(
        expect.arrayContaining([
          'project',
          'folder',
          'document',
          'ticket',
          'fokera',
        ]),
      );
    });

    it('should filter search by type', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);
      const now = new Date();
      mockPrisma8.orm.public.Project.all.mockResolvedValue([
        {
          id: 'p1',
          name: 'Project Alpha',
          organizationId: 'org1',
          updatedAt: now,
        },
      ]);

      const results = await service.searchWorkspace(
        'u1',
        'Alpha',
        'org1',
        'project',
      );
      expect(results.length).toBe(1);
      expect(results[0].type).toBe('project');
      expect(results[0].title).toBe('Project Alpha');
    });
  });

  describe('resolveResource', () => {
    it('should resolve workspace by id and slug', async () => {
      const orgId = 'c0123456789012345678901234';
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: orgId },
      ]);
      mockPrisma8.orm.public.Organization.first.mockResolvedValue({
        id: orgId,
        name: 'My Org',
      });

      const resById = await service.resolveResource(
        'u1',
        orgId,
        'workspace',
      );
      expect(resById).toEqual({ id: orgId, name: 'My Org' });

      const resBySlug = await service.resolveResource(
        'u1',
        'my-org',
        'workspace',
      );
      expect(resBySlug).toEqual({ id: orgId, name: 'My Org' });
    });

    it('should resolve project by name', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        id: 'p1',
        name: 'Project 1',
      });

      const res = await service.resolveResource('u1', 'Project', 'project');
      expect(res).toEqual({ id: 'p1', name: 'Project 1' });
    });

    it('should resolve document by hint', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);
      mockPrisma8.orm.public.Document.all.mockResolvedValue([
        {
          id: 'd1',
          name: 'Design Doc',
          projectId: 'p1',
          project: { organizationId: 'org1' },
        },
      ]);

      const res = await service.resolveResource('u1', 'Design', 'document');
      expect(res).toEqual({ id: 'd1', name: 'Design Doc' });
    });

    it('should resolve ticket by hint', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue([
        {
          id: 't1',
          title: 'Fix Bug',
          projectId: 'p1',
          project: { organizationId: 'org1' },
        },
      ]);

      const res = await service.resolveResource('u1', 'Bug', 'ticket');
      expect(res).toEqual({ id: 't1', name: 'Fix Bug' });
    });

    it('should resolve folder by hint', async () => {
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);
      mockPrisma8.orm.public.Folder.all.mockResolvedValue([
        {
          id: 'f1',
          name: 'Specs Folder',
          projectId: 'p1',
          project: { organizationId: 'org1' },
        },
      ]);

      const res = await service.resolveResource('u1', 'Specs', 'folder');
      expect(res).toEqual({ id: 'f1', name: 'Specs Folder' });
    });
  });

  describe('buildWorkspaceContext', () => {
    it('should build context with active workspace, recent items, and pinned bookmarks', async () => {
      const now = new Date();
      mockPrisma8.orm.public.Session.first.mockResolvedValue({
        activeOrganizationId: 'org1',
      });
      mockPrisma8.orm.public.Organization.first.mockResolvedValue({
        id: 'org1',
        name: 'Workspace 1',
        slug: 'workspace-1',
      });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([
        { organizationId: 'org1' },
      ]);
      mockPrisma8.orm.public.Document.all.mockResolvedValue([
        {
          id: 'd1',
          name: 'Recent Doc',
          updatedAt: now,
          project: { organizationId: 'org1' },
        },
      ]);
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue([
        {
          id: 't1',
          title: 'Recent Ticket',
          updatedAt: now,
          project: { organizationId: 'org1' },
        },
      ]);
      mockPrisma8.orm.public.Bookmark.all.mockResolvedValue([
        {
          id: 'b1',
          document: { id: 'd1', name: 'Recent Doc', deletedAt: null },
        },
      ]);

      const ctx = await service.buildWorkspaceContext('u1');
      expect(ctx.active_workspace).toEqual({
        id: 'org1',
        name: 'Workspace 1',
        slug: 'workspace-1',
      });
      expect(ctx.recent.length).toBe(2);
      expect(ctx.pinned).toEqual([
        { id: 'd1', type: 'document', title: 'Recent Doc' },
      ]);
    });
  });
});
