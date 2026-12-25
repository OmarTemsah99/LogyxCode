import { mkdtemp, access, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import postgres from '@prisma/orm-postgres/runtime';
import pg from 'pg';
import {
  CapabilityDeniedError,
  createBookmarksPlugin,
  createDocumentsPlugin,
  createUploadsPlugin,
  ForbiddenError,
  LogyxKernel,
  NoopOutboxAdapter,
  UPLOAD_BUCKET_MAP,
  UploadContext,
  ValidationError,
  type ActorContext,
  type DocumentEntity,
  type LogyxPlugin,
  type NotificationDispatchPort,
  type QueryDefinition,
  type UploadEntity,
} from '@logyx/core';
import {
  definePhase3SyncContractTests,
  defineRepositoryContractTests,
  defineWave2aRepositoryContractTests,
  defineWave2bRepositoryContractTests,
  defineWave2cRepositoryContractTests,
  defineWave2dRepositoryContractTests,
  type Phase3SyncContractFixture,
  type RepositoryContractFixture,
  type Wave2aRepositoryContractFixture,
  type Wave2bRepositoryContractFixture,
  type Wave2cRepositoryContractFixture,
  type Wave2cSeedData,
  type Wave2dRepositoryContractFixture,
  type Wave2dSeedData,
  type Wave2dSessionSeed,
} from '@logyx/core/testing';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import { NoopCryptoAdapter } from '@logyx/adapters-infra/crypto/noop';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { InMemoryEventBusAdapter } from '@logyx/adapters-infra/events/memory';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { MemoryPluginStorageAdapter } from '@logyx/adapters-infra/plugin-storage/memory';
import {
  createPrismaPostgresPersistence,
  type Prisma8ClientLike,
} from '../index.js';

const POSTGRES_TEST_URL = process.env.POSTGRES_TEST_URL;

interface ContractJson {
  domain?: {
    namespaces?: {
      public?: {
        models?: Record<string, { fields?: Record<string, unknown> }>;
      };
    };
  };
}

// Prisma 8's `isPlainRecord` checks `proto === Object.prototype || proto === null`,
// while `frozenCodecRef` calls `structuredClone(typeParams)`. Under Jest
// `--experimental-vm-modules`, Node's host `structuredClone` returns host-realm
// `Object.prototype`, which fails the VM-realm `isPlainRecord` check for `pg/enum`.
// Normalizing cloned plain objects to null-prototype works in both realms.
function toNullProtoPlainDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => toNullProtoPlainDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto: unknown = Object.getPrototypeOf(value);
    const ctorName =
      proto && typeof proto === 'object' && 'constructor' in proto
        ? (proto as { constructor?: { name?: string } }).constructor?.name
        : undefined;
    if (proto === null || ctorName === 'Object') {
      const out = Object.create(null) as Record<string, unknown>;
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        out[k] = toNullProtoPlainDeep(v);
      }
      return out as T;
    }
  }
  return value;
}

function loadContractJson(): {
  contractJson: ContractJson;
  publicModels: Record<string, { fields?: Record<string, unknown> }>;
} {
  const contractUrl = new URL(
    '../../../../apps/api/generated/prisma8/contract.json',
    import.meta.url,
  );
  const contractJson = JSON.parse(readFileSync(contractUrl, 'utf8')) as ContractJson;
  return {
    contractJson,
    publicModels: contractJson.domain?.namespaces?.public?.models ?? {},
  };
}

function normalizeDates(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...input };
  for (const [key, value] of Object.entries(out)) {
    if (value instanceof Date) {
      out[key] = value.toISOString();
    }
  }
  return out;
}

function prepareCreateData(
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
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
  if (
    'updatedAt' in fields &&
    (next.updatedAt === undefined || next.updatedAt === null)
  ) {
    next.updatedAt = new Date().toISOString();
  }
  return next;
}

function prepareUpdateData(
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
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

function wrapModelDelegate<T extends object>(
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
  modelName: string,
  delegate: T,
): T {
  return new Proxy(delegate, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (prop === 'create' && typeof value === 'function') {
        return (data: Record<string, unknown>) =>
          (value as (row: Record<string, unknown>) => unknown).call(
            target,
            prepareCreateData(publicModels, modelName, data),
          );
      }
      if (prop === 'createAll' && typeof value === 'function') {
        return (rows: Record<string, unknown>[]) =>
          (value as (batch: Record<string, unknown>[]) => unknown).call(
            target,
            rows.map((r) => prepareCreateData(publicModels, modelName, r)),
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
          (value as (patch: Record<string, unknown>) => unknown).call(
            target,
            prepareUpdateData(publicModels, modelName, data),
          );
      }
      if (typeof value === 'function') {
        return (...args: unknown[]) => {
          const result: unknown = (
            value as (...fnArgs: unknown[]) => unknown
          ).apply(target, args);
          if (
            result &&
            typeof result === 'object' &&
            typeof (result as Promise<unknown>).then !== 'function'
          ) {
            return wrapModelDelegate(publicModels, modelName, result);
          }
          return result;
        };
      }
      return value;
    },
  });
}

