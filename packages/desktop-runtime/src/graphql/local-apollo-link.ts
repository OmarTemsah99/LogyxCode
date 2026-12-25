import { ApolloLink } from '@apollo/client';
import type { ActorContext } from '@logyx/core';
import type { GraphQLSchema } from 'graphql';
import { Observable, type Subscriber } from 'rxjs';
import {
  createLocalGraphQLExecutor,
  type LocalGraphQLExecutor,
} from './local-graphql-executor.js';
import type { DesktopRuntime } from '../core/index.js';

export interface LocalApolloLinkOptions {
  readonly schema?: GraphQLSchema;
  readonly workspaceId?: string;
  readonly actor?: ActorContext;
}

function isSubscriptionOperation(operation: ApolloLink.Operation): boolean {
  return operation.operationType === 'subscription';
}

function isAsyncIterator(
  value: unknown,
): value is AsyncIterableIterator<ApolloLink.Result> {
  return (
    value !== null &&
    typeof value === 'object' &&
    Symbol.asyncIterator in value &&
    typeof (value as AsyncIterableIterator<unknown>).next === 'function'
  );
}

function runSingleOperation(
  executorPromise: Promise<LocalGraphQLExecutor>,
  operation: ApolloLink.Operation,
  options: LocalApolloLinkOptions | undefined,
  observer: Subscriber<ApolloLink.Result>,
  isClosed: () => boolean,
): void {
  void executorPromise
    .then((executor) =>
      executor.execute({
        document: operation.query,
        variables: operation.variables,
        operationName: operation.operationName,
        workspaceId: options?.workspaceId,
        actor: options?.actor,
      }),
    )
    .then((result) => {
      if (isClosed()) {
        return;
      }
      observer.next(result);
      observer.complete();
    })
    .catch((error: unknown) => {
      if (!isClosed()) {
        observer.error(error);
      }
    });
}

function runSubscriptionOperation(
  executorPromise: Promise<LocalGraphQLExecutor>,
  operation: ApolloLink.Operation,
  options: LocalApolloLinkOptions | undefined,
  observer: Subscriber<ApolloLink.Result>,
  isClosed: () => boolean,
  setIterator: (iterator: AsyncIterableIterator<ApolloLink.Result>) => void,
): void {
  void executorPromise
    .then((executor) =>
      executor.subscribe({
        document: operation.query,
        variables: operation.variables,
        operationName: operation.operationName,
        workspaceId: options?.workspaceId,
        actor: options?.actor,
      }),
    )
    .then(async (subResult) => {
      if (isClosed()) {
        if (isAsyncIterator(subResult) && subResult.return) {
          await subResult.return();
        }
        return;
      }
      if (!isAsyncIterator(subResult)) {
        observer.next(subResult);
        observer.complete();
        return;
      }
      setIterator(subResult);
      for await (const item of subResult) {
        if (isClosed()) {
          break;
        }
        observer.next(item);
      }
      if (!isClosed()) {
        observer.complete();
      }
    })
    .catch((error: unknown) => {
      if (!isClosed()) {
        observer.error(error);
      }
    });
}

export function createLocalApolloLink(
  getRuntime: () => Promise<DesktopRuntime>,
  options?: LocalApolloLinkOptions,
): ApolloLink {
  let executorPromise: Promise<LocalGraphQLExecutor> | null = null;

  const acquireExecutor = (): Promise<LocalGraphQLExecutor> => {
    if (!executorPromise) {
      executorPromise = getRuntime()
        .then((runtime) =>
          createLocalGraphQLExecutor(runtime, { schema: options?.schema }),
        )
        .catch((error: unknown) => {
          executorPromise = null;
          throw error;
        });
    }
    return executorPromise;
  };

  return new ApolloLink((operation) => {
    return new Observable<ApolloLink.Result>((observer) => {
      let closed = false;
      let activeIterator: AsyncIterableIterator<ApolloLink.Result> | null = null;
      const isClosed = (): boolean => closed;

      if (isSubscriptionOperation(operation)) {
        runSubscriptionOperation(
          acquireExecutor(),
          operation,
          options,
          observer,
          isClosed,
          (iterator) => {
            activeIterator = iterator;
          },
        );
      } else {
        runSingleOperation(
          acquireExecutor(),
          operation,
          options,
          observer,
          isClosed,
        );
      }

      return () => {
        closed = true;
        const iterator = activeIterator;
        activeIterator = null;
        if (iterator?.return) {
          void iterator.return();
        }
      };
    });
  });
}
