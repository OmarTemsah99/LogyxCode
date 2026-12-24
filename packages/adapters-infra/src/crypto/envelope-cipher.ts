import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { CryptoScope } from '@logyx/core';

export type EncryptionScope = CryptoScope;

export interface CipherContext {
  readonly scope: EncryptionScope;
  readonly tenantId: string;
  readonly entity: string;
}

export interface WrappedDekRecord {
  readonly version: 1;
  readonly alg: 'AES-256-GCM';
  readonly iv: string;
  readonly tag: string;
  readonly wrappedKey: string;
  readonly createdAt: string;
}

export interface EncryptedJsonEnvelope {
  readonly __lyx_enc: 1;
  readonly alg: 'AES-256-GCM';
  readonly scope: EncryptionScope;
  readonly entity: string;
  readonly iv: string;
  readonly tag: string;
  readonly ct: string;
}

const STRING_ENVELOPE_PREFIX = 'lyx_enc_v1';
const GCM_IV_BYTES = 12;
const DEK_BYTES = 32;
const HEX_64_RE = /^[0-9a-f]{64}$/i;

export function deriveMasterKek(explicitSecret?: string): Buffer {
  const env = process.env as Record<string, string | undefined>;
  const raw =
    explicitSecret ||
    env.ENCRYPTION_MASTER_KEY ||
    env.BETTER_AUTH_SECRET ||
    'logyxcode-local-dev-master-key-fallback-32b';

  if (HEX_64_RE.test(raw.trim())) {
    return Buffer.from(raw.trim(), 'hex');
  }

  const derived = hkdfSync(
    'sha256',
    Buffer.from(raw, 'utf8'),
    Buffer.from('logyxcode-envelope-kek-salt-v1', 'utf8'),
    Buffer.from('logyxcode-aes-256-gcm-kek', 'utf8'),
    DEK_BYTES,
  );
  return Buffer.from(derived);
}

export function generateRandomDek(): Buffer {
  return randomBytes(DEK_BYTES);
}

export function buildAad(context: CipherContext): Buffer {
  return Buffer.from(
    `lyx:v1:${context.scope}:${context.tenantId}:${context.entity}`,
    'utf8',
  );
}

export function wrapDek(
  dek: Buffer,
  kek: Buffer,
  scope: EncryptionScope,
  tenantId: string,
): WrappedDekRecord {
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', kek, iv);
  cipher.setAAD(Buffer.from(`lyx:dek:v1:${scope}:${tenantId}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(dek), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    version: 1,
    alg: 'AES-256-GCM',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    wrappedKey: encrypted.toString('base64'),
    createdAt: new Date().toISOString(),
  };
}

export function unwrapDek(
  record: WrappedDekRecord,
  kek: Buffer,
  scope: EncryptionScope,
  tenantId: string,
): Buffer {
  const iv = Buffer.from(record.iv, 'base64');
  const tag = Buffer.from(record.tag, 'base64');
  const ciphertext = Buffer.from(record.wrappedKey, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', kek, iv);
  decipher.setAAD(Buffer.from(`lyx:dek:v1:${scope}:${tenantId}`, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function isEncryptedJsonEnvelope(
  value: unknown,
): value is EncryptedJsonEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.__lyx_enc === 1 &&
    candidate.alg === 'AES-256-GCM' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.tag === 'string' &&
    typeof candidate.ct === 'string'
  );
}

export function isWrappedDekRecord(value: unknown): value is WrappedDekRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.version === 1 &&
    candidate.alg === 'AES-256-GCM' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.tag === 'string' &&
    typeof candidate.wrappedKey === 'string'
  );
}

export function encryptJsonEnvelope(
  value: unknown,
  dek: Buffer,
  context: CipherContext,
): EncryptedJsonEnvelope {
  if (isEncryptedJsonEnvelope(value)) {
    return value;
  }
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', dek, iv);
  cipher.setAAD(buildAad(context));
  const plaintext = Buffer.from(JSON.stringify(value ?? null), 'utf8');
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    __lyx_enc: 1,
    alg: 'AES-256-GCM',
    scope: context.scope,
    entity: context.entity,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ct.toString('base64'),
  };
}

export function decryptJsonEnvelope<T = unknown>(
  value: unknown,
  dek: Buffer,
  context: CipherContext,
): T {
  if (!isEncryptedJsonEnvelope(value)) {
    return value as T;
  }
  const iv = Buffer.from(value.iv, 'base64');
  const tag = Buffer.from(value.tag, 'base64');
  const ct = Buffer.from(value.ct, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAAD(buildAad(context));
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

export function isEncryptedStringEnvelope(value: unknown): value is string {
  return (
    typeof value === 'string' && value.startsWith(`${STRING_ENVELOPE_PREFIX}:`)
  );
}

export function encryptStringEnvelope(
  value: string,
  dek: Buffer,
  context: CipherContext,
): string {
  if (isEncryptedStringEnvelope(value)) {
    return value;
  }
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', dek, iv);
  cipher.setAAD(buildAad(context));
  const ct = Buffer.concat([
    cipher.update(Buffer.from(value, 'utf8')),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    STRING_ENVELOPE_PREFIX,
    context.scope,
    context.entity,
    iv.toString('base64'),
    tag.toString('base64'),
    ct.toString('base64'),
  ].join(':');
}

export function decryptStringEnvelope(
  value: string,
  dek: Buffer,
  context: CipherContext,
): string {
  if (!isEncryptedStringEnvelope(value)) {
    return value;
  }
  const parts = value.split(':');
  if (parts.length !== 6) {
    return value;
  }
  const [, , , ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64 ?? '', 'base64');
  const tag = Buffer.from(tagB64 ?? '', 'base64');
  const ct = Buffer.from(ctB64 ?? '', 'base64');
  const decipher = createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAAD(buildAad(context));
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
  return decrypted.toString('utf8');
}

export function signHmacTag(payload: string, kek?: Buffer): string {
  const key = kek ?? deriveMasterKek();
  return createHmac('sha256', key).update(payload, 'utf8').digest('hex');
}

export function verifyHmacTag(
  payload: string,
  signature: string,
  kek?: Buffer,
): boolean {
  if (!signature || !HEX_64_RE.test(signature)) {
    return false;
  }
  const expected = Buffer.from(signHmacTag(payload, kek), 'hex');
  const actual = Buffer.from(signature, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}