function wrapOrmNamespace<T extends Record<string, object>>(
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
  ns: T,
): T {
  return new Proxy(ns, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (typeof prop === 'string' && value && typeof value === 'object') {
        return wrapModelDelegate(publicModels, prop, value);
      }
      return value;
    },
  });
}

function wrapPrisma8Instance(
  rawPrisma8: {
    orm: Record<string, unknown>;
    transaction: <R>(fn: (tx: unknown) => Promise<R>) => Promise<R>;
    close: () => Promise<void>;
  },
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
): { client: Prisma8ClientLike; close: () => Promise<void> } {
  const wrapOrm = (orm: Record<string, unknown>) =>
    new Proxy(orm, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver) as unknown;
        if (prop === 'public' && value && typeof value === 'object') {
          return wrapOrmNamespace(publicModels, value as Record<string, object>);
        }
        return value;
      },
    });

  const wrappedOrm = wrapOrm(rawPrisma8.orm);
  const client = new Proxy(rawPrisma8, {
    get(target, prop, receiver) {
      if (prop === 'orm') {
        return wrappedOrm;
      }
      if (prop === 'transaction') {
        return <R>(fn: (tx: unknown) => Promise<R>): Promise<R> =>
          target.transaction(async (rawTx) => {
            const txObj = rawTx as { orm: Record<string, unknown> };
            const wrappedTx = new Proxy(txObj, {
              get(txTarget, txProp, txReceiver) {
                if (txProp === 'orm') {
                  return wrapOrm(txTarget.orm);
                }
                const txVal = Reflect.get(txTarget, txProp, txReceiver) as unknown;
                return typeof txVal === 'function'
                  ? (txVal as (...args: unknown[]) => unknown).bind(txTarget)
                  : txVal;
              },
            });
            return fn(wrappedTx);
          });
      }
      const value = Reflect.get(target, prop, receiver) as unknown;
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(target)
        : value;
    },
  }) as unknown as Prisma8ClientLike;

  return { client, close: () => rawPrisma8.close() };
}

async function truncatePilotTables(pool: pg.Pool): Promise<void> {
  await pool.query(
    'TRUNCATE TABLE "SyncChange", "SyncCursor", "PluginRecord", "Notification", "Session", "TicketWatcher", "TicketFokeraLink", "TicketDocumentLink", "TicketComment", "TicketAttachment", "TicketAssignee", "KanbanTicket", "KanbanColumn", "BoardElement", "Fokera", "ThoughtBubble", "ThoughtsBoard", "ApiKey", "DocumentOperation", "DocumentLink", "Bookmark", "Upload", "Document", "Folder", "Project", "Member", "Organization", "User" RESTART IDENTITY CASCADE',
  );
}

async function seedPhase3Workspace(
  pool: pg.Pool,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES ($1, 'Phase3 User', $2, true, $3, $3)
     ON CONFLICT ("id") DO NOTHING`,
    [userId, `${userId}@logyx.test`, now],
  );
  await pool.query(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES ($1, $2, $3, $4)
     ON CONFLICT ("id") DO NOTHING`,
    [workspaceId, `Workspace ${workspaceId}`, `ws-${workspaceId}`, now],
  );
}

async function seedWave2dWorkspace(
  pool: pg.Pool,
  seed: Wave2dSeedData,
): Promise<void> {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES
       ($1, 'Wave2D User', $4, true, $6, $6),
       ($2, 'Wave2D Actor', $5, true, $6, $6),
       ($3, NULL, 'emailonly@logyx.dev', false, $6, $6)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.userId,
      seed.otherUserId,
      seed.emailOnlyActorId,
      `${seed.userId}@logyx.test`,
      `${seed.otherUserId}@logyx.test`,
      now,
    ],
  );
  await pool.query(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES
       ($1, 'Alpha Workspace', 'org-a', $3),
       ($2, 'Beta Workspace', 'org-b', $3)
     ON CONFLICT ("id") DO NOTHING`,
    [seed.orgAId, seed.orgBId, now],
  );
  await pool.query(
    `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
     VALUES
       ($1, $2, $4, $6, 'owner', $8),
       ($3, $2, $5, $7, 'member', $8)
     ON CONFLICT ("id") DO NOTHING`,
    [
      createId(),
      seed.orgAId,
      createId(),
      seed.userId,
      seed.otherUserId,
      `${seed.userId}@logyx.test`,
      `${seed.otherUserId}@logyx.test`,
      now,
    ],
  );
  await pool.query(
    `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "createdAt", "updatedAt", "position")
     VALUES
       ($1, 'Alpha Project', $4, $5, $7, $7, 0),
       ($2, 'Project A2', $4, $5, $7, $7, 1),
       ($3, 'Beta Project', $4, $6, $7, $7, 0)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.projectA1Id,
      seed.projectA2Id,
      seed.projectB1Id,
      seed.userId,
      seed.orgAId,
      seed.orgBId,
      now,
    ],
  );
}

