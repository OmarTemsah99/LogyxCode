import { z } from 'zod';
import { NotFoundError, UnauthorizedError } from '../../errors/domain-errors.js';
import type { UserEntity } from '../../domain/entities.js';
import type { LogyxPlugin } from '../../kernel/types.js';

const getUserInputSchema = z.object({
  id: z.string().min(1).optional(),
  email: z.string().min(1).optional(),
});

const listUsersInputSchema = z.object({
  skip: z.number().int().min(0).optional(),
  take: z.number().int().min(1).optional(),
  id: z.string().min(1).optional(),
  email: z.string().min(1).optional(),
  name: z.string().optional(),
  orderByCreatedAt: z.enum(['asc', 'desc']).optional(),
});

const createUserInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().nullable().optional(),
  email: z.string().min(1),
  emailVerified: z.boolean().optional(),
  image: z.string().nullable().optional(),
  settings: z.string().nullable().optional(),
});

const updateUserInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().nullable().optional(),
  email: z.string().min(1).optional(),
  emailVerified: z.boolean().optional(),
  image: z.string().nullable().optional(),
  settings: z.string().nullable().optional(),
});

const userIdInputSchema = z.object({
  id: z.string().min(1),
});

export function createUsersPlugin(): LogyxPlugin {
  return {
    id: 'core.users',
    name: 'Logyx Users',
    version: '0.1.0',
    permissions: ['persistence:users'],
    setup(ctx): void {
      const { users } = ctx.adapters.repos;

      ctx.registerQuery<z.infer<typeof getUserInputSchema>, UserEntity | null>({
        name: 'users.get',
        inputSchema: getUserInputSchema,
        handler: async (input) => {
          if (input.id) {
            return users.findById(input.id);
          }
          if (input.email) {
            return users.findByEmail(input.email);
          }
          return null;
        },
      });

      ctx.registerQuery<z.infer<typeof listUsersInputSchema>, UserEntity[]>({
        name: 'users.list',
        inputSchema: listUsersInputSchema,
        handler: async (input) => users.list(input),
      });

      ctx.registerCommand<z.infer<typeof createUserInputSchema>, UserEntity>({
        name: 'users.create',
        inputSchema: createUserInputSchema,
        syncEntity: 'user',
        handler: async (input) => users.create(input),
      });

      ctx.registerCommand<z.infer<typeof updateUserInputSchema>, UserEntity>({
        name: 'users.updateSelf',
        inputSchema: updateUserInputSchema,
        handler: async (input, actor) => {
          if (input.id !== actor.userId) {
            throw new UnauthorizedError(
              'Unauthorized: You can only update your own user profile',
            );
          }
          const { id, ...patch } = input;
          return users.update(id, patch);
        },
      });

      ctx.registerCommand<z.infer<typeof updateUserInputSchema>, UserEntity>({
        name: 'users.update',
        inputSchema: updateUserInputSchema,
        handler: async (input) => {
          const { id, ...patch } = input;
          return users.update(id, patch);
        },
      });

      ctx.registerCommand<z.infer<typeof userIdInputSchema>, UserEntity>({
        name: 'users.deleteSelf',
        inputSchema: userIdInputSchema,
        handler: async (input, actor) => {
          if (input.id !== actor.userId) {
            throw new UnauthorizedError(
              'Unauthorized: You can only delete your own user profile',
            );
          }
          const deleted = await users.delete(input.id);
          if (!deleted) {
            throw new NotFoundError('User not found');
          }
          return deleted;
        },
      });

      ctx.registerCommand<z.infer<typeof userIdInputSchema>, UserEntity>({
        name: 'users.delete',
        inputSchema: userIdInputSchema,
        handler: async (input) => {
          const deleted = await users.delete(input.id);
          if (!deleted) {
            throw new NotFoundError('User not found');
          }
          return deleted;
        },
      });
    },
  };
}
