import type {
  MemberWithUser,
  OrganizationEntity,
  UserEntity,
  WorkspacePlanStatus,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import {
  runKernelCommand,
  runKernelQuery,
  toActorForWorkspace,
  type LocalGraphQLContext,
  type ResolverModule,
} from '../context.js';

export const LOCAL_UNLIMITED_QUOTA = 1_000_000;

export function buildLocalUnlimitedPlanStatus(
  workspaceId: string,
): WorkspacePlanStatus {
  return {
    workspaceId,
    tier: 'LOCAL_UNLIMITED' as WorkspacePlanStatus['tier'],
    isFounderUnlimited: false,
    isTrialActive: false,
    trialDaysRemaining: 0,
    trialEndsAt: null,
    maxProjects: LOCAL_UNLIMITED_QUOTA,
    maxDocuments: LOCAL_UNLIMITED_QUOTA,
    maxCanvasElements: LOCAL_UNLIMITED_QUOTA,
    mcpWriteEnabled: true,
  };
}

interface CurrentUserShape {
  readonly id: string;
  readonly email: string;
  readonly name: string | null;
  readonly image: string | null;
}

interface UpdateUserInputShape {
  readonly id: string;
  readonly name?: string;
  readonly email?: string;
}

async function resolveCurrentUser(
  context: LocalGraphQLContext,
): Promise<CurrentUserShape> {
  const user = await context.runtime.persistence.repositories.users.findById(
    context.actor.userId,
  );
  return {
    id: context.actor.userId,
    email: user?.email ?? context.actor.email ?? '',
    name: user?.name ?? context.actor.name ?? null,
    image: user?.image ?? null,
  };
}

function resolveWorkspacePlanStatus(
  workspaceId: string,
): Promise<WorkspacePlanStatus> {
  return Promise.resolve(buildLocalUnlimitedPlanStatus(workspaceId));
}

function throwRestricted(message: string): never {
  throw new GraphQLError(message, {
    extensions: { code: 'FORBIDDEN' },
  });
}

function throwCloudOnlyAuth(operation: string): never {
  throw new GraphQLError(
    `${operation} is only available when signed in to LogyxCode Cloud`,
    { extensions: { code: 'BAD_REQUEST' } },
  );
}

const MISSING_PLUGIN_IPC_RE =
  /(?:unhandled|unexpected)(?:\s+mock)?(?:\s+ipc)?(?:\s+(?:command|cmd))?:\s*plugins_(?:read_entry|set_enabled)\b|command\s+plugins_(?:read_entry|set_enabled)\s+not\s+found|plugins_(?:read_entry|set_enabled)\b.*not\s+(?:supported|implemented)/i;

function isMissingPluginIpcError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return MISSING_PLUGIN_IPC_RE.test(message);
}