function shiftRowTimestamps(
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
  modelName: string,
  row: Record<string, unknown>,
  offsetMs: number,
  isCreate: boolean,
): Record<string, unknown> {
  const fields = publicModels[modelName]?.fields ?? {};
  const next: Record<string, unknown> = { ...row };
  const shiftedIso = new Date(Date.now() + offsetMs).toISOString();
  const keys = isCreate ? (['createdAt', 'updatedAt'] as const) : (['updatedAt'] as const);
  for (const key of keys) {
    if (!(key in fields)) {
      continue;
    }
    const val = next[key];
    if (val instanceof Date) {
      next[key] = new Date(val.getTime() + offsetMs).toISOString();
    } else if (typeof val === 'string') {
      const parsed = Date.parse(val);
      next[key] = Number.isNaN(parsed)
        ? shiftedIso
        : new Date(parsed + offsetMs).toISOString();
    } else if (val === undefined || val === null) {
      next[key] = shiftedIso;
    }
  }
  return next;
}

function wrapModelWithClockOffset<T extends object>(
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
  modelName: string,
  delegate: T,
  getOffsetMs: () => number,
): T {
  return new Proxy(delegate, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (prop === 'create' && typeof value === 'function') {
        return (data: Record<string, unknown>) =>
          (value as (row: Record<string, unknown>) => unknown).call(
            target,
            shiftRowTimestamps(publicModels, modelName, data, getOffsetMs(), true),
          );
      }
      if (prop === 'createAll' && typeof value === 'function') {
        return (rows: Record<string, unknown>[]) =>
          (value as (batch: Record<string, unknown>[]) => unknown).call(
            target,
            rows.map((r) =>
              shiftRowTimestamps(publicModels, modelName, r, getOffsetMs(), true),
            ),
          );
      }
      if (
        (prop === 'update' ||
          prop === 'updateFirst' ||
          prop === 'updateAll') &&
        typeof value === 'function'
      ) {
        return (data: Record<string, unknown>) =>
          (value as (patch: Record<string, unknown>) => unknown).call(
            target,
            shiftRowTimestamps(publicModels, modelName, data, getOffsetMs(), false),
          );
      }
      if (typeof value === 'function') {
        return (...args: unknown[]) => {
          const result: unknown = (
            value as (...fnArgs: unknown[]) => unknown
          ).apply(target, args);
          if (
            result &&
            typeof result === 'object' &&
            typeof (result as Promise<unknown>).then !== 'function'
          ) {
            return wrapModelWithClockOffset(
              publicModels,
              modelName,
              result,
              getOffsetMs,
            );
          }
          return result;
        };
      }
      return value;
    },
  });
}

function createClockShiftedClient(
  baseClient: Prisma8ClientLike,
  publicModels: Record<string, { fields?: Record<string, unknown> }>,
  getOffsetMs: () => number,
): Prisma8ClientLike {
  const wrapPub = (pub: Record<string, object>) =>
    new Proxy(pub, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver) as unknown;
        if (typeof prop === 'string' && value && typeof value === 'object') {
          return wrapModelWithClockOffset(publicModels, prop, value, getOffsetMs);
        }
        return value;
      },
    });
  const wrapOrm = (orm: Record<string, unknown>) =>
    new Proxy(orm, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver) as unknown;
        if (prop === 'public' && value && typeof value === 'object') {
          return wrapPub(value as Record<string, object>);
        }
        return value;
      },
    });
  const wrappedOrm = wrapOrm(baseClient.orm as unknown as Record<string, unknown>);
  return {
    orm: wrappedOrm as unknown as Prisma8ClientLike['orm'],
    transaction<TResult>(
      callback: (tx: Prisma8ClientLike) => Promise<TResult>,
    ): Promise<TResult> {
      return baseClient.transaction((tx) =>
        callback(createClockShiftedClient(tx, publicModels, getOffsetMs)),
      );
    },
  };
}

