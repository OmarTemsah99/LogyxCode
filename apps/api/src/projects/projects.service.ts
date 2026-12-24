import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type ProjectRecord = Scalars<Models.public_Project>;

/**
 * ProjectsService handles core domain logic for projects, including
 * creation, soft-deletion, and automated purging of expired projects.
 */
@Injectable()
export class ProjectsService {
  constructor(private prisma8: Prisma8Service) {}

  /**
   * Fetches a single project by a unique input (e.g., id).
   * By default, it ignores soft-deleted projects.
   */
  async project(
    projectWhereUniqueInput: { id?: string; [key: string]: any },
    includeDeleted: boolean = false,
  ): Promise<ProjectRecord | null> {
    let query: any = this.prisma8.orm.public.Project;
    if (projectWhereUniqueInput.id) {
      query = query.where((p: any) => p.id.eq(projectWhereUniqueInput.id!));
    }
    if (!includeDeleted) {
      query = query.where((p: any) => p.deletedAt.isNull());
    }
    return query.first();
  }

  async projects(params: {
    skip?: number;
    take?: number;
    cursor?: { id?: string };
    where?: { organizationId?: string; [key: string]: any };
    orderBy?: any;
    includeDeleted?: boolean;
    userId?: string;
  }): Promise<ProjectRecord[]> {
    const { skip, take, where, includeDeleted = false } = params;

    let query: any = this.prisma8.orm.public.Project;
    if (where?.organizationId) {
      query = query.where((p: any) => p.organizationId.eq(where.organizationId));
    }
    if (!includeDeleted) {
      query = query.where((p: any) => p.deletedAt.isNull());
    }
    query = query.orderBy((p: any) => p.createdAt.desc());
    if (skip !== undefined) {
      query = query.offset(skip);
    }
    if (take !== undefined) {
      query = query.limit(take);
    }
    return query.all();
  }

  async createProject(
    data: any,
  ): Promise<ProjectRecord> {
    return (this.prisma8.orm.public.Project as any).create(data);
  }

  async updateProject(params: {
    where: { id: string };
    data: any;
  }): Promise<ProjectRecord> {
    const { data, where } = params;
    return (this.prisma8.orm.public.Project.where({ id: where.id }) as any).updateFirst(data);
  }

  /**
   * Performs a soft-delete by setting the `deletedAt` timestamp.
   * Soft-deleted projects are hidden from main queries but can be restored.
   */
  async deleteProject(where: { id: string }): Promise<ProjectRecord> {
    return (this.prisma8.orm.public.Project.where({ id: where.id }) as any).updateFirst({
      deletedAt: new Date(),
    });
  }

  // TODO: make it for admins only (before release)
  async restoreProject(
    where: { id: string },
  ): Promise<ProjectRecord> {
    return (this.prisma8.orm.public.Project.where({ id: where.id }) as any).updateFirst({
      deletedAt: null,
    });
  }

  // Fetch soft-deleted projects (admin panel)
  async deletedProjects(organizationId: string): Promise<ProjectRecord[]> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return ((this.prisma8.orm.public.Project
      .where((p: any) => p.organizationId.eq(organizationId))
      .where((p: any) => p.deletedAt.isNotNull())
      .where((p: any) => p.deletedAt.gte(cutoff))
      .orderBy((p: any) => p.deletedAt.desc())) as any)
      .include('author')
      .all();
  }

  // Purge documents older than 7 days (call from a cron job)
  /**
   * Permanently deletes projects that have been soft-deleted for more than 7 days.
   * Should be triggered by a scheduled task.
   */
  async purgeExpiredProjects(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const result: any = await this.prisma8.orm.public.Project
      .where((p: any) => p.deletedAt.lte(cutoff))
      .deleteAll();

    if (typeof result === 'number') return result;
    if (result && typeof result.count === 'number') return result.count;
    if (Array.isArray(result)) return result.length;
    return 0;
  }

  async countDocuments(projectId: string): Promise<number> {
    return this.prisma8.orm.public.Document
      .where((d: any) => d.projectId.eq(projectId))
      .where((d: any) => d.deletedAt.isNull())
      .aggregate((a: any) => ({ count: a.count() }))
      .then((r: any) => r?.count ?? 0);
  }
}
