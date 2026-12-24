import type { ApiKeyEntity, ApiKeyWithUser } from '../domain/entities.js';

export interface CreateApiKeyRecordInput {
  name: string;
  keyHash: string;
  prefix: string;
  userId: string;
  expiresAt?: Date | null;
}

export interface ApiKeyRepository {
  create(input: CreateApiKeyRecordInput): Promise<ApiKeyEntity>;
  listByUser(userId: string): Promise<ApiKeyEntity[]>;
  findByIdAndUser(id: string, userId: string): Promise<ApiKeyEntity | null>;
  findByKeyHashWithUser(keyHash: string): Promise<ApiKeyWithUser | null>;
  deleteById(id: string): Promise<void>;
}
