import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { Project } from './entities/project.entity.js';
import { ProjectsResolver } from './projects.resolver.js';
import { ProjectsService } from './projects.service.js';

const session = {
  user: {
    id: 'u1',
    name: 'Alice',
    email: 'alice@example.com',
    emailVerified: true,
  },
  session: { activeOrganizationId: 'w1' },
} as unknown as UserSession;

const expectedActor = {
  userId: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  emailVerified: true,
  activeOrganizationId: 'w1',
  mode: 'cloud',
  readOnly: false,
};

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

describe('ProjectsResolver', () => {
  let resolver: ProjectsResolver;
  let mockProjectsService: Record<keyof ProjectsService, AsyncMock>;
  let mockDataloaderService: {
    createDocumentCountByProjectIdLoader: jest.Mock;
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockProjectsService = {
      project: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      projects: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      createProject: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      updateProject: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      renameProject: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deleteProject: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      restoreProject: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deletedProjects: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      purgeExpiredProjects:
        jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      countDocuments: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    };

    mockDataloaderService = {
      createDocumentCountByProjectIdLoader: jest.fn(() => ({
        load: jest.fn(),
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsResolver,
        { provide: ProjectsService, useValue: mockProjectsService },
        { provide: DataloaderService, useValue: mockDataloaderService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceAdminGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ProjectsResolver>(ProjectsResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createProject', () => {
    it('should delegate createProject with ActorContext', async () => {
      const input = { name: 'Proj 1', workspaceId: 'w1' };
      const created = {
        id: 'p1',
        name: 'Proj 1',
        authorId: 'u1',
        organizationId: 'w1',
      };
      mockProjectsService.createProject.mockResolvedValue(created);

      const result = await resolver.createProject(input, session);
      expect(result).toEqual(created);
      expect(mockProjectsService.createProject).toHaveBeenCalledWith(
        {
          name: 'Proj 1',
          authorId: 'u1',
          organizationId: 'w1',
        },
        expectedActor,
      );
    });

    it('should forward readOnly flag from request context', async () => {
      mockProjectsService.createProject.mockRejectedValue(
        new ForbiddenException('Read-only actor cannot perform write operations'),
      );

      await expect(
        resolver.createProject(
          { name: 'Proj 1', workspaceId: 'w1' },
          session,
          { req: { apiKeyReadOnly: true } },
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(mockProjectsService.createProject).toHaveBeenCalledWith(
        { name: 'Proj 1', authorId: 'u1', organizationId: 'w1' },
        { ...expectedActor, readOnly: true },
      );
    });
  });

  describe('findMyProjects', () => {
    it('should delegate findMyProjects with ActorContext', async () => {
      const projects = [{ id: 'p1' }];
      mockProjectsService.projects.mockResolvedValue(projects);

      const result = await resolver.findMyProjects('w1', session);
      expect(result).toEqual(projects);
      expect(mockProjectsService.projects).toHaveBeenCalledWith(
        {
          where: { organizationId: 'w1' },
          userId: 'u1',
        },
        expectedActor,
      );
    });
  });

  describe('findOne', () => {
    it('should delegate findOne with includeDeleted=false and ActorContext', async () => {
      const project = { id: 'p1', organizationId: 'w1' };
      mockProjectsService.project.mockResolvedValue(project);

      const result = await resolver.findOne('p1', session);
      expect(result).toEqual(project);
      expect(mockProjectsService.project).toHaveBeenCalledWith(
        { id: 'p1' },
        false,
        expectedActor,
      );
    });

    it('should propagate unauthorized error from service', async () => {
      mockProjectsService.project.mockRejectedValue(
        new GraphQLError('Unauthorized: You are not a member of this workspace', {
          extensions: { code: 'UNAUTHORIZED' },
        }),
      );

      await expect(resolver.findOne('p1', session)).rejects.toThrow(
        'Unauthorized: You are not a member of this workspace',
      );
    });

    it('should propagate not found error from service', async () => {
      mockProjectsService.project.mockRejectedValue(
        new NotFoundException('Project not found'),
      );

      await expect(resolver.findOne('p1', session)).rejects.toThrow(
        'Project not found',
      );
    });
  });

  describe('updateProject / renameProject', () => {
    it('should delegate updateProject with ActorContext', async () => {
      const updated = { id: 'p1', name: 'New Name' };
      mockProjectsService.updateProject.mockResolvedValue(updated);

      const result = await resolver.updateProject(
        { id: 'p1', name: 'New Name' },
        session,
      );
      expect(result).toEqual(updated);
      expect(mockProjectsService.updateProject).toHaveBeenCalledWith(
        { where: { id: 'p1' }, data: { name: 'New Name' } },
        expectedActor,
      );
    });

    it('should delegate renameProject with ActorContext', async () => {
      const renamed = { id: 'p1', name: 'Renamed' };
      mockProjectsService.renameProject.mockResolvedValue(renamed);

      const result = await resolver.renameProject(
        { id: 'p1', name: 'Renamed' },
        session,
      );
      expect(result).toEqual(renamed);
      expect(mockProjectsService.renameProject).toHaveBeenCalledWith(
        { id: 'p1', name: 'Renamed' },
        expectedActor,
      );
    });
  });

  describe('removeProject / restoreProject / deletedProjects', () => {
    it('should delegate removeProject with ActorContext', async () => {
      const deleted = { id: 'p1', deletedAt: new Date() };
      mockProjectsService.deleteProject.mockResolvedValue(deleted);

      const result = await resolver.removeProject('p1', session);
      expect(result).toEqual(deleted);
      expect(mockProjectsService.deleteProject).toHaveBeenCalledWith(
        { id: 'p1' },
        expectedActor,
      );
    });

    it('should delegate restoreProject with ActorContext', async () => {
      const restored = { id: 'p1', deletedAt: null };
      mockProjectsService.restoreProject.mockResolvedValue(restored);

      const result = await resolver.restoreProject('p1', session);
      expect(result).toEqual(restored);
      expect(mockProjectsService.restoreProject).toHaveBeenCalledWith(
        { id: 'p1' },
        expectedActor,
      );
    });

    it('should delegate deletedProjects with ActorContext', async () => {
      const deleted = [{ id: 'p1', deletedAt: new Date() }];
      mockProjectsService.deletedProjects.mockResolvedValue(deleted);

      const result = await resolver.deletedProjects('w1', session);
      expect(result).toEqual(deleted);
      expect(mockProjectsService.deletedProjects).toHaveBeenCalledWith(
        'w1',
        expectedActor,
      );
    });
  });

  describe('documentCount', () => {
    it('should return the number of documents using DataLoader', async () => {
      const mockLoad = jest.fn().mockResolvedValue(5 as never);
      mockDataloaderService.createDocumentCountByProjectIdLoader.mockReturnValue(
        { load: mockLoad },
      );

      resolver = new ProjectsResolver(
        mockProjectsService as unknown as ProjectsService,
        mockDataloaderService as unknown as DataloaderService,
      );

      const result = await resolver.documentCount({
        id: 'p1',
      } as unknown as Project);
      expect(result).toBe(5);
      expect(mockLoad).toHaveBeenCalledWith('p1');
    });
  });
});
