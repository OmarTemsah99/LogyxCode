import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';
import { WorkspaceAdminGuard } from '../organizations/workspace-admin.guard.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import type { CreateFolderInput } from './dto/create-folder.input.js';
import { FoldersResolver } from './folders.resolver.js';
import { FoldersService } from './folders.service.js';

const session = {
  user: {
    id: 'u1',
    name: 'Alice',
    email: 'alice@example.com',
    emailVerified: true,
  },
  session: { activeOrganizationId: 'o1' },
} as unknown as UserSession;

const expectedActor = {
  userId: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  emailVerified: true,
  activeOrganizationId: 'o1',
  mode: 'cloud',
  readOnly: false,
};

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;

describe('FoldersResolver', () => {
  let resolver: FoldersResolver;
  let mockFoldersService: Record<keyof FoldersService, AsyncMock>;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockFoldersService = {
      folder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      folders: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      createFolder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      updateFolder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      renameFolder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      moveFolder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deleteFolder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      restoreFolder: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      deletedFolders: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      purgeExpiredFolders: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      isFolderDescendant: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FoldersResolver,
        { provide: FoldersService, useValue: mockFoldersService },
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

    resolver = module.get<FoldersResolver>(FoldersResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createFolder', () => {
    it('should delegate createFolder with ActorContext', async () => {
      const input: CreateFolderInput = { name: 'Folder 1', projectId: 'p1' };
      const created = { id: 'f1', ...input, authorId: 'u1' };
      mockFoldersService.createFolder.mockResolvedValue(created);

      const result = await resolver.createFolder(input, session);
      expect(result).toEqual(created);
      expect(mockFoldersService.createFolder).toHaveBeenCalledWith(
        { ...input, authorId: 'u1' },
        expectedActor,
      );
    });

    it('should propagate forbidden error from service', async () => {
      mockFoldersService.createFolder.mockRejectedValue(
        new ForbiddenException(
          'Forbidden: Viewers cannot create folders in this workspace',
        ),
      );

      await expect(
        resolver.createFolder({ name: 'Folder 1', projectId: 'p1' }, session),
      ).rejects.toThrow(
        'Forbidden: Viewers cannot create folders in this workspace',
      );
    });
  });

  describe('findMyFolders', () => {
    it('should delegate findMyFolders with ActorContext', async () => {
      const folders = [{ id: 'f1' }];
      mockFoldersService.folders.mockResolvedValue(folders);

      const result = await resolver.findMyFolders('p1', session);
      expect(result).toEqual(folders);
      expect(mockFoldersService.folders).toHaveBeenCalledWith(
        {
          where: { projectId: 'p1' },
          orderBy: { createdAt: 'desc' },
        },
        expectedActor,
      );
    });
  });

  describe('findOne', () => {
    it('should delegate findOne with includeDeleted=false and ActorContext', async () => {
      const folder = { id: 'f1', projectId: 'p1' };
      mockFoldersService.folder.mockResolvedValue(folder);

      const result = await resolver.findOne('f1', session);
      expect(result).toEqual(folder);
      expect(mockFoldersService.folder).toHaveBeenCalledWith(
        { id: 'f1' },
        false,
        expectedActor,
      );
    });

    it('should propagate not found error from service', async () => {
      mockFoldersService.folder.mockRejectedValue(
        new NotFoundException('Folder not found'),
      );

      await expect(resolver.findOne('f1', session)).rejects.toThrow(
        'Folder not found',
      );
    });
  });

  describe('updateFolder / renameFolder', () => {
    it('should delegate updateFolder with ActorContext', async () => {
      const updated = { id: 'f1', name: 'New Folder Name' };
      mockFoldersService.updateFolder.mockResolvedValue(updated);

      const result = await resolver.updateFolder(
        { id: 'f1', name: 'New Folder Name' },
        session,
      );
      expect(result).toEqual(updated);
      expect(mockFoldersService.updateFolder).toHaveBeenCalledWith(
        {
          where: { id: 'f1' },
          data: { name: 'New Folder Name', parentId: undefined },
        },
        expectedActor,
      );
    });

    it('should delegate renameFolder with ActorContext', async () => {
      const renamed = { id: 'f1', name: 'Renamed' };
      mockFoldersService.renameFolder.mockResolvedValue(renamed);

      const result = await resolver.renameFolder(
        { id: 'f1', name: 'Renamed' },
        session,
      );
      expect(result).toEqual(renamed);
      expect(mockFoldersService.renameFolder).toHaveBeenCalledWith(
        { id: 'f1', name: 'Renamed' },
        expectedActor,
      );
    });
  });

  describe('removeFolder / restoreFolder / deletedFolders', () => {
    it('should delegate removeFolder with ActorContext', async () => {
      mockFoldersService.deleteFolder.mockResolvedValue({ id: 'f1' });

      const result = await resolver.removeFolder('f1', session);
      expect(result).toEqual({ id: 'f1' });
      expect(mockFoldersService.deleteFolder).toHaveBeenCalledWith(
        { id: 'f1' },
        expectedActor,
      );
    });

    it('should delegate restoreFolder with ActorContext', async () => {
      mockFoldersService.restoreFolder.mockResolvedValue({ id: 'f1' });

      const result = await resolver.restoreFolder('f1', session);
      expect(result).toEqual({ id: 'f1' });
      expect(mockFoldersService.restoreFolder).toHaveBeenCalledWith(
        { id: 'f1' },
        expectedActor,
      );
    });

    it('should propagate unauthorized error from restoreFolder', async () => {
      mockFoldersService.restoreFolder.mockRejectedValue(
        new GraphQLError(
          'Unauthorized: Only workspace owners and admins can restore folders',
          { extensions: { code: 'UNAUTHORIZED' } },
        ),
      );

      await expect(resolver.restoreFolder('f1', session)).rejects.toThrow(
        'Only workspace owners and admins can restore folders',
      );
    });

    it('should delegate deletedFolders with ActorContext', async () => {
      const deleted = [{ id: 'f1' }];
      mockFoldersService.deletedFolders.mockResolvedValue(deleted);

      const result = await resolver.deletedFolders('o1', session);
      expect(result).toEqual(deleted);
      expect(mockFoldersService.deletedFolders).toHaveBeenCalledWith(
        'o1',
        expectedActor,
      );
    });
  });

  describe('moveFolder', () => {
    it('should delegate moveFolder with ActorContext and normalized parentId', async () => {
      const updated = { id: 'f1', parentId: 'f2' };
      mockFoldersService.moveFolder.mockResolvedValue(updated);

      const result = await resolver.moveFolder('f1', 'f2', session);
      expect(result).toEqual(updated);
      expect(mockFoldersService.moveFolder).toHaveBeenCalledWith(
        { id: 'f1', parentId: 'f2' },
        expectedActor,
      );
    });

    it('should propagate self/descendant move validation error', async () => {
      mockFoldersService.moveFolder.mockRejectedValue(
        new BadRequestException('Cannot move folder into itself'),
      );

      await expect(resolver.moveFolder('f1', 'f1', session)).rejects.toThrow(
        'Cannot move folder into itself',
      );
    });
  });
});
