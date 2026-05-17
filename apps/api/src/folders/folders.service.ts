import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { Folder, Prisma } from '@prisma/client';

@Injectable()
export class FoldersService {
  constructor(private prisma: PrismaService) {}

  async folder(
    folderWhereUniqueInput: Prisma.FolderWhereUniqueInput,
    includeDeleted: boolean = false,
  ): Promise<Folder | null> {
    return this.prisma.folder.findFirst({
      where: {
        ...folderWhereUniqueInput,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
    });
  }

  async folders(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.FolderWhereUniqueInput;
    where?: Prisma.FolderWhereInput;
    orderBy?: Prisma.FolderOrderByWithRelationInput;
    includeDeleted?: boolean;
  }): Promise<Folder[]> {
    const {
      skip,
      take,
      cursor,
      where,
      orderBy,
      includeDeleted = false,
    } = params;
    return this.prisma.folder.findMany({
      skip,
      take,
      cursor,
      where: {
        ...where,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      orderBy,
    });
  }

  async createFolder(data: Prisma.FolderUncheckedCreateInput): Promise<Folder> {
    return this.prisma.folder.create({
      data,
    });
  }

  async updateFolder(params: {
    where: Prisma.FolderWhereUniqueInput;
    data: Prisma.FolderUncheckedUpdateInput;
  }): Promise<Folder> {
    const { data, where } = params;
    return this.prisma.folder.update({
      data,
      where,
    });
  }

  async deleteFolder(where: Prisma.FolderWhereUniqueInput): Promise<Folder> {
    return this.prisma.folder.update({
      where,
      data: {
        deletedAt: new Date(),
      },
    });
  }

  // TODO: make it for admins only (before release)
  async restoreFolder(where: Prisma.FolderWhereUniqueInput): Promise<Folder> {
    return this.prisma.folder.update({
      where,
      data: {
        deletedAt: null,
      },
    });
  }

  // Fetch soft-deleted folders scoped to a workspace
  async deletedFolders(organizationId: string): Promise<Folder[]> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const folders = await this.prisma.folder.findMany({
      where: {
        project: { organizationId },
        deletedAt: { not: null, gte: cutoff },
      },
      orderBy: { deletedAt: 'desc' },
      // PERF: Avoid fetching the full User model
      select: {
        id: true,
        name: true,
        authorId: true,
        projectId: true,
        parentId: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        author: {
          select: { id: true, name: true, email: true, image: true, emailVerified: true, createdAt: true, updatedAt: true },
        },
      },
    });
    return folders as Folder[];
  }

  // Purge documents older than 7 days (call from a cron job)
  async purgeExpiredFolders(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const { count } = await this.prisma.folder.deleteMany({
      where: {
        deletedAt: {
          lte: cutoff,
        },
      },
    });

    return count;
  }

  async isFolderDescendant(
    ancestorId: string,
    potentialDescendantId: string,
  ): Promise<boolean> {
    let currentId: string | null = potentialDescendantId;

    while (currentId) {
      const folder = await this.prisma.folder.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });
      if (!folder) break;
      if (folder.parentId === ancestorId) return true;
      currentId = folder.parentId;
    }

    return false;
  }
}
