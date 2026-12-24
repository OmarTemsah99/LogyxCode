import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  NotFoundError,
  ValidationError,
  type BlobStoragePort,
  type ClockPort,
  type SignedUploadResult,
} from '@logyx/core';

const DEFAULT_BASE_URL = 'http://localhost/blobs';
const DEFAULT_TOKEN_TTL_MS = 15 * 60 * 1000;
const HEX_SHA256_RE = /^[0-9a-f]{64}$/i;
const DIGITS_RE = /^\d+$/;

export interface LocalFsBlobAdapterOptions {
  readonly rootDir: string;
  readonly baseUrl?: string;
  readonly signingSecret?: string;
  readonly tokenTtlMs?: number;
  readonly clock?: ClockPort;
}

function isStrictlyWithin(rootDir: string, candidatePath: string): boolean {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const prefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : `${resolvedRoot}${path.sep}`;
  return resolvedCandidate !== resolvedRoot && resolvedCandidate.startsWith(prefix);
}

function assertValidBucket(bucket: string): void {
  if (
    !bucket ||
    bucket.includes('\0') ||
    bucket.includes('/') ||
    bucket.includes('\\') ||
    bucket === '.' ||
    bucket === '..'
  ) {
    throw new ValidationError(`Invalid blob bucket name: '${bucket}'`);
  }
}

function resolveSafeBlobPath(rootDir: string, bucket: string, key: string): string {
  assertValidBucket(bucket);
  if (!key || key.includes('\0') || path.isAbsolute(key) || key.includes('\\')) {
    throw new ValidationError(`Invalid blob object key: '${key}'`);
  }

  const bucketDir = path.resolve(rootDir, bucket);
  if (!isStrictlyWithin(rootDir, bucketDir)) {
    throw new ValidationError(`Blob bucket escapes storage root: '${bucket}'`);
  }

  const targetPath = path.resolve(bucketDir, key);
  if (!isStrictlyWithin(bucketDir, targetPath)) {
    throw new ValidationError(`Blob key escapes bucket root: '${key}'`);
  }

  return targetPath;
}

function encodeKeyPath(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function signUploadToken(
  secret: string,
  bucket: string,
  key: string,
  expiresAtMs: number,
): string {
  const payload = `${bucket}\0${key}\0${expiresAtMs}`;
  const signature = createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return `${expiresAtMs}.${signature}`;
}

function isNodeErrorWithCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === code
  );
}

async function writeFileAtomic(targetPath: string, data: Uint8Array): Promise<void> {
  const dir = path.dirname(targetPath);
  await mkdir(dir, { recursive: true });
  const tempPath = `${targetPath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, data);
    await rename(tempPath, targetPath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
}

export class LocalFsBlobAdapter implements BlobStoragePort {
  private readonly rootDir: string;
  private readonly baseUrl: string;
  private readonly signingSecret: string;
  private readonly tokenTtlMs: number;
  private readonly clock?: ClockPort;

  constructor(options: LocalFsBlobAdapterOptions) {
    this.rootDir = path.resolve(options.rootDir);
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.signingSecret = options.signingSecret ?? randomBytes(32).toString('hex');
    this.tokenTtlMs = options.tokenTtlMs ?? DEFAULT_TOKEN_TTL_MS;
    this.clock = options.clock;
  }

  public async createSignedUpload(
    bucket: string,
    key: string,
  ): Promise<SignedUploadResult> {
    resolveSafeBlobPath(this.rootDir, bucket, key);
    const nowMs = this.clock ? this.clock.now().getTime() : Date.now();
    const expiresAtMs = nowMs + this.tokenTtlMs;
    const token = signUploadToken(this.signingSecret, bucket, key, expiresAtMs);
    const uploadUrl = `${this.getPublicUrl(bucket, key)}?token=${encodeURIComponent(token)}`;
    return { uploadUrl, token };
  }

  public verifyUploadToken(bucket: string, key: string, token: string): boolean {
    try {
      resolveSafeBlobPath(this.rootDir, bucket, key);
    } catch {
      return false;
    }

    const parts = token.split('.');
    if (parts.length !== 2) {
      return false;
    }
    const [expiresAtStr, signature] = parts;
    if (!expiresAtStr || !signature || !DIGITS_RE.test(expiresAtStr) || !HEX_SHA256_RE.test(signature)) {
      return false;
    }

    const expiresAtMs = Number(expiresAtStr);
    const nowMs = this.clock ? this.clock.now().getTime() : Date.now();
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
      return false;
    }

    const expectedToken = signUploadToken(this.signingSecret, bucket, key, expiresAtMs);
    const expectedSig = expectedToken.split('.')[1] ?? '';
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    const actualBuf = Buffer.from(signature, 'hex');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, actualBuf);
  }

  public async putObject(
    bucket: string,
    key: string,
    data: Uint8Array,
    contentType: string,
  ): Promise<void> {
    void contentType;
    const targetPath = resolveSafeBlobPath(this.rootDir, bucket, key);
    await writeFileAtomic(targetPath, data);
  }

  public async downloadObject(bucket: string, key: string): Promise<Uint8Array> {
    const targetPath = resolveSafeBlobPath(this.rootDir, bucket, key);
    try {
      const buffer = await readFile(targetPath);
      return Uint8Array.from(buffer);
    } catch (error) {
      if (isNodeErrorWithCode(error, 'ENOENT')) {
        throw new NotFoundError(`Blob not found: '${bucket}/${key}'`);
      }
      throw error;
    }
  }

  public async deleteObjects(bucket: string, keys: string[]): Promise<void> {
    const resolvedPaths = keys.map((key) =>
      resolveSafeBlobPath(this.rootDir, bucket, key),
    );
    await Promise.all(
      resolvedPaths.map((targetPath) => rm(targetPath, { force: true })),
    );
  }

  public getPublicUrl(bucket: string, key: string): string {
    resolveSafeBlobPath(this.rootDir, bucket, key);
    return `${this.baseUrl}/${encodeURIComponent(bucket)}/${encodeKeyPath(key)}`;
  }
}
