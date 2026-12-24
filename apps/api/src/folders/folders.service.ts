import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type FolderRecord = Scalars<Models.public_Folder>;

@Injectable()
export class FoldersService {
  constructor(private prisma8: Prisma8Service) {}

  async folder(
    folderWhereUniqueInput: { id?: string; [key: string]: any },
    includeDeleted: boolean = false,
  ): Promise<FolderRecord | null> {
    let query: any = this.prisma8.orm.public.Folder;
    if (folderWhereUniqueInput.id) {
      query = query.where((f: any) => f.id.eq(folderWhereUniqueInput.id!));
    }
    if (!includeDeleted) {
      query = query.where((f: any) => f.deletedAt.isNull());
    }
    return query.first();
  }

  async folders(params: {
    skip?: number;
    take?: number;
    cursor?: { id?: string };
    where?: { projectId?: string; [key: string]: any };
    orderBy?: any;
    includeDeleted?: boolean;
  }): Promise<FolderRecord[]> {
    const { skip, take, where, includeDeleted = false } = params;
    let query: any = this.prisma8.orm.public.Folder;
    if (where?.projectId) {
      query = query.where((f: any) => f.projectId.eq(where.projectId));
    }
    if (!includeDeleted) {
      query = query.where((f: any) => f.deletedAt.isNull());
    }
    query = query.orderBy((f: any) => f.createdAt.desc());
    if (skip !== undefined) {
      query = query.offset(skip);
    }
    if (take !== undefined) {
      query = query.limit(take);
    }
    return query.all();
  }

  async createFolder(data: any): Promise<FolderRecord> {
    return (this.prisma8.orm.public.Folder as any).create(data);
  }

  async updateFolder(params: {
    where: { id: string };
    data: any;
  }): Promise<FolderRecord> {
    const { data, where } = params;
    return (
      this.prisma8.orm.public.Folder.where({ id: where.id }) as any
    ).updateFirst(data);
  }

  async deleteFolder(where: { id: string }): Promise<FolderRecord> {
    return (
      this.prisma8.orm.public.Folder.where({ id: where.id }) as any
    ).updateFirst({
      deletedAt: new Date(),
    });
  }

  // TODO: make it for admins only (before release)
  async restoreFolder(where: { id: string }): Promise<FolderRecord> {
    return (
      this.prisma8.orm.public.Folder.where({ id: where.id }) as any
    ).updateFirst({
      deletedAt: null,
    });
  }

  // Fetch soft-deleted folders scoped to a workspace
  async deletedFolders(organizationId: string): Promise<FolderRecord[]> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return (
      this.prisma8.orm.public.Folder.where((f: any) =>
        f.project.some((p: any) => p.organizationId.eq(organizationId)),
      )
        .where((f: any) => f.deletedAt.isNotNull())
        .where((f: any) => f.deletedAt.gte(cutoff))
        .orderBy((f: any) => f.deletedAt.desc()) as any
    )
      .include('author')
      .all();
  }

  // Purge documents older than 7 days (call from a cron job)
  async purgeExpiredFolders(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const result: any = await this.prisma8.orm.public.Folder.where((f: any) =>
      f.deletedAt.lte(cutoff),
    ).deleteAll();

    if (typeof result === 'number') return result;
    if (result && typeof result.count === 'number') return result.count;
    if (Array.isArray(result)) return result.length;
    return 0;
  }

  async isFolderDescendant(
    ancestorId: string,
    potentialDescendantId: string,
  ): Promise<boolean> {
    let currentId: string | null = potentialDescendantId;

    while (currentId) {
      const folder: any = await this.prisma8.orm.public.Folder.where({
        id: currentId,
      })
        .select('parentId')
        .first();
      if (!folder) break;
      if (folder.parentId === ancestorId) return true;
      currentId = folder.parentId;
    }

    return false;
  }
}
