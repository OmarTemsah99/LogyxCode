import type { MemberWithUser, OrganizationEntity } from '@logyx/core/domain';
import type {
  MembershipRepository,
  OrganizationRepository,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  loadAuthorsById,
  mapMemberWithUser,
  mapOrganizationEntity,
  sessionOptions,
  type MemberDoc,
  type OrganizationDoc,
} from './types.js';

export function createMongoOrganizationRepository(
  db: Db,
  session?: ClientSession,
): OrganizationRepository {
  const organizations = db.collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations);
  const members = db.collection<MemberDoc>(MONGO_COLLECTIONS.members);
  const opts = sessionOptions(session);

  return {
    async findById(id): Promise<OrganizationEntity | null> {
      const doc = await organizations.findOne({ _id: id }, opts);
      return doc ? mapOrganizationEntity(doc) : null;
    },

    async listByUserId(userId): Promise<OrganizationEntity[]> {
      const memberDocs = await members
        .find({ userId }, opts)
        .sort({ createdAt: 1, _id: 1 })
        .toArray();
      if (memberDocs.length === 0) {
        return [];
      }
      const orgIds = [...new Set(memberDocs.map((member) => member.organizationId))];
      const orgDocs = await organizations.find({ _id: { $in: orgIds } }, opts).toArray();
      const orgMap = new Map<string, OrganizationEntity>(
        orgDocs.map((doc) => [doc._id, mapOrganizationEntity(doc)]),
      );
      const result: OrganizationEntity[] = [];
      for (const member of memberDocs) {
        const org = orgMap.get(member.organizationId);
        if (org) {
          result.push(org);
        }
      }
      return result;
    },

    async updateMetadata(id, metadata): Promise<OrganizationEntity> {
      const updated = await organizations.findOneAndUpdate(
        { _id: id },
        { $set: { metadata } },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`Organization ${id} not found`);
      }
      return mapOrganizationEntity(updated);
    },

    async delete(id): Promise<OrganizationEntity | null> {
      const deleted = await organizations.findOneAndDelete({ _id: id }, opts);
      return deleted ? mapOrganizationEntity(deleted) : null;
    },
  };
}

export function createMongoMembershipRepository(
  db: Db,
  session?: ClientSession,
): MembershipRepository {
  const collection = db.collection<MemberDoc>(MONGO_COLLECTIONS.members);
  const opts = sessionOptions(session);

  return {
    async findMember(organizationId, userId): Promise<MemberWithUser | null> {
      const doc = await collection.findOne({ organizationId, userId }, opts);
      if (!doc) {
        return null;
      }
      const users = await loadAuthorsById(db, [doc.userId], session);
      return mapMemberWithUser(doc, users.get(doc.userId) ?? null);
    },

    async listMembers(organizationId): Promise<MemberWithUser[]> {
      const docs = await collection
        .find({ organizationId }, opts)
        .sort({ createdAt: 1, _id: 1 })
        .toArray();
      if (docs.length === 0) {
        return [];
      }
      const users = await loadAuthorsById(
        db,
        docs.map((doc) => doc.userId),
        session,
      );
      return docs.map((doc) => mapMemberWithUser(doc, users.get(doc.userId) ?? null));
    },
  };
}
