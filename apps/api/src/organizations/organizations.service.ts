import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { Organization, Member } from '@prisma/client';

/**
 * OrganizationsService handles workspace management and membership lookup.
 */
@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Fetch a single organization by ID.
   */
  async findOne(id: string): Promise<Organization | null> {
    return this.prisma.organization.findUnique({ where: { id } });
  }

  /**
   * List all organizations the user belongs to.
   */
  async findUserOrganizations(userId: string): Promise<Organization[]> {
    const memberships = await this.prisma.member.findMany({
      where: { userId },
      // PERF: Fetch only the organization object to avoid overfetching Member fields
      select: { organization: true },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((m) => m.organization);
  }

  /**
   * List all members of an organization.
   */
  async findMembers(organizationId: string): Promise<Member[]> {
    const members = await this.prisma.member.findMany({
      where: { organizationId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });

    const updatePromises = members.map(async (m) => {
      if (!m.email && m.user?.email) {
        await this.prisma.member.update({
          where: { id: m.id },
          data: { email: m.user.email },
        });
        m.email = m.user.email;
      }
    });
    await Promise.all(updatePromises);

    return members.map((m) => ({
      ...m,
      email: m.email || m.user.email,
    }));
  }

  /**
   * Get a user's membership record within an organization.
   */
  async findMembership(
    organizationId: string,
    userId: string,
  ): Promise<Member | null> {
    return this.prisma.member.findFirst({
      where: { organizationId, userId },
    });
  }
}
