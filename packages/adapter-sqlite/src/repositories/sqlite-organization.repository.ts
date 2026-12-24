import type { MemberWithUser, OrganizationEntity } from '@logyx/core/domain';
import type {
  MembershipRepository,
  OrganizationRepository,
} from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import { mapAuthorSummary, parseDate } from './row-mappers.js';

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  metadata: string | null;
  createdAt: string;
}

interface MemberJoinedRow {
  id: string;
  organizationId: string;
  userId: string;
  email: string | null;
  role: string | null;
  createdAt: string;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
}

const ORG_COLUMNS = '"id", "name", "slug", "logo", "metadata", "createdAt"';

const MEMBER_JOIN_SELECT = `
  SELECT
    m."id", m."organizationId", m."userId", m."email", m."role", m."createdAt",
    u."id" AS "author_id", u."name" AS "author_name",
    u."email" AS "author_email", u."image" AS "author_image"
  FROM "Member" m
  LEFT JOIN "User" u ON u."id" = m."userId"
`;

function mapOrganizationRow(row: OrganizationRow): OrganizationEntity {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logo: row.logo,
    metadata: row.metadata,
    createdAt: parseDate(row.createdAt),
  };
}

function mapMemberRow(row: MemberJoinedRow): MemberWithUser {
  return {
    id: row.id,
    organizationId: row.organizationId,
    userId: row.userId,
    email: row.email,
    role: row.role,
    createdAt: parseDate(row.createdAt),
    user: mapAuthorSummary(row),
  };
}

export function createSqliteOrganizationRepository(
  executor: SqliteExecutor,
): OrganizationRepository {
  const findById = async (id: string): Promise<OrganizationEntity | null> => {
    const rows = await executor.query<OrganizationRow>(
      `SELECT ${ORG_COLUMNS} FROM "Organization" WHERE "id" = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapOrganizationRow(rows[0]) : null;
  };

  return {
    findById,

    async listByUserId(userId: string): Promise<OrganizationEntity[]> {
      const rows = await executor.query<OrganizationRow>(
        `SELECT o."id", o."name", o."slug", o."logo", o."metadata", o."createdAt"
         FROM "Member" m
         INNER JOIN "Organization" o ON o."id" = m."organizationId"
         WHERE m."userId" = ?
         ORDER BY m."createdAt" ASC`,
        [userId],
      );
      return rows.map(mapOrganizationRow);
    },

    async updateMetadata(
      id: string,
      metadata: string | null,
    ): Promise<OrganizationEntity> {
      await executor.execute(
        'UPDATE "Organization" SET "metadata" = ? WHERE "id" = ?',
        [metadata, id],
      );
      const updated = await findById(id);
      if (!updated) {
        throw new Error(`Organization ${id} not found`);
      }
      return updated;
    },

    async delete(id: string): Promise<OrganizationEntity | null> {
      const existing = await findById(id);
      if (!existing) {
        return null;
      }
      await executor.execute('DELETE FROM "Organization" WHERE "id" = ?', [id]);
      return existing;
    },
  };
}

export function createSqliteMembershipRepository(
  executor: SqliteExecutor,
): MembershipRepository {
  return {
    async findMember(
      organizationId: string,
      userId: string,
    ): Promise<MemberWithUser | null> {
      const rows = await executor.query<MemberJoinedRow>(
        `${MEMBER_JOIN_SELECT} WHERE m."organizationId" = ? AND m."userId" = ? LIMIT 1`,
        [organizationId, userId],
      );
      return rows[0] ? mapMemberRow(rows[0]) : null;
    },

    async listMembers(organizationId: string): Promise<MemberWithUser[]> {
      const rows = await executor.query<MemberJoinedRow>(
        `${MEMBER_JOIN_SELECT} WHERE m."organizationId" = ? ORDER BY m."createdAt" ASC`,
        [organizationId],
      );
      return rows.map(mapMemberRow);
    },
  };
}
