import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsResolver } from './projects.resolver.js';
import { ProjectsService } from './projects.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
} from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Prisma8Service } from '../prisma8.service.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { Project } from './entities/project.entity.js';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('ProjectsResolver', () => {
  let resolver: ProjectsResolver;
  let service: ProjectsService;
  let dataloaderService: DataloaderService;
  let mockPrisma8: any;

  const mockProjectsService = {
    createProject: jest.fn(),
    projects: jest.fn(),
    project: jest.fn(),
    updateProject: jest.fn(),
    deleteProject: jest.fn(),
    restoreProject: jest.fn(),
    deletedProjects: jest.fn(),
    countDocuments: jest.fn(),
  };

  const mockDataloaderService = {
    createDocumentCountByProjectIdLoader: jest.fn(() => ({
      load: jest.fn(),
    })),
  };

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();
    mockPrisma8.orm.public.Project.aggregate.mockResolvedValue({ count: 0 });
    mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsResolver,
        { provide: ProjectsService, useValue: mockProjectsService },
        { provide: DataloaderService, useValue: mockDataloaderService },
        {
          provide: Prisma8Service,
          useValue: mockPrisma8,
        },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ProjectsResolver>(ProjectsResolver);
    service = module.get<ProjectsService>(ProjectsService);
    dataloaderService = module.get<DataloaderService>(DataloaderService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createProject', () => {
    it('should create a project', async () => {
      const input = { name: 'Proj 1', workspaceId: 'w1' };
      const session = { user: { id: 'u1' } };
      const created = {
        id: 'p1',
        name: 'Proj 1',
        authorId: 'u1',
        organizationId: 'w1',
      };
      (service.createProject as any).mockResolvedValue(created);

      const result = await resolver.createProject(
        input,
        session as unknown as UserSession,
      );
      expect(result).toEqual(created);
      expect(service.createProject).toHaveBeenCalledWith({
        name: 'Proj 1',
        authorId: 'u1',
        organizationId: 'w1',
      });
    });
  });

  describe('findMyProjects', () => {
    it('should return projects for the user in the workspace', async () => {
      const session = { user: { id: 'u1' } };
      const projects = [{ id: 'p1' }];
      (service.projects as any).mockResolvedValue(projects);

      const result = await resolver.findMyProjects(
        'w1',
        session as unknown as UserSession,
      );
      expect(result).toEqual(projects);
      expect(service.projects).toHaveBeenCalledWith({
        where: { organizationId: 'w1' },
        userId: 'u1',
      });
    });
  });

  describe('findOne', () => {
    it('should return a project by id if user is a member of the workspace', async () => {
      const session = { user: { id: 'u1' } };
      const project = { id: 'p1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({ id: 'm1' });

      const result = await resolver.findOne(
        'p1',
        session as unknown as UserSession,
      );
      expect(result).toEqual(project);
      expect(service.project).toHaveBeenCalledWith({ id: 'p1' });
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Member.first).toHaveBeenCalled();
    });

    it('should throw an error if the user is not a member of the workspace', async () => {
      const session = { user: { id: 'u1' } };
      const project = { id: 'p1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue(null);

      await expect(
        resolver.findOne('p1', session as unknown as UserSession),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
    });

    it('should throw an error if project is not found', async () => {
      const session = { user: { id: 'u1' } };
      (service.project as any).mockResolvedValue(null);

      await expect(
        resolver.findOne('p1', session as unknown as UserSession),
      ).rejects.toThrow('Project not found');
    });
  });

  describe('updateProject / renameProject', () => {
    it('should update the project if user is active member and author', async () => {
      const session = { user: { id: 'u1' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      const updated = { id: 'p1', name: 'New Name' };
      (service.updateProject as any).mockResolvedValue(updated);

      const result = await resolver.updateProject(
        { id: 'p1', name: 'New Name' },
        session as unknown as UserSession,
      );
      expect(result).toEqual(updated);
      expect(service.updateProject).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { name: 'New Name' },
      });
    });

    it('should update the project if user is active admin/owner even if not author', async () => {
      const session = { user: { id: 'u2' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({
        id: 'm1',
        role: 'admin',
      });
      const updated = { id: 'p1', name: 'New Name' };
      (service.updateProject as any).mockResolvedValue(updated);

      const result = await resolver.updateProject(
        { id: 'p1', name: 'New Name' },
        session as unknown as UserSession,
      );
      expect(result).toEqual(updated);
    });

    it('should throw an error if user is not a member of the workspace (offboarded)', async () => {
      const session = { user: { id: 'u1' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue(null);

      await expect(
        resolver.updateProject(
          { id: 'p1', name: 'New' },
          session as unknown as UserSession,
        ),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
    });

    it('should throw an error if user is active member but not author and not admin/owner', async () => {
      const session = { user: { id: 'u2' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });

      await expect(
        resolver.updateProject(
          { id: 'p1', name: 'New' },
          session as unknown as UserSession,
        ),
      ).rejects.toThrow('Unauthorized: You can only update your own projects');
    });
  });

  describe('removeProject', () => {
    it('should soft delete the project if user is active member and author', async () => {
      const session = { user: { id: 'u1' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      const deleted = { id: 'p1', deletedAt: new Date() };
      (service.deleteProject as any).mockResolvedValue(deleted);

      const result = await resolver.removeProject(
        'p1',
        session as unknown as UserSession,
      );
      expect(result).toEqual(deleted);
      expect(service.deleteProject).toHaveBeenCalledWith({ id: 'p1' });
    });

    it('should soft delete the project if user is active admin/owner even if not author', async () => {
      const session = { user: { id: 'u2' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({
        id: 'm1',
        role: 'owner',
      });
      const deleted = { id: 'p1', deletedAt: new Date() };
      (service.deleteProject as any).mockResolvedValue(deleted);

      const result = await resolver.removeProject(
        'p1',
        session as unknown as UserSession,
      );
      expect(result).toEqual(deleted);
    });

    it('should throw an error if user is not a member (offboarded)', async () => {
      const session = { user: { id: 'u1' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue(null);

      await expect(
        resolver.removeProject('p1', session as unknown as UserSession),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
    });

    it('should throw an error if user is active member but not author and not admin/owner', async () => {
      const session = { user: { id: 'u2' } };
      const project = { id: 'p1', authorId: 'u1', organizationId: 'w1' };
      (service.project as any).mockResolvedValue(project);
      (mockPrisma8.orm.public.Member.first as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });

      await expect(
        resolver.removeProject('p1', session as unknown as UserSession),
      ).rejects.toThrow('Unauthorized: You can only delete your own projects');
    });
  });

  describe('documentCount', () => {
    it('should return the number of documents in the project', async () => {
      const mockLoad = jest.fn().mockResolvedValue(5 as never);
      (
        dataloaderService.createDocumentCountByProjectIdLoader as jest.Mock
      ).mockReturnValue({
        load: mockLoad,
      });

      // Re-initialize resolver to pick up the updated mock
      resolver = new ProjectsResolver(
        service,
        dataloaderService,
        mockPrisma8 as unknown as Prisma8Service,
      );

      const result = await resolver.documentCount({
        id: 'p1',
      } as unknown as Project);
      expect(result).toBe(5);
      expect(mockLoad).toHaveBeenCalledWith('p1');
    });
  });
});
