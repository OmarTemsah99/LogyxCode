import type { UserEntity } from '../domain/entities.js';
import type { UserProfilePort } from './workspace-read.port.js';

export interface ListUsersParams {
  skip?: number;
  take?: number;
  id?: string;
  email?: string;
  name?: string;
  orderByCreatedAt?: 'asc' | 'desc';
}

export interface CreateUserRecordInput {
  id?: string;
  name?: string | null;
  email: string;
  emailVerified?: boolean;
  image?: string | null;
  settings?: string | null;
}

export interface UpdateUserRecordInput {
  name?: string | null;
  email?: string;
  emailVerified?: boolean;
  image?: string | null;
  settings?: string | null;
}

export interface UserRepository extends UserProfilePort {
  findById(userId: string): Promise<UserEntity | null>;
  findByEmail(email: string): Promise<UserEntity | null>;
  list(params?: ListUsersParams): Promise<UserEntity[]>;
  create(input: CreateUserRecordInput): Promise<UserEntity>;
  update(userId: string, patch: UpdateUserRecordInput): Promise<UserEntity>;
  updateImage(userId: string, imageUrl: string | null): Promise<void>;
  delete(userId: string): Promise<UserEntity | null>;
}
