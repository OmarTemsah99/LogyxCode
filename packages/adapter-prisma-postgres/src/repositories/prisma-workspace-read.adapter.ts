import type {
  FolderSummary,
  MemberSummary,
  ProjectSummary,
  UserProfileSummary,
} from '@logyx/core/domain';
import type {
  FolderReadPort,
  MembershipReadPort,
  ProjectReadPort,
  UserProfilePort,
} from '@logyx/core/ports';
import {
  mapFolderSummary,
  mapMemberSummary,
  mapProjectSummary,
  mapUserProfile,
  toCount,
} from '../types/mappers.js';
import {
  deleteOne,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

export function createPrismaMembershipReadAdapter(
  client: Prisma8ClientLike,
): MembershipReadPort {
  return {
    async findMember(
      organizationId: string,
      userId: string,
    ): Promise<MemberSummary | null> {
      const row = await client.orm.public.Member.where({
        organizationId,
        userId,
      }).first();
      return mapMemberSummary(row);
    },

    async listMembers(organizationId: string): Promise<MemberSummary[]> {
      const rows =
        (await client.orm.public.Member.where({ organizationId }).all()) ?? [];
      const members: MemberSummary[] = [];
      for (const row of rows) {
        const mapped = mapMemberSummary(row);
        if (mapped) {
          members.push(mapped);
        }
      }
      return members;
    },
  };
}

export function createPrismaProjectReadAdapter(
  client: Prisma8ClientLike,
): ProjectReadPort {
  return {
    async findById(projectId: string): Promise<ProjectSummary | null> {
      const row = await client.orm.public.Project.where({
        id: projectId,
      }).first();
      return mapProjectSummary(row);
    },

    async hardDelete(projectId: string): Promise<void> {
      await deleteOne(client.orm.public.Project.where({ id: projectId }));
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await client.orm.public.Project.where((p) =>
        p.authorId.eq(authorId),
      )
        .where((p) => p.deletedAt.isNotNull())
        .deleteAll();
      return toCount(result);
    },
  };
}

export function createPrismaFolderReadAdapter(
  client: Prisma8ClientLike,
): FolderReadPort {
  return {
    async findById(folderId: string): Promise<FolderSummary | null> {
      const row = await client.orm.public.Folder.where({ id: folderId })
        .include('project')
        .first();
      return mapFolderSummary(row);
    },

    async hardDelete(folderId: string): Promise<void> {
      await deleteOne(client.orm.public.Folder.where({ id: folderId }));
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await client.orm.public.Folder.where((f) =>
        f.authorId.eq(authorId),
      )
        .where((f) => f.deletedAt.isNotNull())
        .deleteAll();
      return toCount(result);
    },
  };
}

export function createPrismaUserProfileAdapter(
  client: Prisma8ClientLike,
): UserProfilePort {
  return {
    async findById(userId: string): Promise<UserProfileSummary | null> {
      const row = await client.orm.public.User.where({ id: userId }).first();
      return mapUserProfile(row);
    },

    async updateImage(userId: string, imageUrl: string | null): Promise<void> {
      await updateOne(client.orm.public.User.where({ id: userId }), {
        image: imageUrl,
      });
    },
  };
}
