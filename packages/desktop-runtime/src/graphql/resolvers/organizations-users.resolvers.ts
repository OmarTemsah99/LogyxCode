import type {
  MemberWithUser,
  OrganizationEntity,
  UserEntity,
  WorkspacePlanStatus,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import { isManagedCloudHost } from '../../core/cloud-auth.client.js';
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

async function resolveWorkspacePlanStatus(
  workspaceId: string,
  context: LocalGraphQLContext,
): Promise<WorkspacePlanStatus> {
  const syncConfig = await context.runtime.getSyncConfig();
  if (
    !syncConfig.cloudWorkspaceId ||
    !isManagedCloudHost(syncConfig.serverUrl)
  ) {
    return buildLocalUnlimitedPlanStatus(workspaceId);
  }
  const actor = toActorForWorkspace(context, workspaceId);
  return runKernelQuery<WorkspacePlanStatus>(
    context,
    'organizations.getPlanStatus',
    {
      workspaceId,
      sessionUser: {
        id: actor.userId,
        email: actor.email ?? null,
        emailVerified: Boolean(actor.emailVerified),
      },
    },
    actor,
  );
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
      context,
    ): Promise<WorkspacePlanStatus> =>
      resolveWorkspacePlanStatus(String(args.workspaceId), context),
    users: (): never =>
      throwRestricted('Access to user directory is restricted.'),
    user: (): never => throwRestricted('Direct user lookup is restricted.'),
    installedPlugins: (_parent, _args, context): unknown =>
      context.runtime.kernel.listPlugins(),
    queryPlugin: (_parent, args, context): Promise<unknown> =>
      runKernelQuery<unknown>(
        context,
        String(args.query),
        args.input ?? {},
      ),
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
    executePluginCommand: (_parent, args, context): Promise<unknown> =>
      runKernelCommand<unknown>(
        context,
        String(args.command),
        args.input ?? {},
      ),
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