async function seedWave2cWorkspace(
  pool: pg.Pool,
  seed: Wave2cSeedData,
): Promise<void> {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES ($1, 'Owner User', $2, true, $5, $5), ($3, 'Other User', $4, false, $5, $5)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.userId,
      `${seed.userId}@logyx.test`,
      seed.otherUserId,
      `${seed.otherUserId}@logyx.test`,
      now,
    ],
  );
  await pool.query(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES ($1, 'Org A', $2, $3)
     ON CONFLICT ("id") DO NOTHING`,
    [seed.orgAId, `slug-${seed.orgAId}`, now],
  );
  await pool.query(
    `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
     VALUES
       ($1, $2, $3, $4, 'owner', $5),
       ($6, $2, $7, $8, 'member', $5)`,
    [
      createId(),
      seed.orgAId,
      seed.userId,
      `${seed.userId}@logyx.test`,
      now,
      createId(),
      seed.otherUserId,
      `${seed.otherUserId}@logyx.test`,
    ],
  );
  await pool.query(
    `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "createdAt", "updatedAt", "position")
     VALUES
       ($1, 'Project A1', $3, $4, $5, $5, 0),
       ($2, 'Project A2', $3, $4, $5, $5, 1)
     ON CONFLICT ("id") DO NOTHING`,
    [seed.projectA1Id, seed.projectA2Id, seed.userId, seed.orgAId, now],
  );
}

async function seedWave2bWorkspace(
  pool: pg.Pool,
  seed: {
    userId: string;
    otherUserId: string;
    orgAId: string;
    orgBId: string;
    projectA1Id: string;
    projectA2Id: string;
    projectB1Id: string;
  },
): Promise<void> {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES ($1, 'Owner User', $2, true, $5, $5), ($3, 'Other User', $4, false, $5, $5)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.userId,
      `${seed.userId}@logyx.test`,
      seed.otherUserId,
      `${seed.otherUserId}@logyx.test`,
      now,
    ],
  );
  await pool.query(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES ($1, 'Org A', $2, $5), ($3, 'Org B', $4, $5)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.orgAId,
      `slug-${seed.orgAId}`,
      seed.orgBId,
      `slug-${seed.orgBId}`,
      now,
    ],
  );
  await pool.query(
    `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
     VALUES
       ($1, $2, $3, $4, 'owner', $5),
       ($6, $7, $3, $4, 'owner', $5),
       ($8, $2, $9, $10, 'member', $5)`,
    [
      createId(),
      seed.orgAId,
      seed.userId,
      `${seed.userId}@logyx.test`,
      now,
      createId(),
      seed.orgBId,
      createId(),
      seed.otherUserId,
      `${seed.otherUserId}@logyx.test`,
    ],
  );
  await pool.query(
    `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "createdAt", "updatedAt", "position")
     VALUES
       ($1, 'Project A1', $4, $5, $7, $7, 0),
       ($2, 'Project A2', $4, $5, $7, $7, 1),
       ($3, 'Project B1', $4, $6, $7, $7, 0)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.projectA1Id,
      seed.projectA2Id,
      seed.projectB1Id,
      seed.userId,
      seed.orgAId,
      seed.orgBId,
      now,
    ],
  );
}

