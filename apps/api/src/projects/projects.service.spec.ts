import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsService } from './projects.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it } from '@jest/globals';

import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let mockPrisma8: any;

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('project', () => {
    it('should return a project by unique input, ignoring deleted by default', async () => {
      const project = { id: '1', name: 'Proj 1', deletedAt: null };
      mockPrisma8.orm.public.Project.first.mockResolvedValue(project);

      const result = await service.project({ id: '1' });
      expect(result).toEqual(project);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Project.first).toHaveBeenCalled();
    });

    it('should return a soft-deleted project when includeDeleted is true', async () => {
      const project = { id: '2', name: 'Proj 2', deletedAt: new Date() };
      mockPrisma8.orm.public.Project.first.mockResolvedValue(project);

      const result = await service.project({ id: '2' }, true);
      expect(result).toEqual(project);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Project.first).toHaveBeenCalled();
    });
  });

  describe('projects', () => {
    it('should return an array of projects, omitting deleted by default', async () => {
      const projects = [{ id: '1', name: 'Proj 1' }];
      mockPrisma8.orm.public.Project.all.mockResolvedValue(projects);

      const result = await service.projects({ skip: 0, take: 10 });
      expect(result).toEqual(projects);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Project.offset).toHaveBeenCalledWith(0);
      expect(mockPrisma8.orm.public.Project.limit).toHaveBeenCalledWith(10);
      expect(mockPrisma8.orm.public.Project.all).toHaveBeenCalled();
    });
  });

  describe('createProject', () => {
    it('should create a new project', async () => {
      const data = { name: 'New Proj', organizationId: 'org1', authorId: 'u1' };
      const project = { id: '1', ...data };
      mockPrisma8.orm.public.Project.create.mockResolvedValue(project);

      const result = await service.createProject(data);
      expect(result).toEqual(project);
      expect(mockPrisma8.orm.public.Project.create).toHaveBeenCalledWith(data);
    });
  });

  describe('updateProject', () => {
    it('should update a project', async () => {
      const updateData = { name: 'Updated Proj' };
      const project = { id: '1', name: 'Updated Proj' };
      mockPrisma8.orm.public.Project.updateFirst.mockResolvedValue(project);

      const result = await service.updateProject({
        where: { id: '1' },
        data: updateData,
      });
      expect(result).toEqual(project);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalledWith({ id: '1' });
      expect(mockPrisma8.orm.public.Project.updateFirst).toHaveBeenCalledWith(updateData);
    });
  });

  describe('deleteProject', () => {
    it('should soft delete a project', async () => {
      const project = { id: '1', deletedAt: new Date() };
      mockPrisma8.orm.public.Project.updateFirst.mockResolvedValue(project);

      const result = await service.deleteProject({ id: '1' });
      expect(result).toEqual(project);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalledWith({ id: '1' });
      expect(mockPrisma8.orm.public.Project.updateFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          deletedAt: expect.any(Date),
        }),
      );
    });
  });

  describe('restoreProject', () => {
    it('should restore a soft-deleted project', async () => {
      const project = { id: '1', deletedAt: null };
      mockPrisma8.orm.public.Project.updateFirst.mockResolvedValue(project);

      const result = await service.restoreProject({ id: '1' });
      expect(result).toEqual(project);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalledWith({ id: '1' });
      expect(mockPrisma8.orm.public.Project.updateFirst).toHaveBeenCalledWith({
        deletedAt: null,
      });
    });
  });

  describe('deletedProjects', () => {
    it('should return recently soft-deleted projects', async () => {
      const projects = [{ id: '1', deletedAt: new Date() }];
      mockPrisma8.orm.public.Project.all.mockResolvedValue(projects);

      const result = await service.deletedProjects('org1');
      expect(result).toEqual(projects);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Project.include).toHaveBeenCalledWith('author');
      expect(mockPrisma8.orm.public.Project.all).toHaveBeenCalled();
    });
  });

  describe('purgeExpiredProjects', () => {
    it('should permanently delete projects older than 7 days', async () => {
      mockPrisma8.orm.public.Project.deleteAll.mockResolvedValue({ count: 5 });

      const result = await service.purgeExpiredProjects();
      expect(result).toBe(5);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Project.deleteAll).toHaveBeenCalled();
    });
  });

  describe('countDocuments', () => {
    it('should return document count for a project', async () => {
      mockPrisma8.orm.public.Document.aggregate.mockResolvedValue({ count: 10 });

      const result = await service.countDocuments('1');
      expect(result).toBe(10);
      expect(mockPrisma8.orm.public.Document.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Document.aggregate).toHaveBeenCalled();
    });
  });
});
