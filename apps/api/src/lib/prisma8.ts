import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { createId } from '@paralleldrive/cuid2';
import postgres from '@prisma/orm-postgres/runtime';
import type { Contract } from '../../generated/prisma8/contract.js';

interface ContractJsonShape {
  domain?: {
    namespaces?: {
      public?: {
        models?: Record<string, { fields?: Record<string, unknown> }>;
      };
    };
  };
}

let cachedContractJson: ContractJsonShape | null = null;

function getContractJson(): ContractJsonShape {
  if (cachedContractJson) {
    return cachedContractJson;
  }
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

  cachedContractJson = JSON.parse(
    readFileSync(contractUrl, 'utf8'),
  ) as ContractJsonShape;
  return cachedContractJson;
}

function getPublicModels(): Record<
  string,
  { fields?: Record<string, unknown> }
> {
  return getContractJson().domain?.namespaces?.public?.models ?? {};
}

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
  const fields = getPublicModels()[modelName]?.fields ?? {};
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
  const fields = getPublicModels()[modelName]?.fields ?? {};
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

function createRawPrisma8() {
  const connectionString =
    process.env.DIRECT_URL || process.env.DATABASE_URL || '';
  const maxPool = Number.parseInt(process.env.DATABASE_POOL_MAX || '10', 10);
  return postgres<Contract>({
    url: connectionString,
    contract: getContractJson() as never,
    poolOptions: {
      idleTimeoutMillis: 120_000,
      max: Number.isFinite(maxPool) && maxPool > 0 ? maxPool : 10,
    },
  });
}

export type RawPrisma8Client = ReturnType<typeof createRawPrisma8>;

let rawPrisma8Instance: RawPrisma8Client | null = null;
let wrappedOrmInstance: RawPrisma8Client['orm'] | null = null;

export function hasPrisma8Instance(): boolean {
  return rawPrisma8Instance !== null;
}

export function getRawPrisma8(): RawPrisma8Client {
  if (!rawPrisma8Instance) {
    rawPrisma8Instance = createRawPrisma8();
  }
  return rawPrisma8Instance;
}

function getWrappedOrm(): RawPrisma8Client['orm'] {
  if (!wrappedOrmInstance) {
    const raw = getRawPrisma8();
    wrappedOrmInstance = new Proxy(raw.orm, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === 'public' && value && typeof value === 'object') {
          return wrapOrmNamespace(value as unknown as Record<string, object>);
        }
        return value;
      },
    });
  }
  return wrappedOrmInstance;
}

function wrapTransactionClient<T extends { orm: object }>(tx: T): T {
  return new Proxy(tx, {
    get(txTarget, txProp, txReceiver) {
      if (txProp === 'orm') {
        return new Proxy(txTarget.orm, {
          get(ormTarget, ormProp, ormReceiver) {
            const ormVal = Reflect.get(ormTarget, ormProp, ormReceiver);
            if (ormProp === 'public' && ormVal && typeof ormVal === 'object') {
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
}

function runWrappedTransaction<R>(
  fn: (tx: RawPrisma8Client) => Promise<R>,
): Promise<R> {
  return getRawPrisma8().transaction(async (rawTx) => {
    const wrappedTx = wrapTransactionClient(rawTx);
    return fn(wrappedTx as unknown as RawPrisma8Client);
  });
}

export const prisma8: RawPrisma8Client = new Proxy({} as RawPrisma8Client, {
  get(_target, prop) {
    if (prop === 'then') {
      return undefined;
    }
    if (prop === 'orm') {
      return getWrappedOrm();
    }
    if (prop === 'transaction') {
      return runWrappedTransaction;
    }
    const instance = getRawPrisma8();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
