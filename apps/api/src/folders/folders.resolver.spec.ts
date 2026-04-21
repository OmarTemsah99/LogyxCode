import { Test, TestingModule } from '@nestjs/testing';
import { FoldersResolver } from './folders.resolver.js';
import { FoldersService } from './folders.service.js';
import { PrismaService } from '../prisma.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
} from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('FoldersResolver', () => {
  let resolver: FoldersResolver;
  let service: FoldersService;
  let prisma: PrismaService;

  const mockFoldersService = {
    createFolder: jest.fn(),
    folders: jest.fn(),
    folder: jest.fn(),
    updateFolder: jest.fn(),
    deleteFolder: jest.fn(),
    restoreFolder: jest.fn(),
    deletedFolders: jest.fn(),
    purgeExpiredFolders: jest.fn(),
    isFolderDescendant: jest.fn(),
  };

  const mockPrisma = {
    project: { findUnique: jest.fn() },
    member: { findFirst: jest.fn() },
    folder: { findUnique: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FoldersResolver,
        { provide: FoldersService, useValue: mockFoldersService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<FoldersResolver>(FoldersResolver);
    service = module.get<FoldersService>(FoldersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createFolder', () => {
    it('should create a folder', async () => {
      const input = { name: 'Folder 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };
      const created = { id: 'f1', ...input, authorId: 'u1' };
      (service.createFolder as any).mockResolvedValue(created);

      const result = await resolver.createFolder(input as any, session as any);
      expect(result).toEqual(created);
      expect(service.createFolder).toHaveBeenCalledWith({
        ...input,
        authorId: 'u1',
      });
    });
  });

  describe('findMyFolders', () => {
    it('should return folders if user is member of project workspace', async () => {
      const session = { user: { id: 'u1' } };
      const folders = [{ id: 'f1' }];
      (prisma.project.findUnique as any).mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });
      (service.folders as any).mockResolvedValue(folders);

      const result = await resolver.findMyFolders('p1', session as any);
      expect(result).toEqual(folders);
      expect(service.folders).toHaveBeenCalledWith({
        where: { projectId: 'p1' },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should throw an error if project is not found', async () => {
      (prisma.project.findUnique as any).mockResolvedValue(null);
      await expect(
        resolver.findMyFolders('p1', { user: { id: 'u1' } } as any),
      ).rejects.toThrow('Project not found');
    });

    it('should throw an error if user is not a member', async () => {
      (prisma.project.findUnique as any).mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      (prisma.member.findFirst as any).mockResolvedValue(null);
      await expect(
        resolver.findMyFolders('p1', { user: { id: 'u1' } } as any),
      ).rejects.toThrow('Unauthorized access');
    });
  });

  describe('restoreFolder', () => {
    it('should restore folder if user is admin', async () => {
      const session = { user: { id: 'u1' } };
      const folder = { id: 'f1', project: { organizationId: 'o1' } };
      const member = { role: 'admin' };

      (prisma.folder.findUnique as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(member);
      (service.restoreFolder as any).mockResolvedValue({ id: 'f1' });

      const result = await resolver.restoreFolder('f1', session as any);
      expect(result).toEqual({ id: 'f1' });
      expect(service.restoreFolder).toHaveBeenCalledWith({ id: 'f1' });
    });

    it('should restore folder if user is owner', async () => {
      const session = { user: { id: 'u1' } };
      const folder = { id: 'f1', project: { organizationId: 'o1' } };
      const member = { role: 'owner' };

      (prisma.folder.findUnique as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(member);
      (service.restoreFolder as any).mockResolvedValue({ id: 'f1' });

      const result = await resolver.restoreFolder('f1', session as any);
      expect(result).toEqual({ id: 'f1' });
    });

    it('should throw error if user is just a member', async () => {
      const session = { user: { id: 'u1' } };
      const folder = { id: 'f1', project: { organizationId: 'o1' } };
      const member = { role: 'member' };

      (prisma.folder.findUnique as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(member);

      await expect(
        resolver.restoreFolder('f1', session as any),
      ).rejects.toThrow('Only admins can restore folders');
    });

    it('should throw error if folder not found', async () => {
      (prisma.folder.findUnique as any).mockResolvedValue(null);
      await expect(
        resolver.restoreFolder('f1', { user: { id: 'u1' } } as any),
      ).rejects.toThrow('Folder not found');
    });
  });

  describe('moveFolder', () => {
    it('should move folder if user is author and parent is valid', async () => {
      const session = { user: { id: 'u1' } };
      (service.folder as any).mockResolvedValue({ id: 'f1', authorId: 'u1' });
      (service.isFolderDescendant as any).mockResolvedValue(false);
      const updated = { id: 'f1', parentId: 'f2' };
      (service.updateFolder as any).mockResolvedValue(updated);

      const result = await resolver.moveFolder('f1', 'f2', session as any);
      expect(result).toEqual(updated);
      expect(service.updateFolder).toHaveBeenCalledWith({
        where: { id: 'f1' },
        data: { parentId: 'f2' },
      });
    });

    it('should throw error if attempting to move folder into itself', async () => {
      const session = { user: { id: 'u1' } };
      (service.folder as any).mockResolvedValue({ id: 'f1', authorId: 'u1' });

      await expect(
        resolver.moveFolder('f1', 'f1', session as any),
      ).rejects.toThrow('Cannot move folder into itself');
    });

    it('should throw error if attempting to move folder into a descendant', async () => {
      const session = { user: { id: 'u1' } };
      (service.folder as any).mockResolvedValue({ id: 'f1', authorId: 'u1' });
      (service.isFolderDescendant as any).mockResolvedValue(true);

      await expect(
        resolver.moveFolder('f1', 'f2', session as any),
      ).rejects.toThrow('Cannot move folder into itself');
    });
  });
});
