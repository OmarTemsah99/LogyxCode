import { Test, TestingModule } from '@nestjs/testing';
import { FoldersService } from './folders.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it } from '@jest/globals';

import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('FoldersService', () => {
  let service: FoldersService;
  let mockPrisma8: any;

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FoldersService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<FoldersService>(FoldersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('folder', () => {
    it('should return a folder by unique input, ignoring deleted by default', async () => {
      const folder = { id: 'f1', name: 'Folder 1', deletedAt: null };
      mockPrisma8.orm.public.Folder.first.mockResolvedValue(folder);

      const result = await service.folder({ id: 'f1' });
      expect(result).toEqual(folder);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Folder.first).toHaveBeenCalled();
    });
  });

  describe('folders', () => {
    it('should return an array of folders, omitting deleted by default', async () => {
      const folders = [{ id: 'f1', name: 'Folder 1' }];
      mockPrisma8.orm.public.Folder.all.mockResolvedValue(folders);

      const result = await service.folders({ skip: 0, take: 10 });
      expect(result).toEqual(folders);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Folder.offset).toHaveBeenCalledWith(0);
      expect(mockPrisma8.orm.public.Folder.limit).toHaveBeenCalledWith(10);
      expect(mockPrisma8.orm.public.Folder.all).toHaveBeenCalled();
    });
  });

  describe('createFolder', () => {
    it('should create a new folder', async () => {
      const data = { name: 'New Folder', projectId: 'p1', authorId: 'u1' };
      const folder = { id: 'f1', ...data };
      mockPrisma8.orm.public.Folder.create.mockResolvedValue(folder);

      const result = await service.createFolder(data);
      expect(result).toEqual(folder);
      expect(mockPrisma8.orm.public.Folder.create).toHaveBeenCalledWith(data);
    });
  });

  describe('updateFolder', () => {
    it('should update a folder', async () => {
      const updateData = { name: 'Updated' };
      const folder = { id: 'f1', name: 'Updated' };
      mockPrisma8.orm.public.Folder.updateFirst.mockResolvedValue(folder);

      const result = await service.updateFolder({
        where: { id: 'f1' },
        data: updateData,
      });
      expect(result).toEqual(folder);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalledWith({ id: 'f1' });
      expect(mockPrisma8.orm.public.Folder.updateFirst).toHaveBeenCalledWith(updateData);
    });
  });

  describe('deleteFolder', () => {
    it('should soft delete a folder', async () => {
      const folder = { id: 'f1', deletedAt: new Date() };
      mockPrisma8.orm.public.Folder.updateFirst.mockResolvedValue(folder);

      const result = await service.deleteFolder({ id: 'f1' });
      expect(result).toEqual(folder);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalledWith({ id: 'f1' });
      expect(mockPrisma8.orm.public.Folder.updateFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          deletedAt: expect.any(Date),
        }),
      );
    });
  });

  describe('restoreFolder', () => {
    it('should restore a soft-deleted folder', async () => {
      const folder = { id: '1', deletedAt: null };
      mockPrisma8.orm.public.Folder.updateFirst.mockResolvedValue(folder);

      const result = await service.restoreFolder({ id: '1' });
      expect(result).toEqual(folder);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalledWith({ id: '1' });
      expect(mockPrisma8.orm.public.Folder.updateFirst).toHaveBeenCalledWith({
        deletedAt: null,
      });
    });
  });

  describe('isFolderDescendant', () => {
    it('should return true if the potential descendant is a descendant of the ancestor', async () => {
      mockPrisma8.orm.public.Folder.first
        .mockResolvedValueOnce({ parentId: 'f2' })
        .mockResolvedValueOnce({ parentId: 'f1' }) // ancestorId
        .mockResolvedValue(null);

      const result = await service.isFolderDescendant('f1', 'f3');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalledWith({ id: 'f3' });
    });

    it('should return false if it is not a descendant', async () => {
      mockPrisma8.orm.public.Folder.first
        .mockResolvedValueOnce({ parentId: 'f2' })
        .mockResolvedValueOnce({ parentId: null });

      const result = await service.isFolderDescendant('f1', 'f3');
      expect(result).toBe(false);
    });
  });

  describe('deletedFolders', () => {
    it('should return deleted folders', async () => {
      const folders = [{ id: 'f1', deletedAt: new Date() }];
      mockPrisma8.orm.public.Folder.all.mockResolvedValue(folders);

      const result = await service.deletedFolders('org1');
      expect(result).toEqual(folders);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Folder.include).toHaveBeenCalledWith('author');
      expect(mockPrisma8.orm.public.Folder.all).toHaveBeenCalled();
    });
  });

  describe('purgeExpiredFolders', () => {
    it('should purge expired folders', async () => {
      mockPrisma8.orm.public.Folder.deleteAll.mockResolvedValue({ count: 5 });

      const result = await service.purgeExpiredFolders();
      expect(result).toBe(5);
      expect(mockPrisma8.orm.public.Folder.where).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.Folder.deleteAll).toHaveBeenCalled();
    });
  });
});
