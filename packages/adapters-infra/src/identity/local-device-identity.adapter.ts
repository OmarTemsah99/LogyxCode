import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ActorContext } from '@logyx/core';

export interface LocalDeviceIdentityAdapterOptions {
  readonly filePath: string;
  readonly defaultUserId?: string;
  readonly defaultOrganizationId?: string;
  readonly defaultName?: string;
  readonly defaultEmail?: string;
}

export interface LocalIdentityPatch {
  readonly name?: string | null;
  readonly email?: string | null;
  readonly activeOrganizationId?: string | null;
}

interface PersistedLocalIdentity {
  readonly userId: string;
  readonly name: string | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly activeOrganizationId: string | null;
  readonly mode: 'local';
}

const DEFAULT_USER_ID = 'local-owner';
const DEFAULT_ORGANIZATION_ID = 'local-workspace';
const DEFAULT_NAME = 'Local Owner';

function isNodeErrorWithCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === code
  );
}

function toActorContext(record: PersistedLocalIdentity): ActorContext {
  return {
    userId: record.userId,
    name: record.name,
    email: record.email,
    emailVerified: record.emailVerified,
    activeOrganizationId: record.activeOrganizationId,
    mode: 'local',
  };
}

function parsePersistedIdentity(raw: string): PersistedLocalIdentity | null {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.userId !== 'string' || obj.userId.length === 0) {
    return null;
  }
  return {
    userId: obj.userId,
    name: typeof obj.name === 'string' ? obj.name : null,
    email: typeof obj.email === 'string' ? obj.email : null,
    emailVerified: typeof obj.emailVerified === 'boolean' ? obj.emailVerified : true,
    activeOrganizationId:
      typeof obj.activeOrganizationId === 'string' ? obj.activeOrganizationId : null,
    mode: 'local',
  };
}

async function writeIdentityAtomic(
  filePath: string,
  record: PersistedLocalIdentity,
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, JSON.stringify(record, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
}

export class LocalDeviceIdentityAdapter {
  private readonly filePath: string;
  private readonly defaultUserId: string;
  private readonly defaultOrganizationId: string;
  private readonly defaultName: string | null;
  private readonly defaultEmail: string | null;

  constructor(options: LocalDeviceIdentityAdapterOptions) {
    this.filePath = path.resolve(options.filePath);
    this.defaultUserId = options.defaultUserId ?? DEFAULT_USER_ID;
    this.defaultOrganizationId =
      options.defaultOrganizationId ?? DEFAULT_ORGANIZATION_ID;
    this.defaultName = options.defaultName ?? DEFAULT_NAME;
    this.defaultEmail = options.defaultEmail ?? null;
  }

  public async load(): Promise<ActorContext | null> {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const record = parsePersistedIdentity(raw);
      return record ? toActorContext(record) : null;
    } catch (error) {
      if (isNodeErrorWithCode(error, 'ENOENT')) {
        return null;
      }
      throw error;
    }
  }

  public async loadOrCreate(): Promise<ActorContext> {
    const existing = await this.load();
    if (existing) {
      return existing;
    }

    const record: PersistedLocalIdentity = {
      userId: this.defaultUserId,
      name: this.defaultName,
      email: this.defaultEmail,
      emailVerified: true,
      activeOrganizationId: this.defaultOrganizationId,
      mode: 'local',
    };
    await writeIdentityAtomic(this.filePath, record);
    return toActorContext(record);
  }

  public async update(patch: LocalIdentityPatch): Promise<ActorContext> {
    const current = await this.loadOrCreate();
    const updated: PersistedLocalIdentity = {
      userId: current.userId,
      name: patch.name !== undefined ? patch.name : (current.name ?? null),
      email: patch.email !== undefined ? patch.email : (current.email ?? null),
      emailVerified: current.emailVerified ?? true,
      activeOrganizationId:
        patch.activeOrganizationId !== undefined
          ? patch.activeOrganizationId
          : (current.activeOrganizationId ?? null),
      mode: 'local',
    };
    await writeIdentityAtomic(this.filePath, updated);
    return toActorContext(updated);
  }
}
