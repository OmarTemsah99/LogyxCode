import type { ActorContext } from '@logyx/core';
import {
  buildSchema,
  execute as graphqlExecute,
  subscribe as graphqlSubscribe,
  isObjectType,
  isScalarType,
  type DocumentNode,
  type FormattedExecutionResult,
  type GraphQLField,
  type GraphQLSchema,
} from 'graphql';
import {
  createLocalGraphQLContext,
  LocalPresenceStore,
  mapDomainErrorToGraphQL,
  type AnyFieldResolver,
  type AnySubscriptionResolver,
  type LocalGraphQLContext,
} from './context.js';
import { LOCAL_GRAPHQL_RESOLVERS } from './resolvers/index.js';
import { SCALAR_CONFIGS } from './scalars.js';
import { LOGYX_GRAPHQL_SDL } from './schema-sdl.js';
import type { DesktopRuntime } from '../core/index.js';

export interface LocalGraphQLRequest {
  readonly document: DocumentNode;
  readonly variables?: Readonly<Record<string, unknown>>;
  readonly operationName?: string;
  readonly workspaceId?: string;
  readonly actor?: ActorContext;
}

export interface LocalGraphQLExecutorOptions {
  readonly schema?: GraphQLSchema;
  readonly presenceState?: LocalPresenceStore;
}

export interface LocalGraphQLExecutor {
  readonly schema: GraphQLSchema;
  execute(request: LocalGraphQLRequest): Promise<FormattedExecutionResult>;
  subscribe(
    request: LocalGraphQLRequest,
  ): Promise<
    AsyncIterableIterator<FormattedExecutionResult> | FormattedExecutionResult
  >;
}

function attachFieldResolvers(
  fields: Record<string, GraphQLField<unknown, LocalGraphQLContext>>,
  resolvers: Readonly<Record<string, AnyFieldResolver>> | undefined,
): void {
  if (!resolvers) {
    return;
  }
  for (const [fieldName, resolver] of Object.entries(resolvers)) {
    const field = fields[fieldName];
    if (!field) {
      continue;
    }
    field.resolve = (source, args, context) => resolver(source, args, context);
  }
}

function attachSubscriptionResolvers(
  fields: Record<string, GraphQLField<unknown, LocalGraphQLContext>>,
  resolvers: Readonly<Record<string, AnySubscriptionResolver>> | undefined,
): void {
  if (!resolvers) {
    return;
  }
  for (const [fieldName, resolver] of Object.entries(resolvers)) {
    const field = fields[fieldName];
    if (!field) {
      continue;
    }
    field.subscribe = (source, args, context) =>
      resolver.subscribe(source, args, context);
    if (resolver.resolve) {
      const resolveFn = resolver.resolve;
      field.resolve = (payload, args, context) =>
        resolveFn(payload, args, context);
    }
  }
}

function attachScalarConfigs(schema: GraphQLSchema): void {
  for (const [scalarName, config] of Object.entries(SCALAR_CONFIGS)) {
    const type = schema.getType(scalarName);
    if (!type || !isScalarType(type)) {
      continue;
    }
    type.serialize = config.serialize;
    type.parseValue = config.parseValue;
    type.parseLiteral = config.parseLiteral;
  }
}

function formatExecutionResult(result: {
  readonly data?: Record<string, unknown> | null;
  readonly errors?: ReadonlyArray<unknown>;
  readonly extensions?: Record<string, unknown>;
}): FormattedExecutionResult {
  const formatted: FormattedExecutionResult = {};
  if (result.data !== undefined) {
    formatted.data = result.data;
  }
  if (result.errors && result.errors.length > 0) {
    formatted.errors = result.errors.map((err) =>
      mapDomainErrorToGraphQL(err).toJSON(),
    );
  }
  if (result.extensions) {
    formatted.extensions = result.extensions;
  }
  return formatted;
}

function isAsyncIterable<T>(value: unknown): value is AsyncIterableIterator<T> {
  return (
    value !== null &&
    typeof value === 'object' &&
    Symbol.asyncIterator in value &&
    typeof (value as AsyncIterableIterator<unknown>).next === 'function'
  );
}

