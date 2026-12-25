import {
  ForbiddenException,
  Inject,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLJSON } from 'graphql-type-json';
import {
  assertWorkspaceRole,
  type CoreRepositories,
  type LogyxKernel,
  type PluginInfo,
} from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from './actor-context.helper.js';
import { CORE_REPOSITORIES, LOGYX_KERNEL } from './core.tokens.js';
import { PluginInfoType } from './entities/plugin-info.entity.js';
import { mapDomainErrorToNest } from './error-mapper.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

function toPluginInfoType(plugin: PluginInfo): PluginInfoType {
  return {
    id: plugin.id,
    name: plugin.name,
    version: plugin.version,
    description: plugin.description ?? null,
    author: plugin.author ?? null,
    source: plugin.source,
    enabled: plugin.enabled,
    permissions: [...plugin.permissions],
    commands: [...plugin.commands],
    queries: [...plugin.queries],
  };
}

@UseGuards(CustomAuthGuard)
@Resolver()
export class PluginGatewayResolver {
  constructor(
    @Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel,
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  @Query(() => [PluginInfoType])
  public installedPlugins(): PluginInfoType[] {
    return this.kernel.listPlugins().map(toPluginInfoType);
  }

  @Query(() => GraphQLJSON, { nullable: true })
  public async queryPlugin(
    @Args('pluginId', { type: () => String }) pluginId: string,
    @Args('query', { type: () => String }) query: string,
    @Args('input', { type: () => GraphQLJSON, nullable: true }) input: unknown,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<unknown> {
    const plugin = this.assertPluginEnabled(pluginId);
    if (!plugin.queries.includes(query)) {
      throw new ForbiddenException(
        `Query '${query}' does not belong to plugin '${pluginId}'`,
      );
    }

    const actor = toActorContext(session, context?.req);
    try {
      return await this.kernel.executeQuery(query, input ?? {}, actor);
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  @Mutation(() => GraphQLJSON, { nullable: true })
  public async executePluginCommand(
    @Args('pluginId', { type: () => String }) pluginId: string,
    @Args('command', { type: () => String }) command: string,
    @Args('input', { type: () => GraphQLJSON, nullable: true }) input: unknown,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<unknown> {
    if (context?.req?.apiKeyReadOnly) {
      throw new ForbiddenException(
        'Read-only API keys (lyx_live_ro_) cannot execute write mutations',
      );
    }

    const plugin = this.assertPluginEnabled(pluginId);
    if (!plugin.commands.includes(command)) {
      throw new ForbiddenException(
        `Command '${command}' does not belong to plugin '${pluginId}'`,
      );
    }

    const actor = toActorContext(session, context?.req);
    try {
      return await this.kernel.executeCommand(command, input ?? {}, actor);
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  @Mutation(() => PluginInfoType)
  public async setPluginEnabled(
    @Args('pluginId', { type: () => String }) pluginId: string,
    @Args('enabled', { type: () => Boolean }) enabled: boolean,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<PluginInfoType> {
    await this.assertCanManageExternalPlugin(pluginId, session, context);
    const existing = this.findPluginOrThrow(pluginId);
    try {
      if (enabled) {
        await this.kernel.enablePlugin(existing.id);
      } else {
        await this.kernel.disablePlugin(existing.id);
      }
      return toPluginInfoType(this.findPluginOrThrow(existing.id));
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  @Mutation(() => Boolean)
  public async uninstallPlugin(
    @Args('pluginId', { type: () => String }) pluginId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<boolean> {
    await this.assertCanManageExternalPlugin(pluginId, session, context);
    this.findPluginOrThrow(pluginId);
    try {
      await this.kernel.unregisterPlugin(pluginId);
      return true;
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  private async assertCanManageExternalPlugin(
    pluginId: string,
    session: UserSession,
    context?: GraphQLRequestContext,
  ): Promise<void> {
    if (context?.req?.apiKeyReadOnly) {
      throw new ForbiddenException(
        'Read-only API keys (lyx_live_ro_) cannot modify installed plugins',
      );
    }
    const actor = toActorContext(session, context?.req);
    if (!actor.activeOrganizationId) {
      throw new ForbiddenException(
        'An active workspace is required to manage plugins',
      );
    }
    try {
      await assertWorkspaceRole(
        this.repos.memberships,
        actor.activeOrganizationId,
        actor,
        'admin',
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
    if (pluginId.startsWith('core.')) {
      throw new ForbiddenException(
        `Built-in core plugin '${pluginId}' cannot be toggled or uninstalled`,
      );
    }
  }

  private findPluginOrThrow(pluginId: string): PluginInfo {
    const plugin = this.kernel
      .listPlugins()
      .find((entry) => entry.id === pluginId);
    if (!plugin) {
      throw new NotFoundException(`Plugin '${pluginId}' is not installed`);
    }
    return plugin;
  }

  private assertPluginEnabled(pluginId: string): PluginInfo {
    const plugin = this.findPluginOrThrow(pluginId);
    if (!plugin.enabled) {
      throw new ForbiddenException(`Plugin '${pluginId}' is disabled`);
    }
    return plugin;
  }
}
