import type { MemberWithUser, OrganizationEntity } from '../domain/entities.js';
import type { MembershipReadPort } from './workspace-read.port.js';

export interface OrganizationRepository {
  findById(id: string): Promise<OrganizationEntity | null>;
  listByUserId(userId: string): Promise<OrganizationEntity[]>;
  updateMetadata(id: string, metadata: string | null): Promise<OrganizationEntity>;
  delete(id: string): Promise<OrganizationEntity | null>;
}

export interface MembershipRepository extends MembershipReadPort {
  findMember(organizationId: string, userId: string): Promise<MemberWithUser | null>;
  listMembers(organizationId: string): Promise<MemberWithUser[]>;
}
