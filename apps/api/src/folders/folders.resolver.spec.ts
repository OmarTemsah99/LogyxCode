import { Test, TestingModule } from '@nestjs/testing';
import { FoldersResolver } from './folders.resolver.js';
import { FoldersService } from './folders.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CreateFolderInput } from './dto/create-folder.input.js';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('FoldersResolver', () => {
  let resolver: FoldersResolver;
  let service: FoldersService;
  let mockPrisma8: any;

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

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();
    mockPrisma8.orm.public.Folder.first.mockResolvedValue(null);
    mockPrisma8.orm.public.Member.first.mockResolvedValue(null);
    mockPrisma8.orm.public.Project.first.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FoldersResolver,
        { provide: FoldersService, useValue: mockFoldersService },
        { provide: Prisma8Service, useValue: mockPrisma8 },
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
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createFolder', () => {
    it('should create a folder if user is a member of the project workspace', async () => {
      const input = { name: 'Folder 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };
      const created = { id: 'f1', ...input, authorId: 'u1' };

      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      (service.createFolder as any).mockResolvedValue(created);

      const result = await resolver.createFolder(
        input as CreateFolderInput,
        session as UserSession,
      );
      expect(result).toEqual(created);
      expect(mockPrisma8.orm.public.Project.where).toHaveBeenCalledWith({ id: 'p1' });
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        organizationId: 'o1',
        userId: 'u1',
      });
      expect(service.createFolder).toHaveBeenCalledWith({
        ...input,
        authorId: 'u1',
      });
    });

    it('should throw an error if the project is not found', async () => {
      const input = { name: 'Folder 1', projectId: 'p1' };
      const session = { user: { id: 'u1' } };

      mockPrisma8.orm.public.Project.first.mockResolvedValue(null);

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

      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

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
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      (service.folders as any).mockResolvedValue(folders);

      const result = await resolver.findMyFolders('p1', session as UserSession);
      expect(result).toEqual(folders);
      expect(service.folders).toHaveBeenCalledWith({
        where: { projectId: 'p1' },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should throw an error if project is not found', async () => {
      mockPrisma8.orm.public.Project.first.mockResolvedValue(null);
      await expect(
        resolver.findMyFolders('p1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Project not found');
    });

    it('should throw an error if user is not a member', async () => {
      mockPrisma8.orm.public.Project.first.mockResolvedValue({
        id: 'p1',
        organizationId: 'o1',
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });

      const result = await resolver.findOne('f1', session as UserSession);
      expect(result).toEqual(folder);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalledWith({
        id: 'f1',
        deletedAt: null,
      });
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        organizationId: 'o1',
        userId: 'u1',
      });
    });

    it('should throw an error if folder is not found', async () => {
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(null);
      await expect(
        resolver.findOne('f1', { user: { id: 'u1' } } as UserSession),
      ).rejects.toThrow('Folder not found');
    });

    it('should throw an error if user is not a member', async () => {
      const folder = {
        id: 'f1',
        project: { organizationId: 'o1' },
      };
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(null);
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

      await expect(
        resolver.updateFolder(
          { id: 'f1', name: 'New' },
          session as UserSession,
        ),
      ).rejects.toThrow('Unauthorized: You are not a member of this workspace');
    });

    it('should throw error if user is viewer', async () => {
      const session = { user: { id: 'u2' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'viewer',
      });

      await expect(
        resolver.updateFolder(
          { id: 'f1', name: 'New' },
          session as UserSession,
        ),
      ).rejects.toThrow('Forbidden: Viewers cannot update folders in this workspace');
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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

    it('should throw error if user is viewer', async () => {
      const session = { user: { id: 'u2' } };
      const folder = {
        id: 'f1',
        authorId: 'u1',
        project: { organizationId: 'o1' },
      };
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
        id: 'm1',
        role: 'viewer',
      });

      await expect(
        resolver.renameFolder(
          { id: 'f1', name: 'Renamed' },
          session as UserSession,
        ),
      ).rejects.toThrow('Forbidden: Viewers cannot rename folders in this workspace');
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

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

      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue(member);
      (service.restoreFolder as any).mockResolvedValue({ id: 'f1' });

      const result = await resolver.restoreFolder('f1', session as UserSession);
      expect(result).toEqual({ id: 'f1' });
    });

    it('should restore folder if user is owner', async () => {
      const session = { user: { id: 'u1' } };
      const folder = { id: 'f1', project: { organizationId: 'o1' } };
      const member = { role: 'owner' };

      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue(member);
      (service.restoreFolder as any).mockResolvedValue({ id: 'f1' });

      const result = await resolver.restoreFolder('f1', session as UserSession);
      expect(result).toEqual({ id: 'f1' });
    });

    it('should throw error if user is just a member', async () => {
      const session = { user: { id: 'u1' } };
      const folder = { id: 'f1', project: { organizationId: 'o1' } };
      const member = { role: 'member' };

      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue(member);

      await expect(
        resolver.restoreFolder('f1', session as UserSession),
      ).rejects.toThrow('Only workspace owners and admins can restore folders');
    });

    it('should throw error if folder not found', async () => {
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(null);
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);
      mockPrisma8.orm.public.Member.first.mockResolvedValue({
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

