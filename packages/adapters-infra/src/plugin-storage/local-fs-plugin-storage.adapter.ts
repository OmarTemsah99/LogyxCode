import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ValidationError,
  type PluginStoragePort,
  type PluginStorageScope,
} from '@logyx/core';

export interface LocalFsPluginStorageAdapterOptions {
  readonly rootDir: string;
}

function assertSafeSegment(label: string, value: string): string {
  if (
    !value ||
    value.includes('\0') ||
    value.includes('/') ||
    value.includes('\\') ||
    value === '.' ||
    value === '..'
  ) {
    throw new ValidationError(`Invalid plugin storage ${label}: '${value}'`);
  }
  return encodeURIComponent(value);
}

function isWithinRoot(rootDir: string, candidatePath: string): boolean {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const prefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : `${resolvedRoot}${path.sep}`;
  return resolvedCandidate !== resolvedRoot && resolvedCandidate.startsWith(prefix);
}

function resolveScopeFilePath(rootDir: string, scope: PluginStorageScope): string {
  const workspaceSeg = assertSafeSegment('workspaceId', scope.workspaceId);
  const pluginSeg = assertSafeSegment('pluginId', scope.pluginId);
  const namespaceSeg = assertSafeSegment('namespace', scope.namespace);
  const targetPath = path.resolve(
    rootDir,
    workspaceSeg,
    pluginSeg,
    `${namespaceSeg}.json`,
  );
  if (!isWithinRoot(rootDir, targetPath)) {
    throw new ValidationError('Plugin storage scope escapes root directory');
  }
  return targetPath;
}

function isNodeErrorWithCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === code
  );
}

async function readScopeRecord(filePath: string): Promise<Record<string, unknown>> {
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch (error) {
    if (isNodeErrorWithCode(error, 'ENOENT')) {
      return {};
    }
    throw error;
  }
}

async function writeScopeRecordAtomic(
  filePath: string,
  record: Record<string, unknown>,
): Promise<void> {
  const dir = path.dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, JSON.stringify(record, null, 2), 'utf8');
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
}

export class LocalFsPluginStorageAdapter implements PluginStoragePort {
  private readonly rootDir: string;
  private readonly queues = new Map<string, Promise<void>>();

  constructor(options: LocalFsPluginStorageAdapterOptions) {
    this.rootDir = path.resolve(options.rootDir);
  }

  public async get<T = unknown>(
    scope: PluginStorageScope,
    key: string,
  ): Promise<T | null> {
    const filePath = resolveScopeFilePath(this.rootDir, scope);
    const record = await readScopeRecord(filePath);
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      return null;
    }
    return record[key] as T;
  }

  public async set<T = unknown>(
    scope: PluginStorageScope,
    key: string,
    value: T,
  ): Promise<void> {
    const filePath = resolveScopeFilePath(this.rootDir, scope);
    await this.enqueue(filePath, async () => {
      const record = await readScopeRecord(filePath);
      record[key] = value === undefined ? null : JSON.parse(JSON.stringify(value));
      await writeScopeRecordAtomic(filePath, record);
    });
  }

  public async delete(scope: PluginStorageScope, key: string): Promise<void> {
    const filePath = resolveScopeFilePath(this.rootDir, scope);
    await this.enqueue(filePath, async () => {
      const record = await readScopeRecord(filePath);
      if (!Object.prototype.hasOwnProperty.call(record, key)) {
        return;
      }
      delete record[key];
      if (Object.keys(record).length === 0) {
        await rm(filePath, { force: true });
        return;
      }
      await writeScopeRecordAtomic(filePath, record);
    });
  }

  public async list(
    scope: PluginStorageScope,
    prefix?: string,
  ): Promise<string[]> {
    const filePath = resolveScopeFilePath(this.rootDir, scope);
    const record = await readScopeRecord(filePath);
    const keys = Object.keys(record);
    const filtered = prefix ? keys.filter((k) => k.startsWith(prefix)) : keys;
    return filtered.sort();
  }

  private async enqueue(
    filePath: string,
    operation: () => Promise<void>,
  ): Promise<void> {
    const previous = this.queues.get(filePath) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(operation);
    this.queues.set(filePath, next);
    try {
      await next;
    } finally {
      if (this.queues.get(filePath) === next) {
        this.queues.delete(filePath);
      }
    }
  }
}
