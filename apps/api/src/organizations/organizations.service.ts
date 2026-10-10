import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';
import { User } from '../users/entities/user.entity.js';

export type OrganizationRecord = Scalars<Models.public_Organization>;
export type MemberRecord = Scalars<Models.public_Member>;

/**
 * OrganizationsService handles workspace management and membership lookup.
 */
@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma8: Prisma8Service) {}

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
    const memberships = await (this.prisma8.orm.public.Member as any)
      .where({ userId })
      .include('organization')
      .orderBy((m: any) => m.createdAt.asc())
      .all();

    return memberships.map((m: any) => m.organization);
  }

  /**
   * List all members of an organization.
   */
  async findMembers(organizationId: string): Promise<MemberRecord[]> {
    const members = (await (this.prisma8.orm.public.Member as any)
      .where({ organizationId })
      .include('user', (u: any) =>
        u.select('id', 'name', 'email', 'image'),
      )
      .orderBy((m: any) => m.createdAt.asc())
      .all()) as unknown as (MemberRecord & { user: User })[];

    const updatePromises = members.map(async (m) => {
      if (!m.email && m.user?.email) {
        await this.prisma8.orm.public.Member
          .where({ id: m.id })
          .update({ email: m.user.email });
        m.email = m.user.email;
      }
    });
    await Promise.all(updatePromises);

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
    return this.prisma8.orm.public.Organization.where({ id }).delete();
  }
}

