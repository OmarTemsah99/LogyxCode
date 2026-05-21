import { Test, TestingModule } from '@nestjs/testing';
import { FoldersResolver } from './folders.resolver.js';
import { FoldersService } from './folders.service.js';
import { PrismaService } from '../prisma.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CreateFolderInput } from './dto/create-folder.input.js';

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
    isFolderDescendant: jest.fn(),
  };

  const mockPrisma = {
    project: { findUnique: jest.fn() },
    member: { findFirst: jest.fn() },
    folder: { findUnique: jest.fn(), findFirst: jest.fn() },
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
    it('should create a folder if user is a member of the project workspace', async () => {
      const input = { name: 'Folder 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };
      const created = { id: 'f1', ...input, authorId: 'u1' };

      (prisma.project.findUnique as any).mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });
      (service.createFolder as any).mockResolvedValue(created);

      const result = await resolver.createFolder(
        input as CreateFolderInput,
        session as UserSession,
      );
      expect(result).toEqual(created);
      expect(prisma.project.findUnique).toHaveBeenCalledWith({
        where: { id: 'p1' },
      });
      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: { organizationId: 'o1', userId: 'u1' },
      });
      expect(service.createFolder).toHaveBeenCalledWith({
        ...input,
        authorId: 'u1',
      });
    });

    it('should throw an error if the project is not found', async () => {
      const input = { name: 'Folder 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };

      (prisma.project.findUnique as any).mockResolvedValue(null);

      await expect(
        resolver.createFolder(
          input as CreateFolderInput,
          session as UserSession,
        ),
      ).rejects.toThrow('Project not found');
    });

    it('should throw an error if user is not a member of the workspace', async () => {
      const input = { name: 'Folder 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };

      (prisma.project.findUnique as any).mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      (prisma.member.findFirst as any).mockResolvedValue(null);

      await expect(
        resolver.createFolder(
          input as CreateFolderInput,
          session as UserSession,
        ),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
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

      const result = await resolver.findMyFolders('p1', session as UserSession);
      expect(result).toEqual(folders);
      expect(service.folders).toHaveBeenCalledWith({
        where: { projectId: 'p1' },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should throw an error if project is not found', async () => {
      (prisma.project.findUnique as any).mockResolvedValue(null);
      await expect(
        resolver.findMyFolders('p1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Project not found');
    });

    it('should throw an error if user is not a member', async () => {
      (prisma.project.findUnique as any).mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      (prisma.member.findFirst as any).mockResolvedValue(null);
      await expect(
        resolver.findMyFolders('p1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Unauthorized access');
    });
  });

  describe('findOne', () => {
    it('should return a folder if user is member of project workspace', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });

      const result = await resolver.findOne('f1', session as UserSession);
      expect(result).toEqual(folder);
      expect(prisma.folder.findFirst).toHaveBeenCalledWith({
        where: { id: 'f1', deletedAt: null },
        include: { project: { select: { organizationId: true } } },
      });
      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: { organizationId: 'o1', userId: 'u1' },
      });
    });

    it('should throw an error if folder is not found', async () => {
      (prisma.folder.findFirst as any).mockResolvedValue(null);
      await expect(
        resolver.findOne('f1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Folder not found');
    });

    it('should throw an error if user is not a member', async () => {
      const folder = {
        id: 'f1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(null);

      await expect(
        resolver.findOne('f1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
    });
  });

  describe('updateFolder', () => {
    it('should update the folder if user is active member and author', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      const updated = { id: 'f1', name: 'New Folder Name' };
      (service.updateFolder as any).mockResolvedValue(updated);

      const result = await resolver.updateFolder(
        { id: 'f1', name: 'New Folder Name' },
        session as UserSession,
      );
      expect(result).toEqual(updated);
      expect(service.updateFolder).toHaveBeenCalledWith({
        where: { id: 'f1' },
        data: { id: 'f1', name: 'New Folder Name' },
      });
    });

    it('should update the folder if user is active admin even if not author', async () => {
      const session = { user: { id: 'u2' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'admin',
      });
      const updated = { id: 'f1', name: 'New Folder Name' };
      (service.updateFolder as any).mockResolvedValue(updated);

      const result = await resolver.updateFolder(
        { id: 'f1', name: 'New Folder Name' },
        session as UserSession,
      );
      expect(result).toEqual(updated);
    });

    it('should throw error if folder not found', async () => {
      (prisma.folder.findFirst as any).mockResolvedValue(null);
      await expect(
        resolver.updateFolder({ id: 'f1', name: 'New' }, {
          user: { id: 'u1' },
        } as UserSession),
      ).rejects.toThrow('Folder not found');
    });

    it('should throw error if user is not a member (offboarded)', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(null);

      await expect(
        resolver.updateFolder(
          { id: 'f1', name: 'New' },
          session as UserSession,
        ),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
    });

    it('should throw error if user is member but not author and not admin/owner', async () => {
      const session = { user: { id: 'u2' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });

      await expect(
        resolver.updateFolder(
          { id: 'f1', name: 'New' },
          session as UserSession,
        ),
      ).rejects.toThrow('Unauthorized: You can only update your own folders');
    });
  });

  describe('renameFolder', () => {
    it('should rename folder if user is active creator', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      const updated = { id: 'f1', name: 'Renamed' };
      (service.updateFolder as any).mockResolvedValue(updated);

      const result = await resolver.renameFolder(
        { id: 'f1', name: 'Renamed' },
        session as UserSession,
      );
      expect(result).toEqual(updated);
    });

    it('should throw error if user is active member but not author and not admin', async () => {
      const session = { user: { id: 'u2' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });

      await expect(
        resolver.renameFolder(
          { id: 'f1', name: 'Renamed' },
          session as UserSession,
        ),
      ).rejects.toThrow('Unauthorized');
    });
  });

  describe('removeFolder', () => {
    it('should remove folder if user is active creator', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      (service.deleteFolder as any).mockResolvedValue({ id: 'f1' });

      const result = await resolver.removeFolder('f1', session as UserSession);
      expect(result).toEqual({ id: 'f1' });
    });

    it('should throw error if user is not member of workspace', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(null);

      await expect(
        resolver.removeFolder('f1', session as UserSession),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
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

      const result = await resolver.restoreFolder('f1', session as UserSession);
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

      const result = await resolver.restoreFolder('f1', session as UserSession);
      expect(result).toEqual({ id: 'f1' });
    });

    it('should throw error if user is just a member', async () => {
      const session = { user: { id: 'u1' } };
      const folder = { id: 'f1', project: { organizationId: 'o1' } };
      const member = { role: 'member' };

      (prisma.folder.findUnique as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue(member);

      await expect(
        resolver.restoreFolder('f1', session as UserSession),
      ).rejects.toThrow('Only admins can restore folders');
    });

    it('should throw error if folder not found', async () => {
      (prisma.folder.findUnique as any).mockResolvedValue(null);
      await expect(
        resolver.restoreFolder('f1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Folder not found');
    });
  });

  describe('moveFolder', () => {
    it('should move folder if user is active author and parent is valid', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      (service.isFolderDescendant as any).mockResolvedValue(false);
      const updated = { id: 'f1', parentId: 'f2' };
      (service.updateFolder as any).mockResolvedValue(updated);

      const result = await resolver.moveFolder(
        'f1',
        'f2',
        session as UserSession,
      );
      expect(result).toEqual(updated);
      expect(service.updateFolder).toHaveBeenCalledWith({
        where: { id: 'f1' },
        data: { parentId: 'f2' },
      });
    });

    it('should throw error if attempting to move folder into itself', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });

      await expect(
        resolver.moveFolder('f1', 'f1', session as UserSession),
      ).rejects.toThrow('Cannot move folder into itself');
    });

    it('should throw error if attempting to move folder into a descendant', async () => {
      const session = { user: { id: 'u1' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);
      (prisma.member.findFirst as any).mockResolvedValue({
        id: 'm1',
        role: 'member',
      });
      (service.isFolderDescendant as any).mockResolvedValue(true);

      await expect(
        resolver.moveFolder('f1', 'f2', session as UserSession),
      ).rejects.toThrow('Cannot move folder into itself');
    });
  });
});
