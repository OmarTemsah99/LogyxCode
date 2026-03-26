import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { Project, Prisma } from '@prisma/client';

/**
 * ProjectsService handles core domain logic for projects, including
 * creation, soft-deletion, and automated purging of expired projects.
 */
@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Fetches a single project by a unique input (e.g., id).
   * By default, it ignores soft-deleted projects.
   */
  async project(
    projectWhereUniqueInput: Prisma.ProjectWhereUniqueInput,
    includeDeleted: boolean = false,
  ): Promise<Project | null> {
    return this.prisma.project.findFirst({
      where: {
        ...projectWhereUniqueInput,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
    });
  }

  async projects(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.ProjectWhereUniqueInput;
    where?: Prisma.ProjectWhereInput;
    orderBy?:
      | Prisma.ProjectOrderByWithRelationInput
      | Prisma.ProjectOrderByWithRelationInput[];
    includeDeleted?: boolean;
    userId?: string;
  }): Promise<Project[]> {
    const {
      skip,
      take,
      cursor,
      where,
      includeDeleted = false,
      userId,
    } = params;

    const baseWhere = {
      ...where,
      ...(includeDeleted ? {} : { deletedAt: null }),
    };

    if (userId && where?.organizationId) {
      // Fetch projects with user-specific order
      return this.prisma.project
        .findMany({
          skip,
          take,
          cursor,
          where: baseWhere,
          include: {
            userOrder: {
              where: { userId },
            },
          },
        })
        .then((projects) => {
          return (projects as any)
            .map((p: any) => ({
              ...p,
              position: p.userOrder?.[0]?.position ?? p.position ?? 0,
            }))
            .sort((a: any, b: any) => {
              if (a.position !== b.position) return a.position - b.position;
              return (b.createdAt as any) - (a.createdAt as any);
            });
        });
    }

    return this.prisma.project.findMany({
      skip,
      take,
      cursor,
      where: baseWhere,
      orderBy: params.orderBy || { createdAt: 'desc' },
    });
  }

  async createProject(
    data: Prisma.ProjectUncheckedCreateInput,
  ): Promise<Project> {
    return this.prisma.project.create({
      data,
    });
  }

  async updateProject(params: {
    where: Prisma.ProjectWhereUniqueInput;
    data: Prisma.ProjectUncheckedUpdateInput;
  }): Promise<Project> {
    const { data, where } = params;
    return this.prisma.project.update({
      data,
      where,
    });
  }

  /**
   * Performs a soft-delete by setting the `deletedAt` timestamp.
   * Soft-deleted projects are hidden from main queries but can be restored.
   */
  async deleteProject(where: Prisma.ProjectWhereUniqueInput): Promise<Project> {
    return this.prisma.project.update({
      where,
      data: {
        deletedAt: new Date(),
      },
    });
  }

  // TODO: make it for admins only (before release)
  async restoreProject(
    where: Prisma.ProjectWhereUniqueInput,
  ): Promise<Project> {
    return this.prisma.project.update({
      where,
      data: {
        deletedAt: null,
      },
    });
  }

  // Fetch soft-deleted projects (admin panel)
  async deletedProjects(organizationId: string): Promise<Project[]> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return this.prisma.project.findMany({
      where: {
        organizationId,
        deletedAt: { not: null, gte: cutoff },
      },
      orderBy: { deletedAt: 'desc' },
      include: { author: true },
    });
  }

  // Purge documents older than 7 days (call from a cron job)
  /**
   * Permanently deletes projects that have been soft-deleted for more than 7 days.
   * Should be triggered by a scheduled task.
   */
  async purgeExpiredProjects(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const { count } = await this.prisma.project.deleteMany({
      where: {
        deletedAt: {
          lte: cutoff,
        },
      },
    });

    return count;
  }

  async countDocuments(projectId: string): Promise<number> {
    return this.prisma.document.count({
      where: {
        projectId,
        deletedAt: null,
      },
    });
  }

  async reorderProjects(
    projects: { id: string; position: number }[],
    userId: string,
    organizationId: string,
  ): Promise<boolean> {
    await this.prisma.$transaction(
      projects.map((p) =>
        this.prisma.userProjectOrder.upsert({
          where: {
            userId_projectId: {
              userId,
              projectId: p.id,
            },
          },
          update: { position: p.position },
          create: {
            userId,
            projectId: p.id,
            position: p.position,
            organizationId,
          },
        }),
      ),
    );
    return true;
  }
}
