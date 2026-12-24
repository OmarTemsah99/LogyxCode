import type {
  FolderSummary,
  MemberSummary,
  ProjectSummary,
  UserProfileSummary,
} from '@logyx/core/domain';
import type {
  ClockPort,
  FolderReadPort,
  MembershipReadPort,
  ProjectReadPort,
  UserProfilePort,
} from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  mapProjectSummary,
  parseNullableDate,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface MemberRow {
  id: string;
  organizationId: string;
  userId: string;
  role: string | null;
}

interface ProjectRow {
  id: string;
  organizationId: string;
  name: string;
  authorId: string;
  deletedAt: MysqlDateValue | null;
}

interface FolderJoinedRow {
  id: string;
  projectId: string;
  name: string;
  authorId: string;
  deletedAt: MysqlDateValue | null;
  p_id: string | null;
  p_orgId: string | null;
  p_name: string | null;
  p_authorId: string | null;
  p_deletedAt: MysqlDateValue | null;
}

interface UserRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
}

export function createMysqlMembershipReadPort(
  executor: MysqlExecutor,
): MembershipReadPort {
  return {
    async findMember(organizationId, userId): Promise<MemberSummary | null> {
      const rows = await executor.query<MemberRow>(
        'SELECT `id`, `organizationId`, `userId`, `role` FROM `Member` WHERE `organizationId` = ? AND `userId` = ? LIMIT 1',
        [organizationId, userId],
      );
      return rows[0] ?? null;
    },

    async listMembers(organizationId): Promise<MemberSummary[]> {
      return executor.query<MemberRow>(
        'SELECT `id`, `organizationId`, `userId`, `role` FROM `Member` WHERE `organizationId` = ?',
        [organizationId],
      );
    },
  };
}

export function createMysqlProjectReadPort(
  executor: MysqlExecutor,
): ProjectReadPort {
  return {
    async findById(projectId): Promise<ProjectSummary | null> {
      const rows = await executor.query<ProjectRow>(
        'SELECT `id`, `organizationId`, `name`, `authorId`, `deletedAt` FROM `Project` WHERE `id` = ? LIMIT 1',
        [projectId],
      );
      const row = rows[0];
      if (!row) {
        return null;
      }
      return {
        id: row.id,
        organizationId: row.organizationId,
        name: row.name,
        authorId: row.authorId,
        deletedAt: parseNullableDate(row.deletedAt),
      };
    },

    async hardDelete(projectId): Promise<void> {
      await executor.execute('DELETE FROM `Project` WHERE `id` = ?', [projectId]);
    },

    async deleteDeletedByAuthor(authorId): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM `Project` WHERE `authorId` = ? AND `deletedAt` IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },
  };
}

export function createMysqlFolderReadPort(
  executor: MysqlExecutor,
): FolderReadPort {
  return {
    async findById(folderId): Promise<FolderSummary | null> {
      const rows = await executor.query<FolderJoinedRow>(
        `SELECT
           f.\`id\`, f.\`projectId\`, f.\`name\`, f.\`authorId\`, f.\`deletedAt\`,
           p.\`id\` AS \`p_id\`, p.\`organizationId\` AS \`p_orgId\`, p.\`name\` AS \`p_name\`,
           p.\`authorId\` AS \`p_authorId\`, p.\`deletedAt\` AS \`p_deletedAt\`
         FROM \`Folder\` f
         LEFT JOIN \`Project\` p ON p.\`id\` = f.\`projectId\`
         WHERE f.\`id\` = ?
         LIMIT 1`,
        [folderId],
      );
      const row = rows[0];
      if (!row) {
        return null;
      }
      return {
        id: row.id,
        projectId: row.projectId,
        name: row.name,
        authorId: row.authorId,
        deletedAt: parseNullableDate(row.deletedAt),
        project: mapProjectSummary(
          row.p_id,
          row.p_orgId,
          row.p_name,
          row.p_authorId,
          row.p_deletedAt,
        ),
      };
    },

    async hardDelete(folderId): Promise<void> {
      await executor.execute('DELETE FROM `Folder` WHERE `id` = ?', [folderId]);
    },

    async deleteDeletedByAuthor(authorId): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM `Folder` WHERE `authorId` = ? AND `deletedAt` IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },
  };
}

export function createMysqlUserProfilePort(
  executor: MysqlExecutor,
  clock: ClockPort,
): UserProfilePort {
  return {
    async findById(userId): Promise<UserProfileSummary | null> {
      const rows = await executor.query<UserRow>(
        'SELECT `id`, `name`, `email`, `image` FROM `User` WHERE `id` = ? LIMIT 1',
        [userId],
      );
      return rows[0] ?? null;
    },

    async updateImage(userId, imageUrl): Promise<void> {
      await executor.execute(
        'UPDATE `User` SET `image` = ?, `updatedAt` = ? WHERE `id` = ?',
        [imageUrl, toIso(clock.now()), userId],
      );
    },
  };
}