let cachedDefaultSchema: GraphQLSchema | null = null;

export function buildLocalGraphQLSchema(): GraphQLSchema {
  const schema = buildSchema(LOGYX_GRAPHQL_SDL);
  attachScalarConfigs(schema);

  const queryType = schema.getQueryType();
  if (queryType && isObjectType(queryType)) {
    attachFieldResolvers(queryType.getFields(), LOCAL_GRAPHQL_RESOLVERS.Query);
  }

  const mutationType = schema.getMutationType();
  if (mutationType && isObjectType(mutationType)) {
    attachFieldResolvers(
      mutationType.getFields(),
      LOCAL_GRAPHQL_RESOLVERS.Mutation,
    );
  }

  const subscriptionType = schema.getSubscriptionType();
  if (subscriptionType && isObjectType(subscriptionType)) {
    attachSubscriptionResolvers(
      subscriptionType.getFields(),
      LOCAL_GRAPHQL_RESOLVERS.Subscription,
    );
  }

  for (const [typeName, resolvers] of Object.entries(
    LOCAL_GRAPHQL_RESOLVERS.Types,
  )) {
    const type = schema.getType(typeName);
    if (type && isObjectType(type)) {
      attachFieldResolvers(type.getFields(), resolvers);
    }
  }

  return schema;
}

function getDefaultSchema(): GraphQLSchema {
  if (!cachedDefaultSchema) {
    cachedDefaultSchema = buildLocalGraphQLSchema();
  }
  return cachedDefaultSchema;
}

function wrapFormattedIterator(
  source: AsyncIterableIterator<{
    readonly data?: Record<string, unknown> | null;
    readonly errors?: ReadonlyArray<unknown>;
    readonly extensions?: Record<string, unknown>;
  }>,
): AsyncIterableIterator<FormattedExecutionResult> {
  return {
    async next(): Promise<IteratorResult<FormattedExecutionResult>> {
      const step = await source.next();
      if (step.done) {
        return { value: undefined, done: true };
      }
      return { value: formatExecutionResult(step.value), done: false };
    },
    async return(): Promise<IteratorResult<FormattedExecutionResult>> {
      if (source.return) {
        await source.return();
      }
      return { value: undefined, done: true };
    },
    async throw(
      error?: unknown,
    ): Promise<IteratorResult<FormattedExecutionResult>> {
      if (source.throw) {
        await source.throw(error);
      }
      throw error;
    },
    [Symbol.asyncIterator](): AsyncIterableIterator<FormattedExecutionResult> {
      return this;
    },
  };
}

export function createLocalGraphQLExecutor(
  runtime: DesktopRuntime,
  options?: LocalGraphQLExecutorOptions,
): LocalGraphQLExecutor {
  const schema = options?.schema ?? getDefaultSchema();
  const presenceState = options?.presenceState ?? new LocalPresenceStore();

  return {
    schema,
    async execute(
      request: LocalGraphQLRequest,
    ): Promise<FormattedExecutionResult> {
      const contextValue = createLocalGraphQLContext(runtime, {
        workspaceId: request.workspaceId,
        actor: request.actor,
        presenceState,
      });
      const result = await graphqlExecute({
        schema,
        document: request.document,
        variableValues: request.variables,
        operationName: request.operationName,
        contextValue,
      });
      return formatExecutionResult(result);
    },
    async subscribe(
      request: LocalGraphQLRequest,
    ): Promise<
      AsyncIterableIterator<FormattedExecutionResult> | FormattedExecutionResult
    > {
      const contextValue = createLocalGraphQLContext(runtime, {
        workspaceId: request.workspaceId,
        actor: request.actor,
        presenceState,
      });
      const result = await graphqlSubscribe({
        schema,
        document: request.document,
        variableValues: request.variables,
        operationName: request.operationName,
        contextValue,
      });
      if (isAsyncIterable<Record<string, unknown>>(result)) {
        return wrapFormattedIterator(result);
      }
      return formatExecutionResult(
        result as {
          readonly data?: Record<string, unknown> | null;
          readonly errors?: ReadonlyArray<unknown>;
          readonly extensions?: Record<string, unknown>;
        },
      );
    },
  };
}