export const organizationsUsersResolvers: ResolverModule = {
  Query: {
    hello: (): string => 'Hello World!',
    helloUser: (_parent, args): string => `Hello ${String(args.name ?? '')}!`,
    me: (_parent, _args, context): Promise<CurrentUserShape> =>
      resolveCurrentUser(context),
    myOrganizations: (_parent, _args, context): Promise<OrganizationEntity[]> =>
      runKernelQuery<OrganizationEntity[]>(context, 'organizations.listMine', {}),
    organization: (
      _parent,
      args,
      context,
    ): Promise<OrganizationEntity | null> =>
      runKernelQuery<OrganizationEntity | null>(context, 'organizations.getById', {
        id: String(args.id),
      }),
    workspaceMembers: (_parent, args, context): Promise<MemberWithUser[]> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<MemberWithUser[]>(
        context,
        'organizations.listMembers',
        { organizationId: workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
    workspacePlanStatus: (
      _parent,
      args,
    ): Promise<WorkspacePlanStatus> =>
      resolveWorkspacePlanStatus(String(args.workspaceId)),
    users: (): never =>
      throwRestricted('Access to user directory is restricted.'),
    user: (): never => throwRestricted('Direct user lookup is restricted.'),
    installedPlugins: (_parent, _args, context): unknown =>
      context.runtime.kernel.listPlugins().map((plugin) => ({
        ...plugin,
        description: plugin.description ?? null,
        author: plugin.author ?? null,
      })),
    queryPlugin: (_parent, args, context): Promise<unknown> => {
      const pluginId = String(args.pluginId);
      const query = String(args.query);
      const plugin = context.runtime.kernel
        .listPlugins()
        .find((entry) => entry.id === pluginId);
      if (!plugin) {
        throw new GraphQLError(`Plugin '${pluginId}' is not installed`, {
          extensions: { code: 'NOT_FOUND' },
        });
      }
      if (!plugin.enabled) {
        throw new GraphQLError(`Plugin '${pluginId}' is disabled`, {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      if (!plugin.queries.includes(query)) {
        throw new GraphQLError(
          `Query '${query}' does not belong to plugin '${pluginId}'`,
          { extensions: { code: 'FORBIDDEN' } },
        );
      }
      return runKernelQuery<unknown>(context, query, args.input ?? {});
    },
  },
  Mutation: {
    deleteOrganization: (
      _parent,
      args,
      context,
    ): Promise<OrganizationEntity> => {
      const workspaceId = String(args.workspaceId);
      return runKernelCommand<OrganizationEntity>(
        context,
        'organizations.delete',
        { id: workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
    updateUser: (_parent, args, context): Promise<UserEntity> => {
      const input = args.updateUserInput as UpdateUserInputShape;
      return runKernelCommand<UserEntity>(context, 'users.updateSelf', {
        id: input.id,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
      });
    },
    removeUser: (_parent, args, context): Promise<UserEntity> =>
      runKernelCommand<UserEntity>(context, 'users.deleteSelf', {
        id: String(args.id),
      }),
    executePluginCommand: (_parent, args, context): Promise<unknown> => {
      const pluginId = String(args.pluginId);
      const command = String(args.command);
      const plugin = context.runtime.kernel
        .listPlugins()
        .find((entry) => entry.id === pluginId);
      if (!plugin) {
        throw new GraphQLError(`Plugin '${pluginId}' is not installed`, {
          extensions: { code: 'NOT_FOUND' },
        });
      }
      if (!plugin.enabled) {
        throw new GraphQLError(`Plugin '${pluginId}' is disabled`, {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      if (!plugin.commands.includes(command)) {
        throw new GraphQLError(
          `Command '${command}' does not belong to plugin '${pluginId}'`,
          { extensions: { code: 'FORBIDDEN' } },
        );
      }
      return runKernelCommand<unknown>(context, command, args.input ?? {});
    },
    setPluginEnabled: async (_parent, args, context): Promise<unknown> => {
      const pluginId = String(args.pluginId);
      const enabled = args.enabled === true;
      if (pluginId.startsWith('core.')) {
        throw new GraphQLError(
          `Built-in core plugin '${pluginId}' cannot be toggled`,
          { extensions: { code: 'FORBIDDEN' } },
        );
      }
      const existing = context.runtime.kernel
        .listPlugins()
        .find((entry) => entry.id === pluginId);
      if (!existing) {
        throw new GraphQLError(`Plugin '${pluginId}' is not installed`, {
          extensions: { code: 'NOT_FOUND' },
        });
      }
      try {
        const updated = await context.runtime.pluginManager.setPluginEnabled(
          pluginId,
          enabled,
        );
        return {
          ...updated,
          description: updated.description ?? null,
          author: updated.author ?? null,
        };
      } catch (error) {
        if (!isMissingPluginIpcError(error)) {
          throw new GraphQLError(
            error instanceof Error ? error.message : String(error),
            { extensions: { code: 'FORBIDDEN' } },
          );
        }
        if (enabled) {
          await context.runtime.kernel.enablePlugin(pluginId);
        } else {
          await context.runtime.kernel.disablePlugin(pluginId);
        }
        const refreshed = context.runtime.kernel
          .listPlugins()
          .find((entry) => entry.id === pluginId)!;
        return {
          ...refreshed,
          description: refreshed.description ?? null,
          author: refreshed.author ?? null,
        };
      }
    },
    uninstallPlugin: async (_parent, args, context): Promise<boolean> => {
      const pluginId = String(args.pluginId);
      if (pluginId.startsWith('core.')) {
        throw new GraphQLError(
          `Built-in core plugin '${pluginId}' cannot be uninstalled`,
          { extensions: { code: 'FORBIDDEN' } },
        );
      }
      const existing = context.runtime.kernel
        .listPlugins()
        .find((entry) => entry.id === pluginId);
      if (!existing) {
        throw new GraphQLError(`Plugin '${pluginId}' is not installed`, {
          extensions: { code: 'NOT_FOUND' },
        });
      }
      try {
        await context.runtime.pluginManager.uninstallPlugin(pluginId);
      } catch {
        await context.runtime.kernel.unregisterPlugin(pluginId);
      }
      return true;
    },
    forgotPassword: (): never => throwCloudOnlyAuth('forgotPassword'),
    resetPassword: (): never => throwCloudOnlyAuth('resetPassword'),
    resendVerificationEmail: (): never =>
      throwCloudOnlyAuth('resendVerificationEmail'),
  },
  Types: {
    MemberEntity: {
      user: async (parent, _args, context): Promise<unknown> => {
        const member = parent as MemberWithUser;
        if (member.user) {
          return member.user;
        }
        return context.runtime.persistence.repositories.users.findById(
          member.userId,
        );
      },
    },
  },
};
