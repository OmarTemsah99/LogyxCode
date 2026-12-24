import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { createId } from '@paralleldrive/cuid2';
import postgres from '@prisma/orm-postgres/runtime';
import type { Contract } from '../../generated/prisma8/contract.js';

const connectionString =
  process.env.DIRECT_URL || process.env.DATABASE_URL || '';

const primaryContractUrl = new URL(
  '../../generated/prisma8/contract.json',
  import.meta.url,
);
const fallbackContractUrl = new URL(
  '../../../generated/prisma8/contract.json',
  import.meta.url,
);
const contractUrl = existsSync(primaryContractUrl)
  ? primaryContractUrl
  : fallbackContractUrl;

const contractJson = JSON.parse(readFileSync(contractUrl, 'utf8')) as {
  domain?: {
    namespaces?: {
      public?: {
        models?: Record<string, { fields?: Record<string, unknown> }>;
      };
    };
  };
};

const publicModels = contractJson.domain?.namespaces?.public?.models ?? {};

function normalizeDates(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...input };
  for (const [key, value] of Object.entries(out)) {
    if (value instanceof Date) {
      out[key] = value.toISOString();
    }
  }
  return out;
}

export function prepareCreateData(
  modelName: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const fields = publicModels[modelName]?.fields ?? {};
  const next = normalizeDates(input);
  if (
    'id' in fields &&
    (next.id === undefined || next.id === null || next.id === '')
  ) {
    next.id = createId();
  }
  const nowIso = new Date().toISOString();
  if (
    'updatedAt' in fields &&
    (next.updatedAt === undefined || next.updatedAt === null)
  ) {
    next.updatedAt = nowIso;
  }
  return next;
}

export function prepareUpdateData(
  modelName: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const fields = publicModels[modelName]?.fields ?? {};
  const next = normalizeDates(input);
  if (
    'updatedAt' in fields &&
    (next.updatedAt === undefined || next.updatedAt === null)
  ) {
    next.updatedAt = new Date().toISOString();
  }
  return next;
}

export function wrapModelDelegate<T extends object>(
  modelName: string,
  delegate: T,
): T {
  return new Proxy(delegate, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === 'create' && typeof value === 'function') {
        return (data: Record<string, unknown>) =>
          value.call(target, prepareCreateData(modelName, data));
      }
      if (prop === 'createAll' && typeof value === 'function') {
        return (rows: Record<string, unknown>[]) =>
          value.call(
            target,
            rows.map((r) => prepareCreateData(modelName, r)),
          );
      }
      if (
        (prop === 'update' ||
          prop === 'updateFirst' ||
          prop === 'updateAll' ||
          prop === 'updateAndCount') &&
        typeof value === 'function'
      ) {
        return (data: Record<string, unknown>) =>
          value.call(target, prepareUpdateData(modelName, data));
      }
      if (typeof value === 'function') {
        return (...args: unknown[]) => {
          const result = value.apply(target, args);
          if (
            result &&
            typeof result === 'object' &&
            typeof (result as Promise<unknown>).then !== 'function'
          ) {
            return wrapModelDelegate(modelName, result as object);
          }
          return result;
        };
      }
      return value;
    },
  });
}

function wrapOrmNamespace<T extends Record<string, object>>(ns: T): T {
  return new Proxy(ns, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop === 'string' && value && typeof value === 'object') {
        return wrapModelDelegate(prop, value);
      }
      return value;
    },
  });
}

const rawPrisma8 = postgres<Contract>({
  url: connectionString,
  contract: contractJson as never,
});

const wrappedOrm = new Proxy(rawPrisma8.orm, {
  get(target, prop, receiver) {
    const value = Reflect.get(target, prop, receiver);
    if (prop === 'public' && value && typeof value === 'object') {
      return wrapOrmNamespace(value as unknown as Record<string, object>);
    }
    return value;
  },
});

export const prisma8: typeof rawPrisma8 = new Proxy(rawPrisma8, {
  get(target, prop, receiver) {
    if (prop === 'orm') {
      return wrappedOrm;
    }
    if (prop === 'transaction') {
      return <R>(fn: (tx: typeof rawPrisma8) => Promise<R>): Promise<R> =>
        target.transaction(async (rawTx) => {
          const wrappedTx = new Proxy(rawTx, {
            get(txTarget, txProp, txReceiver) {
              if (txProp === 'orm') {
                return new Proxy(txTarget.orm, {
                  get(ormTarget, ormProp, ormReceiver) {
                    const ormVal = Reflect.get(ormTarget, ormProp, ormReceiver);
                    if (
                      ormProp === 'public' &&
                      ormVal &&
                      typeof ormVal === 'object'
                    ) {
                      return wrapOrmNamespace(
                        ormVal as unknown as Record<string, object>,
                      );
                    }
                    return ormVal;
                  },
                });
              }
              const txVal = Reflect.get(txTarget, txProp, txReceiver);
              return typeof txVal === 'function' ? txVal.bind(txTarget) : txVal;
            },
          });
          return fn(wrappedTx as unknown as typeof rawPrisma8);
        });
    }
    const value = Reflect.get(target, prop, receiver);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});
