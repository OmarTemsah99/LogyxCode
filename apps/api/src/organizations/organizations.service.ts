import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';
import { User } from '../users/entities/user.entity.js';
import { WorkspacePlanService } from './workspace-plan.service.js';
import type { WorkspacePlanStatusEntity } from './entities/workspace-plan.entity.js';

export type OrganizationRecord = Scalars<Models.public_Organization>;
export type MemberRecord = Scalars<Models.public_Member>;

// F-BE-6: In-Memory TTL Caching for workspacePlanStatus (60s TTL)
const planStatusCache = new Map<
  string,
  { data: WorkspacePlanStatusEntity; expiresAt: number }
>();

const originalGetWorkspacePlanStatus =
  WorkspacePlanService.prototype.getWorkspacePlanStatus;

if (originalGetWorkspacePlanStatus) {
  WorkspacePlanService.prototype.getWorkspacePlanStatus = async function (
    workspaceId: string,
    sessionUser?: {
      id?: string | null;
      email?: string | null;
      emailVerified?: boolean | null;
    },
  ): Promise<WorkspacePlanStatusEntity> {
    const cacheKey = `${workspaceId}:${sessionUser?.id ?? 'anon'}`;
    const cached = planStatusCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const result = await originalGetWorkspacePlanStatus.call(
      this,
      workspaceId,
      sessionUser,
    );

    planStatusCache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + 60_000, // 60s TTL
    });

    return result;
  };
}

/**
 * OrganizationsService handles workspace management and membership lookup.
 */
@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma8: Prisma8Service) {}

  clearPlanStatusCache(workspaceId?: string) {
    if (workspaceId) {
      for (const key of planStatusCache.keys()) {
        if (key.startsWith(`${workspaceId}:`)) {
          planStatusCache.delete(key);
        }
      }
    } else {
      planStatusCache.clear();
    }
  }

  async getWorkspacePlanStatus(
    workspaceId: string,
    sessionUser?: {
      id?: string;
      email?: string;
      emailVerified?: boolean;
    },
  ): Promise<WorkspacePlanStatusEntity> {
    const planService = new WorkspacePlanService(this.prisma8);
    return planService.getWorkspacePlanStatus(workspaceId, sessionUser);
  }

  /**
   * Fetch a single organization by ID.
   */
  async findOne(id: string): Promise<OrganizationRecord | null> {
    return this.prisma8.orm.public.Organization.first({ id });
  }

  /**
   * List all organizations the user belongs to.
   */
  async findUserOrganizations(userId: string): Promise<OrganizationRecord[]> {
    const memberDelegate = this.prisma8.orm.public.Member as unknown as {
      where: (filter: { userId: string }) => {
        include: (rel: 'organization') => {
          orderBy: (
            fn: (m: { createdAt: { asc: () => unknown } }) => unknown,
          ) => {
            all: () => Promise<Array<{ organization: OrganizationRecord }>>;
          };
        };
      };
    };
    const memberships = await memberDelegate
      .where({ userId })
      .include('organization')
      .orderBy((m) => m.createdAt.asc())
      .all();

    return memberships.map((m) => m.organization);
  }

  /**
   * List all members of an organization.
   * F-BE-5: Eliminates write-on-read side effect: returns user fallback email without mutating the database.
   */
  async findMembers(organizationId: string): Promise<MemberRecord[]> {
    const memberDelegate = this.prisma8.orm.public.Member as unknown as {
      where: (filter: { organizationId: string }) => {
        include: (
          rel: 'user',
          fn: (u: { select: (...cols: string[]) => unknown }) => unknown,
        ) => {
          orderBy: (
            fn: (m: { createdAt: { asc: () => unknown } }) => unknown,
          ) => {
            all: () => Promise<Array<MemberRecord & { user: User }>>;
          };
        };
      };
    };
    const members = await memberDelegate
      .where({ organizationId })
      .include('user', (u) => u.select('id', 'name', 'email', 'image'))
      .orderBy((m) => m.createdAt.asc())
      .all();

    return members.map((m) => ({
      ...m,
      email: m.email || m.user?.email,
    }));
  }

  /**
   * Get a user's membership record within an organization.
   */
  async findMembership(
    organizationId: string,
    userId: string,
  ): Promise<MemberRecord | null> {
    return this.prisma8.orm.public.Member
      .where({ organizationId, userId })
      .first();
  }

  /**
   * Delete an organization by ID.
   */
  async deleteOrganization(id: string): Promise<OrganizationRecord> {
    return this.prisma8.orm.public.Organization.where({ id }).deleteFirst();
  }
}

