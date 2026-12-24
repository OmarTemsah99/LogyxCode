import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type UserRecord = Scalars<Models.public_User>;

/**
 * UsersService provides basic CRUD operations for User entities.
 * User creation is typically handled by the Auth module.
 */
@Injectable()
export class UsersService {
  constructor(private prisma8: Prisma8Service) {}

  async user(where: { id?: string; email?: string }): Promise<UserRecord | null> {
    if (where.id) {
      return this.prisma8.orm.public.User.first({ id: where.id });
    }
    if (where.email) {
      return this.prisma8.orm.public.User.where((u) => u.email.eq(where.email!)).first();
    }
    return null;
  }

  async users(params: {
    skip?: number;
    take?: number;
    where?: { id?: string; email?: string; name?: string };
    orderBy?: { createdAt?: 'asc' | 'desc' };
  }): Promise<UserRecord[]> {
    const { skip, take, where, orderBy } = params;
    let query: any = this.prisma8.orm.public.User;
    if (where?.id) {
      query = query.where((u: any) => u.id.eq(where.id!));
    }
    if (where?.email) {
      query = query.where((u: any) => u.email.eq(where.email!));
    }
    if (orderBy?.createdAt === 'asc') {
      query = query.orderBy((u: any) => u.createdAt.asc());
    } else if (orderBy?.createdAt === 'desc') {
      query = query.orderBy((u: any) => u.createdAt.desc());
    }
    if (skip !== undefined) {
      query = query.offset(skip);
    }
    if (take !== undefined) {
      query = query.limit(take);
    }
    return query.all();
  }

  async createUser(data: any): Promise<UserRecord> {
    return (this.prisma8.orm.public.User as any).create(data);
  }

  async updateUser(params: {
    where: { id: string };
    data: any;
  }): Promise<UserRecord> {
    const { where, data } = params;
    return (this.prisma8.orm.public.User.where({ id: where.id }) as any).updateFirst(data);
  }

  async deleteUser(where: { id: string }): Promise<UserRecord> {
    return this.prisma8.orm.public.User.where({ id: where.id }).deleteFirst();
  }
}
