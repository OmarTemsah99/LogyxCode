import { Test, TestingModule } from '@nestjs/testing';
import { FoldersService } from './folders.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('FoldersService', () => {
  let service: FoldersService;
  let prisma: PrismaService;

  const mockPrisma = {
    folder: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FoldersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<FoldersService>(FoldersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('folder', () => {
    it('should return a folder by unique input, ignoring deleted by default', async () => {
      const folder = { id: 'f1', name: 'Folder 1', deletedAt: null };
      (prisma.folder.findFirst as any).mockResolvedValue(folder);

      const result = await service.folder({ id: 'f1' });
      expect(result).toEqual(folder);
      expect(prisma.folder.findFirst).toHaveBeenCalledWith({
        where: { id: 'f1', deletedAt: null },
      });
    });
  });

  describe('folders', () => {
    it('should return an array of folders, omitting deleted by default', async () => {
      const folders = [{ id: 'f1', name: 'Folder 1' }];
      (prisma.folder.findMany as any).mockResolvedValue(folders);

      const result = await service.folders({ skip: 0, take: 10 });
      expect(result).toEqual(folders);
      expect(prisma.folder.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { deletedAt: null },
      }));
    });
  });

  describe('createFolder', () => {
    it('should create a new folder', async () => {
      const data = { name: 'New Folder', projectId: 'p1', authorId: 'u1' };
      const folder = { id: 'f1', ...data };
      (prisma.folder.create as any).mockResolvedValue(folder);

      const result = await service.createFolder(data);
      expect(result).toEqual(folder);
      expect(prisma.folder.create).toHaveBeenCalledWith({ data });
    });
  });

  describe('updateFolder', () => {
    it('should update a folder', async () => {
      const updateData = { name: 'Updated' };
      const folder = { id: 'f1', name: 'Updated' };
      (prisma.folder.update as any).mockResolvedValue(folder);

      const result = await service.updateFolder({ where: { id: 'f1' }, data: updateData });
      expect(result).toEqual(folder);
      expect(prisma.folder.update).toHaveBeenCalledWith({
        where: { id: 'f1' },
        data: updateData,
      });
    });
  });

  describe('deleteFolder', () => {
    it('should soft delete a folder', async () => {
      const folder = { id: 'f1', deletedAt: new Date() };
      (prisma.folder.update as any).mockResolvedValue(folder);

      const result = await service.deleteFolder({ id: 'f1' });
      expect(result).toEqual(folder);
      expect(prisma.folder.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'f1' },
        data: { deletedAt: expect.any(Date) },
      }));
    });
  });

  describe('restoreFolder', () => {
    it('should restore a soft-deleted folder', async () => {
      const folder = { id: '1', deletedAt: null };
      (prisma.folder.update as any).mockResolvedValue(folder);

      const result = await service.restoreFolder({ id: '1' });
      expect(result).toEqual(folder);
      expect(prisma.folder.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { deletedAt: null },
      });
    });
  });

  describe('isFolderDescendant', () => {
    it('should return true if the potential descendant is a descendant of the ancestor', async () => {
      (prisma.folder.findUnique as any).mockResolvedValueOnce({ parentId: 'f2' })
        .mockResolvedValueOnce({ parentId: 'f1' }) // ancestorId
        .mockResolvedValue(null);

      const result = await service.isFolderDescendant('f1', 'f3');
      expect(result).toBe(true);
    });

    it('should return false if it is not a descendant', async () => {
      (prisma.folder.findUnique as any).mockResolvedValueOnce({ parentId: 'f2' })
        .mockResolvedValueOnce({ parentId: null });

      const result = await service.isFolderDescendant('f1', 'f3');
      expect(result).toBe(false);
    });
  });
  describe("deletedFolders", () => {
    it("should return deleted folders", async () => {
      const folders = [{ id: "f1", deletedAt: new Date() }];
      (prisma.folder.findMany as any).mockResolvedValue(folders);

      const result = await service.deletedFolders("org1");
      expect(result).toEqual(folders);
    });
  });

  describe("purgeExpiredFolders", () => {
    it("should purge expired folders", async () => {
      (prisma.folder.deleteMany as any).mockResolvedValue({ count: 5 });

      const result = await service.purgeExpiredFolders();
      expect(result).toBe(5);
    });
  });
});
