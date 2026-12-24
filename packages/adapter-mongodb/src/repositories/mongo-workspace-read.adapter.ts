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
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapFolderSummary,
  mapMemberSummary,
  mapProjectSummary,
  mapUserProfileSummary,
  sessionOptions,
  type FolderDoc,
  type MemberDoc,
  type ProjectDoc,
  type UserDoc,
} from './types.js';

export function createMongoMembershipReadPort(
  db: Db,
  session?: ClientSession,
): MembershipReadPort {
  const collection = db.collection<MemberDoc>(MONGO_COLLECTIONS.members);
  return {
    async findMember(organizationId, userId): Promise<MemberSummary | null> {
      const doc = await collection.findOne(
        { organizationId, userId },
        sessionOptions(session),
      );
      return doc ? mapMemberSummary(doc) : null;
    },

    async listMembers(organizationId): Promise<MemberSummary[]> {
      const docs = await collection
        .find({ organizationId }, sessionOptions(session))
        .toArray();
      return docs.map(mapMemberSummary);
    },
  };
}

export function createMongoProjectReadPort(
  db: Db,
  session?: ClientSession,
): ProjectReadPort {
  const collection = db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects);
  return {
    async findById(projectId): Promise<ProjectSummary | null> {
      const doc = await collection.findOne(
        { _id: projectId },
        sessionOptions(session),
      );
      return doc ? mapProjectSummary(doc) : null;
    },

    async hardDelete(projectId): Promise<void> {
      await collection.deleteOne({ _id: projectId }, sessionOptions(session));
    },

    async deleteDeletedByAuthor(authorId): Promise<number> {
      const result = await collection.deleteMany(
        { authorId, deletedAt: { $ne: null } },
        sessionOptions(session),
      );
      return result.deletedCount;
    },
  };
}

export function createMongoFolderReadPort(
  db: Db,
  session?: ClientSession,
): FolderReadPort {
  const folders = db.collection<FolderDoc>(MONGO_COLLECTIONS.folders);
  const projects = db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects);
  return {
    async findById(folderId): Promise<FolderSummary | null> {
      const doc = await folders.findOne(
        { _id: folderId },
        sessionOptions(session),
      );
      if (!doc) {
        return null;
      }
      const projectDoc = await projects.findOne(
        { _id: doc.projectId },
        sessionOptions(session),
      );
      return mapFolderSummary(doc, projectDoc ? mapProjectSummary(projectDoc) : null);
    },

    async hardDelete(folderId): Promise<void> {
      await folders.deleteOne({ _id: folderId }, sessionOptions(session));
    },

    async deleteDeletedByAuthor(authorId): Promise<number> {
      const result = await folders.deleteMany(
        { authorId, deletedAt: { $ne: null } },
        sessionOptions(session),
      );
      return result.deletedCount;
    },
  };
}

export function createMongoUserProfilePort(
  db: Db,
  clock: ClockPort,
  session?: ClientSession,
): UserProfilePort {
  const collection = db.collection<UserDoc>(MONGO_COLLECTIONS.users);
  return {
    async findById(userId): Promise<UserProfileSummary | null> {
      const doc = await collection.findOne(
        { _id: userId },
        sessionOptions(session),
      );
      return doc ? mapUserProfileSummary(doc) : null;
    },

    async updateImage(userId, imageUrl): Promise<void> {
      await collection.updateOne(
        { _id: userId },
        { $set: { image: imageUrl, updatedAt: clock.now() } },
        sessionOptions(session),
      );
    },
  };
}
