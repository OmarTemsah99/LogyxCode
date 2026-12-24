import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  CreateUserRecordInput,
  LogyxKernel,
  UpdateUserRecordInput,
  UserEntity,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type UserRecord = UserEntity;

export interface FindUsersParams {
  skip?: number;
  take?: number;
  where?: { id?: string; email?: string; name?: string };
  orderBy?: { createdAt?: 'asc' | 'desc' };
}

export interface UpdateUserParams {
  where: { id: string };
  data: UpdateUserRecordInput & { id?: string };
}

function createSystemActor(userId: string = 'system'): ActorContext {
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

/**
 * UsersService delegates user persistence operations to the core.users plugin.
 * User creation is typically handled by Better Auth.
 */
@Injectable()
export class UsersService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public async user(where: {
    id?: string;
    email?: string;
  }): Promise<UserRecord | null> {
    try {
      return await this.kernel.executeQuery<UserRecord | null>(
        'users.get',
        { id: where.id, email: where.email },
        createSystemActor(),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async users(params: FindUsersParams): Promise<UserRecord[]> {
    try {
      return await this.kernel.executeQuery<UserRecord[]>(
        'users.list',
        {
          skip: params.skip,
          take: params.take,
          id: params.where?.id,
          email: params.where?.email,
          name: params.where?.name,
          orderByCreatedAt: params.orderBy?.createdAt,
        },
        createSystemActor(),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async createUser(data: CreateUserRecordInput): Promise<UserRecord> {
    try {
      return await this.kernel.executeCommand<UserRecord>(
        'users.create',
        data,
        createSystemActor(),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async updateUser(
    params: UpdateUserParams,
    actor?: ActorContext | null,
  ): Promise<UserRecord> {
    const command = actor === undefined ? 'users.update' : 'users.updateSelf';
    const resolvedActor =
      actor === undefined ? createSystemActor(params.where.id) : actor;
    try {
      return await this.kernel.executeCommand<UserRecord>(
        command,
        { ...params.data, id: params.where.id },
        resolvedActor,
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async deleteUser(
    where: { id: string },
    actor?: ActorContext | null,
  ): Promise<UserRecord> {
    const command = actor === undefined ? 'users.delete' : 'users.deleteSelf';
    const resolvedActor =
      actor === undefined ? createSystemActor(where.id) : actor;
    try {
      return await this.kernel.executeCommand<UserRecord>(
        command,
        { id: where.id },
        resolvedActor,
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
