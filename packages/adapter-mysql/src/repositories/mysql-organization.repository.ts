import type { MemberWithUser, OrganizationEntity } from '@logyx/core/domain';
import type {
  MembershipRepository,
  OrganizationRepository,
} from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  mapAuthorSummary,
  parseDate,
  toNullableJsonString,
  type MysqlDateValue,
} from './row-mappers.js';

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  metadata: unknown;
  createdAt: MysqlDateValue;
}

interface MemberWithUserRow {
  id: string;
  organizationId: string;
  userId: string;
  email: string | null;
  role: string | null;
  createdAt: MysqlDateValue;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
}

const ORG_COLUMNS = '`id`, `name`, `slug`, `logo`, `metadata`, `createdAt`';

const MEMBER_WITH_USER_COLUMNS = `
  m.\`id\`, m.\`organizationId\`, m.\`userId\`, m.\`email\`, m.\`role\`, m.\`createdAt\`,
  u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
  u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
`;

function mapOrganizationRow(row: OrganizationRow): OrganizationEntity {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logo: row.logo ?? null,
    metadata: toNullableJsonString(row.metadata),
    createdAt: parseDate(row.createdAt),
  };
}

function mapMemberWithUserRow(row: MemberWithUserRow): MemberWithUser {
  return {
    id: row.id,
    organizationId: row.organizationId,
    userId: row.userId,
    email: row.email ?? null,
    role: row.role ?? null,
    createdAt: parseDate(row.createdAt),
    user: mapAuthorSummary(row),
  };
}

async function findOrganizationById(
  executor: MysqlExecutor,
  id: string,
): Promise<OrganizationEntity | null> {
  const rows = await executor.query<OrganizationRow>(
    `SELECT ${ORG_COLUMNS} FROM \`Organization\` WHERE \`id\` = ? LIMIT 1`,
    [id],
  );
  return rows[0] ? mapOrganizationRow(rows[0]) : null;
}

export function createMysqlOrganizationRepository(
  executor: MysqlExecutor,
): OrganizationRepository {
  return {
    findById: (id) => findOrganizationById(executor, id),

    async listByUserId(userId) {
      const rows = await executor.query<OrganizationRow>(
        `SELECT o.\`id\`, o.\`name\`, o.\`slug\`, o.\`logo\`, o.\`metadata\`, o.\`createdAt\`
         FROM \`Member\` m
         INNER JOIN \`Organization\` o ON o.\`id\` = m.\`organizationId\`
         WHERE m.\`userId\` = ?
         ORDER BY m.\`createdAt\` ASC, m.\`id\` ASC`,
        [userId],
      );
      return rows.map(mapOrganizationRow);
    },

    async updateMetadata(id, metadata) {
      await executor.execute(
        'UPDATE `Organization` SET `metadata` = ? WHERE `id` = ?',
        [metadata, id],
      );
      const updated = await findOrganizationById(executor, id);
      if (!updated) {
        throw new Error(`Organization ${id} not found`);
      }
      return updated;
    },

    async delete(id) {
      const existing = await findOrganizationById(executor, id);
      if (!existing) {
        return null;
      }
      await executor.execute('DELETE FROM `Organization` WHERE `id` = ?', [id]);
      return existing;
    },
  };
}

export function createMysqlMembershipRepository(
  executor: MysqlExecutor,
): MembershipRepository {
  return {
    async findMember(organizationId, userId) {
      const rows = await executor.query<MemberWithUserRow>(
        `SELECT ${MEMBER_WITH_USER_COLUMNS}
         FROM \`Member\` m
         LEFT JOIN \`User\` u ON u.\`id\` = m.\`userId\`
         WHERE m.\`organizationId\` = ? AND m.\`userId\` = ?
         LIMIT 1`,
        [organizationId, userId],
      );
      return rows[0] ? mapMemberWithUserRow(rows[0]) : null;
    },

    async listMembers(organizationId) {
      const rows = await executor.query<MemberWithUserRow>(
        `SELECT ${MEMBER_WITH_USER_COLUMNS}
         FROM \`Member\` m
         LEFT JOIN \`User\` u ON u.\`id\` = m.\`userId\`
         WHERE m.\`organizationId\` = ?
         ORDER BY m.\`createdAt\` ASC, m.\`id\` ASC`,
        [organizationId],
      );
      return rows.map(mapMemberWithUserRow);
    },
  };
}
