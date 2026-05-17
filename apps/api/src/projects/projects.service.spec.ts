import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsService } from './projects.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let prisma: PrismaService;

  const mockPrisma = createPrismaMock();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('project', () => {
    it('should return a project by unique input, ignoring deleted by default', async () => {
      const project = { id: '1', name: 'Proj 1', deletedAt: null };
      (prisma.project.findFirst as any).mockResolvedValue(project);

      const result = await service.project({ id: '1' });
      expect(result).toEqual(project);
      expect(prisma.project.findFirst).toHaveBeenCalledWith({
        where: { id: '1', deletedAt: null },
      });
    });

    it('should return a soft-deleted project when includeDeleted is true', async () => {
      const project = { id: '2', name: 'Proj 2', deletedAt: new Date() };
      (prisma.project.findFirst as any).mockResolvedValue(project);

      const result = await service.project({ id: '2' }, true);
      expect(result).toEqual(project);
      expect(prisma.project.findFirst).toHaveBeenCalledWith({
        where: { id: '2' },
      });
    });
  });

  describe('projects', () => {
    it('should return an array of projects, omitting deleted by default', async () => {
      const projects = [{ id: '1', name: 'Proj 1' }];
      (prisma.project.findMany as any).mockResolvedValue(projects);

      const result = await service.projects({ skip: 0, take: 10 });
      expect(result).toEqual(projects);
      expect(prisma.project.findMany).toHaveBeenCalledWith({
        skip: 0,
        take: 10,
        cursor: undefined,
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('createProject', () => {
    it('should create a new project', async () => {
      const data = { name: 'New Proj', organizationId: 'org1', authorId: 'u1' };
      const project = { id: '1', ...data };
      (prisma.project.create as any).mockResolvedValue(project);

      const result = await service.createProject(data);
      expect(result).toEqual(project);
      expect(prisma.project.create).toHaveBeenCalledWith({ data });
    });
  });

  describe('updateProject', () => {
    it('should update a project', async () => {
      const updateData = { name: 'Updated Proj' };
      const project = { id: '1', name: 'Updated Proj' };
      (prisma.project.update as any).mockResolvedValue(project);

      const result = await service.updateProject({
        where: { id: '1' },
        data: updateData,
      });
      expect(result).toEqual(project);
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: updateData,
      });
    });
  });

  describe('deleteProject', () => {
    it('should soft delete a project', async () => {
      const project = { id: '1', deletedAt: new Date() };
      (prisma.project.update as any).mockResolvedValue(project);

      const result = await service.deleteProject({ id: '1' });
      expect(result).toEqual(project);
      expect(prisma.project.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: '1' },
          data: { deletedAt: expect.any(Date) },
        }),
      );
    });
  });

  describe('restoreProject', () => {
    it('should restore a soft-deleted project', async () => {
      const project = { id: '1', deletedAt: null };
      (prisma.project.update as any).mockResolvedValue(project);

      const result = await service.restoreProject({ id: '1' });
      expect(result).toEqual(project);
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { deletedAt: null },
      });
    });
  });

  describe('deletedProjects', () => {
    it('should return recently soft-deleted projects', async () => {
      const projects = [{ id: '1', deletedAt: new Date() }];
      (prisma.project.findMany as any).mockResolvedValue(projects);

      const result = await service.deletedProjects('org1');
      expect(result).toEqual(projects);
      expect(prisma.project.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: 'org1',
          deletedAt: { not: null, gte: expect.any(Date) },
        },
        orderBy: { deletedAt: 'desc' },
        select: {
          id: true,
          name: true,
          authorId: true,
          organizationId: true,
          createdAt: true,
          updatedAt: true,
          deletedAt: true,
          position: true,
          author: {
            select: { id: true, name: true, email: true, image: true, emailVerified: true, createdAt: true, updatedAt: true },
          },
        },
      });
    });
  });

  describe('purgeExpiredProjects', () => {
    it('should permanently delete projects older than 7 days', async () => {
      (prisma.project.deleteMany as any).mockResolvedValue({ count: 5 });

      const result = await service.purgeExpiredProjects();
      expect(result).toBe(5);
      expect(prisma.project.deleteMany).toHaveBeenCalledWith({
        where: {
          deletedAt: { lte: expect.any(Date) },
        },
      });
    });
  });

  describe('countDocuments', () => {
    it('should return document count for a project', async () => {
      (prisma.document.count as any).mockResolvedValue(10);

      const result = await service.countDocuments('1');
      expect(result).toBe(10);
      expect(prisma.document.count).toHaveBeenCalledWith({
        where: { projectId: '1', deletedAt: null },
      });
    });
  });
});
