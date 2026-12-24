import {
  ForbiddenException,
  Inject,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLJSON } from 'graphql-type-json';
import type { LogyxKernel, PluginInfo } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from './actor-context.helper.js';
import { LOGYX_KERNEL } from './core.tokens.js';
import { PluginInfoType } from './entities/plugin-info.entity.js';
import { mapDomainErrorToNest } from './error-mapper.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

@UseGuards(CustomAuthGuard)
@Resolver()
export class PluginGatewayResolver {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  @Query(() => [PluginInfoType])
  public installedPlugins(): PluginInfoType[] {
    return this.kernel.listPlugins().map((plugin) => ({
      id: plugin.id,
      name: plugin.name,
      version: plugin.version,
      enabled: plugin.enabled,
      permissions: [...plugin.permissions],
      commands: [...plugin.commands],
      queries: [...plugin.queries],
    }));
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

  private assertPluginEnabled(pluginId: string): PluginInfo {
    const plugin = this.kernel
      .listPlugins()
      .find((entry) => entry.id === pluginId);
    if (!plugin) {
      throw new NotFoundException(`Plugin '${pluginId}' is not installed`);
    }
    if (!plugin.enabled) {
      throw new ForbiddenException(`Plugin '${pluginId}' is disabled`);
    }
    return plugin;
  }
}