async function seedWave2aOrgsAndMembers(
  pool: pg.Pool,
  seed: {
    userId: string;
    otherUserId: string;
    orgAId: string;
    orgBId: string;
    orgACreatedAt: Date;
    orgBCreatedAt: Date;
    memberACreatedAt: Date;
    memberBCreatedAt: Date;
    otherMemberCreatedAt: Date;
  },
): Promise<void> {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, true, $5, $5), ($4, $6, $7, false, $5, $5)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.userId,
      'Owner User',
      `${seed.userId}@logyx.test`,
      seed.otherUserId,
      now,
      'Member User',
      `${seed.otherUserId}@logyx.test`,
    ],
  );
  await pool.query(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES ($1, 'Org A', $2, $3), ($4, 'Org B', $5, $6)
     ON CONFLICT ("id") DO NOTHING`,
    [
      seed.orgAId,
      `slug-${seed.orgAId}`,
      seed.orgACreatedAt.toISOString(),
      seed.orgBId,
      `slug-${seed.orgBId}`,
      seed.orgBCreatedAt.toISOString(),
    ],
  );
  await pool.query(
    `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
     VALUES
       ($1, $2, $3, $4, 'owner', $5),
       ($6, $7, $3, $4, 'owner', $8),
       ($9, $2, $10, $11, 'member', $12)`,
    [
      createId(),
      seed.orgAId,
      seed.userId,
      `${seed.userId}@logyx.test`,
      seed.memberACreatedAt.toISOString(),
      createId(),
      seed.orgBId,
      seed.memberBCreatedAt.toISOString(),
      createId(),
      seed.otherUserId,
      `${seed.otherUserId}@logyx.test`,
      seed.otherMemberCreatedAt.toISOString(),
    ],
  );
}

async function seedPostgresWorkspace(
  pool: pg.Pool,
  seed: {
    workspaceId: string;
    projectId: string;
    folderId?: string;
    userId: string;
    role?: string;
  },
): Promise<void> {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, true, $4, $4)
     ON CONFLICT ("id") DO NOTHING`,
    [seed.userId, 'Test User', `${seed.userId}@logyx.test`, now],
  );
  await pool.query(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
     VALUES ($1, $2, $3, $4)
     ON CONFLICT ("id") DO NOTHING`,
    [seed.workspaceId, 'Test Workspace', `ws-${seed.workspaceId}`, now],
  );
  await pool.query(
    `INSERT INTO "Member" ("id", "organizationId", "userId", "role", "createdAt")
     VALUES ($1, $2, $3, $4, $5)`,
    [createId(), seed.workspaceId, seed.userId, seed.role ?? 'owner', now],
  );
  await pool.query(
    `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "createdAt", "updatedAt", "position")
     VALUES ($1, $2, $3, $4, $5, $5, 0)
     ON CONFLICT ("id") DO NOTHING`,
    [seed.projectId, 'Test Project', seed.userId, seed.workspaceId, now],
  );
  if (seed.folderId) {
    await pool.query(
      `INSERT INTO "Folder" ("id", "name", "authorId", "projectId", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $5)
       ON CONFLICT ("id") DO NOTHING`,
      [seed.folderId, 'Test Folder', seed.userId, seed.projectId, now],
    );
  }
}

interface ReadingTimeStats {
  readonly documentId: string;
  readonly wordCount: number;
  readonly readingTimeMinutes: number;
}

function createInputSchema<T>(
  validate: (input: unknown) => T | null,
): QueryDefinition<T, unknown>['inputSchema'] {
  return {
    safeParse(input: unknown) {
      const parsed = validate(input);
      if (parsed === null) {
        return { success: false, error: { issues: [{ message: 'Invalid input' }] } };
      }
      return { success: true, data: parsed };
    },
  } as unknown as QueryDefinition<T, unknown>['inputSchema'];
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function createReadingTimeStatsPlugin(workspaceId: string): LogyxPlugin {
  let hookDisposers: Array<() => void> = [];
  let ctxRef: Parameters<LogyxPlugin['setup']>[0] | null = null;

  const computeAndSave = async (output: unknown): Promise<void> => {
    if (!ctxRef || !output || typeof output !== 'object') {
      return;
    }
    const doc = output as DocumentEntity;
    if (!doc.id) {
      return;
    }
    const text =
      typeof doc.rawContent === 'string' && doc.rawContent.trim().length > 0
        ? doc.rawContent
        : doc.name;
    const wordCount = countWords(text);
    const stats: ReadingTimeStats = {
      documentId: doc.id,
      wordCount,
      readingTimeMinutes: Math.max(1, Math.ceil(wordCount / 200)),
    };
    await ctxRef.adapters.storage.set(
      { workspaceId, pluginId: 'reading-time-stats', namespace: 'stats' },
      doc.id,
      stats,
    );
  };

  const attachHooks = (): void => {
    if (!ctxRef || hookDisposers.length > 0) {
      return;
    }
    hookDisposers = [
      ctxRef.registerHook('after:documents.create', (event) => computeAndSave(event.output)),
      ctxRef.registerHook('after:documents.update', (event) => computeAndSave(event.output)),
    ];
  };

  const detachHooks = (): void => {
    for (const dispose of hookDisposers) {
      dispose();
    }
    hookDisposers = [];
  };

  return {
    id: 'reading-time-stats',
    name: 'Reading Time Stats',
    version: '1.0.0',
    permissions: ['storage', 'hooks'],
    setup(ctx): void {
      ctxRef = ctx;
      ctx.registerQuery<{ documentId: string }, ReadingTimeStats | null>({
        name: 'reading-time-stats.getStats',
        inputSchema: createInputSchema((raw) => {
          if (!raw || typeof raw !== 'object') {
            return null;
          }
          const rec = raw as Record<string, unknown>;
          return typeof rec.documentId === 'string' && rec.documentId.length > 0
            ? { documentId: rec.documentId }
            : null;
        }),
        handler: async (input) =>
          ctx.adapters.storage.get<ReadingTimeStats>(
            { workspaceId, pluginId: 'reading-time-stats', namespace: 'stats' },
            input.documentId,
          ),
      });
    },
    onEnable: attachHooks,
    onDisable: detachHooks,
    onShutdown: detachHooks,
  };
}

function createRoguePlugin(workspaceId: string): LogyxPlugin {
  return {
    id: 'rogue-plugin',
    name: 'Rogue Plugin',
    version: '1.0.0',
    permissions: ['storage'],
    setup(ctx): void {
      ctx.registerCommand<Record<string, never>, void>({
        name: 'rogue.tryWriteDocument',
        inputSchema: createInputSchema(() => ({})),
        handler: async () => {
          await ctx.adapters.repos.documents.create({
            name: 'Unauthorized',
            authorId: 'user_pg_e2e',
            projectId: 'proj_pg_e2e',
          });
        },
      });
      ctx.registerQuery<Record<string, never>, unknown>({
        name: 'rogue.tryReadOtherPluginStorage',
        inputSchema: createInputSchema(() => ({})),
        handler: async () =>
          ctx.adapters.storage.get(
            { workspaceId, pluginId: 'reading-time-stats', namespace: 'stats' },
            'any-doc',
          ),
      });
    },
  };
}

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const SPOOFED_PNG_BYTES = new TextEncoder().encode('<script>alert(1)</script>');

const describeLive = POSTGRES_TEST_URL ? describe : describe.skip;

describeLive('Live PostgreSQL 19.0 – Prisma 8 Adapter', () => {
  let pool: pg.Pool;
  let closePrisma: () => Promise<void>;
  let prismaClient: Prisma8ClientLike;
  let publicModelsMap: Record<string, { fields?: Record<string, unknown> }> = {};
  const originalStructuredClone = globalThis.structuredClone;

  beforeAll(async () => {
    globalThis.structuredClone = ((value: unknown, options?: StructuredSerializeOptions) =>
      toNullProtoPlainDeep(originalStructuredClone(value, options))) as typeof structuredClone;
    const { contractJson, publicModels } = loadContractJson();
    publicModelsMap = publicModels;
    pool = new pg.Pool({ connectionString: POSTGRES_TEST_URL });
    const rawPrisma8 = postgres({
      url: POSTGRES_TEST_URL!,
      contract: contractJson as never,
    }) as unknown as {
      orm: Record<string, unknown>;
      transaction: <R>(fn: (tx: unknown) => Promise<R>) => Promise<R>;
      close: () => Promise<void>;
    };
    const wrapped = wrapPrisma8Instance(rawPrisma8, publicModels);
    prismaClient = wrapped.client;
    closePrisma = wrapped.close;
    await truncatePilotTables(pool);
  });

  afterAll(async () => {
    globalThis.structuredClone = originalStructuredClone;
    if (pool) {
      await truncatePilotTables(pool);
    }
    if (closePrisma) {
      await closePrisma();
    }
    if (pool) {
      await pool.end();
    }
  });

  defineRepositoryContractTests(
    'Prisma 8 PostgreSQL 19.0',
    async (): Promise<RepositoryContractFixture> => {
      await truncatePilotTables(pool);
      const persistence = createPrismaPostgresPersistence(prismaClient);
      return {
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        seedWorkspace: (seed) => seedPostgresWorkspace(pool, seed),
        dispose: async () => undefined,
      };
    },
  );

  defineWave2aRepositoryContractTests(
    'Prisma 8 PostgreSQL 19.0',
    async (): Promise<Wave2aRepositoryContractFixture> => {
      await truncatePilotTables(pool);
      const persistence = createPrismaPostgresPersistence(prismaClient);
      return {
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        seedOrganizationsAndMembers: (seed) => seedWave2aOrgsAndMembers(pool, seed),
        dispose: async () => undefined,
      };
    },
  );

  defineWave2bRepositoryContractTests(
    'Prisma 8 PostgreSQL 19.0',
    async (): Promise<Wave2bRepositoryContractFixture> => {
      await truncatePilotTables(pool);
      const persistence = createPrismaPostgresPersistence(prismaClient);
      return {
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        seedWorkspace: (seed) => seedWave2bWorkspace(pool, seed),
        dispose: async () => undefined,
      };
    },
  );

  defineWave2cRepositoryContractTests(
    'Prisma 8 PostgreSQL 19.0',
    async (): Promise<Wave2cRepositoryContractFixture> => {
      await truncatePilotTables(pool);
      const persistence = createPrismaPostgresPersistence(prismaClient);
      return {
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        seedKanbanWorkspace: (seed) => seedWave2cWorkspace(pool, seed),
        dispose: async () => undefined,
      };
    },
  );

  defineWave2dRepositoryContractTests(
    'Prisma 8 PostgreSQL 19.0',
    async (): Promise<Wave2dRepositoryContractFixture> => {
      await truncatePilotTables(pool);
      let clockOffsetMs = 0;
      const shiftedClient = createClockShiftedClient(
        prismaClient,
        publicModelsMap,
        () => clockOffsetMs,
      );
      const persistence = createPrismaPostgresPersistence(shiftedClient);
      return {
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        seedWave2dWorkspace: (seed) => seedWave2dWorkspace(pool, seed),
        seedSession: async (session: Wave2dSessionSeed): Promise<void> => {
          const iso = session.updatedAt.toISOString();
          await prismaClient.orm.public.Session.create({
            id: session.id,
            userId: session.userId,
            token: `tok_${session.id}`,
            expiresAt: new Date(session.updatedAt.getTime() + 3600_000).toISOString(),
            activeOrganizationId: session.activeOrganizationId,
            createdAt: iso,
            updatedAt: iso,
          });
        },
        advanceTime: (ms: number): void => {
          clockOffsetMs += ms;
        },
        dispose: async () => undefined,
      };
    },
  );

  definePhase3SyncContractTests(
    'Prisma 8 PostgreSQL 19.0',
    async (): Promise<Phase3SyncContractFixture> => {
      await truncatePilotTables(pool);
      let clockOffsetMs = 0;
      const shiftedClient = createClockShiftedClient(
        prismaClient,
        publicModelsMap,
        () => clockOffsetMs,
      );
      const persistence = createPrismaPostgresPersistence(shiftedClient);
      return {
        sync: persistence.repositories.sync,
        pluginRecords: persistence.repositories.pluginRecords,
        clock: { now: () => new Date(Date.now() + clockOffsetMs) },
        seedWorkspace: (workspaceId, userId) =>
          seedPhase3Workspace(pool, workspaceId, userId),
        advanceTime: (ms: number): void => {
          clockOffsetMs += ms;
        },
        dispose: async () => undefined,
      };
    },
  );

  describe('Standalone LogyxKernel Dynamic Plugin E2E (PostgreSQL 19.0)', () => {
    const workspaceId = 'ws_pg_e2e';
    const projectId = 'proj_pg_e2e';
    const userId = 'user_pg_e2e';
    const actor: ActorContext = {
      userId,
      name: 'PG E2E Owner',
      email: 'pg-e2e@logyx.test',
      activeOrganizationId: workspaceId,
      mode: 'cloud',
    };

    let tempDir = '';
    let blobAdapter: LocalFsBlobAdapter;
    let kernel: LogyxKernel;
    let persistence: ReturnType<typeof createPrismaPostgresPersistence>;

    beforeAll(async () => {
      await truncatePilotTables(pool);
      await seedPostgresWorkspace(pool, {
        workspaceId,
        projectId,
        userId,
        role: 'owner',
      });
      tempDir = await mkdtemp(join(tmpdir(), 'logyx-pg-e2e-blobs-'));
      persistence = createPrismaPostgresPersistence(prismaClient);
      blobAdapter = new LocalFsBlobAdapter({
        rootDir: tempDir,
        baseUrl: 'http://localhost:8000/local-blobs',
        signingSecret: 'pg-e2e-secret',
      });
      const noopNotifications: NotificationDispatchPort = {
        dispatchToMembers: async () => undefined,
        hasNotification: async () => false,
      };
      kernel = new LogyxKernel({
        repos: persistence.repositories,
        unitOfWork: persistence.unitOfWork,
        ids: { cuid: () => createId(), uuid: () => globalThis.crypto.randomUUID() },
        clock: { now: () => new Date() },
        logger: {
          debug: () => undefined,
          info: () => undefined,
          warn: () => undefined,
          error: () => undefined,
        },
        blobs: blobAdapter,
        mail: new NoopConsoleMailAdapter(),
        events: new InMemoryEventBusAdapter(),
        docFormat: new PlainMarkdownFormatAdapter(),
        crypto: new NoopCryptoAdapter(),
        storage: new MemoryPluginStorageAdapter(),
        notifications: noopNotifications,
        outbox: new NoopOutboxAdapter(),
      });
      kernel
        .registerPlugin(createDocumentsPlugin())
        .registerPlugin(createBookmarksPlugin())
        .registerPlugin(createUploadsPlugin())
        .registerPlugin(createReadingTimeStatsPlugin(workspaceId))
        .registerPlugin(createRoguePlugin(workspaceId));
      await kernel.boot();
    });

    afterAll(async () => {
      await kernel.shutdown();
      await rm(tempDir, { recursive: true, force: true });
    });

    it('runs documents, reading-time-stats hooks, capability isolation, hot toggle, and projectGraph snapshot against live PG19', async () => {
      const created = await kernel.executeCommand<DocumentEntity>(
        'documents.create',
        {
          name: 'PG19 Note',
          rawContent: 'one two three four five',
          projectId,
        },
        actor,
      );
      expect(created.sid).toBeGreaterThan(0);

      const initialStats = await kernel.executeQuery<ReadingTimeStats | null>(
        'reading-time-stats.getStats',
        { documentId: created.id },
        actor,
      );
      expect(initialStats).toEqual({
        documentId: created.id,
        wordCount: 5,
        readingTimeMinutes: 1,
      });

      await expect(
        kernel.executeCommand('rogue.tryWriteDocument', {}, actor),
      ).rejects.toBeInstanceOf(CapabilityDeniedError);
      await expect(
        kernel.executeQuery('rogue.tryReadOtherPluginStorage', {}, actor),
      ).rejects.toBeInstanceOf(CapabilityDeniedError);

      await kernel.disablePlugin('reading-time-stats');
      await expect(
        kernel.executeQuery(
          'reading-time-stats.getStats',
          { documentId: created.id },
          actor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await kernel.executeCommand(
        'documents.update',
        { id: created.id, rawContent: 'only three words' },
        actor,
      );
      await kernel.enablePlugin('reading-time-stats');
      expect(
        (
          await kernel.executeQuery<ReadingTimeStats | null>(
            'reading-time-stats.getStats',
            { documentId: created.id },
            actor,
          )
        )?.wordCount,
      ).toBe(5);

      const longText = Array.from({ length: 250 }, (_, i) => `word${i}`).join(' ');
      await kernel.executeCommand(
        'documents.update',
        { id: created.id, rawContent: longText },
        actor,
      );
      expect(
        await kernel.executeQuery<ReadingTimeStats | null>(
          'reading-time-stats.getStats',
          { documentId: created.id },
          actor,
        ),
      ).toEqual({
        documentId: created.id,
        wordCount: 250,
        readingTimeMinutes: 2,
      });

      const snapshot = await persistence.repositories.projectGraph.loadSnapshot(
        projectId,
        workspaceId,
      );
      expect(snapshot.documents).toEqual([{ id: created.id, name: 'PG19 Note' }]);
      expect(snapshot.tickets).toEqual([]);
      expect(snapshot.boardElements).toEqual([]);
    });

    it('verifies local-fs blob uploads with magic-byte checks and hard deletes on live PG19', async () => {
      const signed = await kernel.executeCommand<{
        uploadUrl: string;
        key: string;
        token: string;
      }>(
        'uploads.getUploadUrl',
        {
          filename: 'diagram.png',
          mimeType: 'image/png',
          size: VALID_PNG_BYTES.byteLength,
          context: UploadContext.EDITOR_INLINE,
          workspaceId,
        },
        actor,
      );

      const bucket = UPLOAD_BUCKET_MAP[UploadContext.EDITOR_INLINE];
      expect(blobAdapter.verifyUploadToken(bucket, signed.key, signed.token)).toBe(true);
      await blobAdapter.putObject(bucket, signed.key, VALID_PNG_BYTES, 'image/png');

      const upload = await kernel.executeCommand<UploadEntity>(
        'uploads.confirmUpload',
        {
          key: signed.key,
          context: UploadContext.EDITOR_INLINE,
          filename: 'diagram.png',
          mimeType: 'image/png',
          size: VALID_PNG_BYTES.byteLength,
          projectId,
        },
        actor,
      );
      expect(upload.type).toBe('IMAGE');

      const filePath = join(tempDir, bucket, signed.key);
      await expect(access(filePath)).resolves.toBeUndefined();

      await kernel.executeCommand('uploads.hardDelete', { id: upload.id }, actor);
      await expect(access(filePath)).rejects.toThrow();

      const badSigned = await kernel.executeCommand<{
        uploadUrl: string;
        key: string;
        token: string;
      }>(
        'uploads.getUploadUrl',
        {
          filename: 'evil.png',
          mimeType: 'image/png',
          size: SPOOFED_PNG_BYTES.byteLength,
          context: UploadContext.EDITOR_INLINE,
          workspaceId,
        },
        actor,
      );
      await blobAdapter.putObject(bucket, badSigned.key, SPOOFED_PNG_BYTES, 'image/png');

      await expect(
        kernel.executeCommand(
          'uploads.confirmUpload',
          {
            key: badSigned.key,
            context: UploadContext.EDITOR_INLINE,
            filename: 'evil.png',
            mimeType: 'image/png',
            size: SPOOFED_PNG_BYTES.byteLength,
            projectId,
          },
          actor,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(access(join(tempDir, bucket, badSigned.key))).rejects.toThrow();
    });
  });
});
