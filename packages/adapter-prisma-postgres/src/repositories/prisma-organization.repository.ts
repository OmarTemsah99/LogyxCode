import type { MemberWithUser, OrganizationEntity } from '@logyx/core/domain';
import type {
  MembershipRepository,
  OrganizationRepository,
} from '@logyx/core/ports';
import {
  mapMemberWithUser,
  mapOrganizationEntity,
} from '../types/mappers.js';
import {
  deleteAndReturn,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

const MEMBER_USER_FIELDS = ['id', 'name', 'email', 'image'] as const;

export function createPrismaOrganizationRepository(
  client: Prisma8ClientLike,
): OrganizationRepository {
  const organizations =
    (): Prisma8ClientLike['orm']['public']['Organization'] =>
      client.orm.public.Organization;
  const members = (): Prisma8ClientLike['orm']['public']['Member'] =>
    client.orm.public.Member;

  return {
    async findById(id: string): Promise<OrganizationEntity | null> {
      const row = await organizations().where((o) => o.id.eq(id)).first();
      return row ? mapOrganizationEntity(row) : null;
    },

    async listByUserId(userId: string): Promise<OrganizationEntity[]> {
      const rows =
        (await members()
          .where({ userId })
          .include('organization')
          .orderBy((m) => m.createdAt.asc())
          .all()) ?? [];
      const result: OrganizationEntity[] = [];
      for (const row of rows) {
        if (row.organization && typeof row.organization === 'object') {
          result.push(mapOrganizationEntity(row.organization));
        }
      }
      return result;
    },

    async updateMetadata(
      id: string,
      metadata: string | null,
    ): Promise<OrganizationEntity> {
      const row = await updateOne(
        organizations().where((o) => o.id.eq(id)),
        { metadata },
      );
      return mapOrganizationEntity(row);
    },

    async delete(id: string): Promise<OrganizationEntity | null> {
      const row = await deleteAndReturn(
        organizations().where((o) => o.id.eq(id)),
        organizations().where((o) => o.id.eq(id)),
      );
      return row ? mapOrganizationEntity(row) : null;
    },
  };
}

export function createPrismaMembershipRepository(
  client: Prisma8ClientLike,
): MembershipRepository {
  const members = (): Prisma8ClientLike['orm']['public']['Member'] =>
    client.orm.public.Member;

  return {
    async findMember(
      organizationId: string,
      userId: string,
    ): Promise<MemberWithUser | null> {
      const row = await members()
        .where((m) => m.organizationId.eq(organizationId))
        .where((m) => m.userId.eq(userId))
        .include('user', (u) => u.select(...MEMBER_USER_FIELDS))
        .first();
      return row ? mapMemberWithUser(row) : null;
    },

    async listMembers(organizationId: string): Promise<MemberWithUser[]> {
      const rows =
        (await members()
          .where((m) => m.organizationId.eq(organizationId))
          .include('user', (u) => u.select(...MEMBER_USER_FIELDS))
          .orderBy((m) => m.createdAt.asc())
          .all()) ?? [];
      return rows.map(mapMemberWithUser);
    },
  };
}
