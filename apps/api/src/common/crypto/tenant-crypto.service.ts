import { Inject, Injectable } from '@nestjs/common';
import type { CoreRepositories } from '@logyx/core';
import { CORE_REPOSITORIES } from '../../core/core.tokens.js';
import {
  decryptJsonEnvelope,
  decryptStringEnvelope,
  deriveMasterKek,
  encryptJsonEnvelope,
  encryptStringEnvelope,
  generateRandomDek,
  isEncryptedJsonEnvelope,
  isEncryptedStringEnvelope,
  unwrapDek,
  wrapDek,
  type EncryptionScope,
  type WrappedDekRecord,
} from './envelope-cipher.js';

const DEK_CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedDekEntry {
  readonly dek: Buffer;
  readonly expiresAt: number;
}

function parseJsonRecord(
  raw: string | null | undefined,
): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function isWrappedDekRecord(val: unknown): val is WrappedDekRecord {
  if (!val || typeof val !== 'object') return false;
  const r = val as Record<string, unknown>;
  return (
    r.version === 1 &&
    r.alg === 'AES-256-GCM' &&
    typeof r.iv === 'string' &&
    typeof r.tag === 'string' &&
    typeof r.wrappedKey === 'string'
  );
}

@Injectable()
export class TenantCryptoService {
  private readonly dekCache = new Map<string, CachedDekEntry>();
  private readonly kek: Buffer;

  constructor(
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {
    this.kek = deriveMasterKek();
  }

  public async getTenantDek(
    scope: EncryptionScope,
    tenantId: string,
  ): Promise<Buffer> {
    const cacheKey = `${scope}:${tenantId}`;
    const cached = this.dekCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.dek;
    }

    const dek =
      scope === 'org'
        ? await this.loadOrCreateOrgDek(tenantId)
        : await this.loadOrCreateUserDek(tenantId);

    this.dekCache.set(cacheKey, {
      dek,
      expiresAt: Date.now() + DEK_CACHE_TTL_MS,
    });
    return dek;
  }

  private async loadOrCreateOrgDek(organizationId: string): Promise<Buffer> {
    const org = await this.repos.organizations.findById(organizationId);
    const metadata = parseJsonRecord(org?.metadata);
    if (isWrappedDekRecord(metadata.encryption)) {
      try {
        return unwrapDek(metadata.encryption, this.kek, 'org', organizationId);
      } catch {
        // Fallback if master key rotated in dev
      }
    }

    const freshDek = generateRandomDek();
    const wrapped = wrapDek(freshDek, this.kek, 'org', organizationId);
    if (org) {
      await this.repos.organizations.updateMetadata(
        organizationId,
        JSON.stringify({ ...metadata, encryption: wrapped }),
      );
    }
    return freshDek;
  }

  private async loadOrCreateUserDek(userId: string): Promise<Buffer> {
    const user = await this.repos.users.findById(userId);
    const settings = parseJsonRecord(user?.settings);
    if (isWrappedDekRecord(settings.encryption)) {
      try {
        return unwrapDek(settings.encryption, this.kek, 'user', userId);
      } catch {
        // Fallback if master key rotated in dev
      }
    }

    const freshDek = generateRandomDek();
    const wrapped = wrapDek(freshDek, this.kek, 'user', userId);
    if (user) {
      await this.repos.users.update(userId, {
        settings: JSON.stringify({ ...settings, encryption: wrapped }),
      });
    }
    return freshDek;
  }

  public async encryptJson(
    scope: EncryptionScope,
    tenantId: string,
    entity: string,
    value: unknown,
  ): Promise<unknown> {
    if (value === null || value === undefined || !tenantId) {
      return value;
    }
    const dek = await this.getTenantDek(scope, tenantId);
    return encryptJsonEnvelope(value, dek, { scope, tenantId, entity });
  }

  public async decryptJson<T = unknown>(
    scope: EncryptionScope,
    tenantId: string,
    entity: string,
    value: unknown,
  ): Promise<T> {
    if (!isEncryptedJsonEnvelope(value) || !tenantId) {
      return value as T;
    }
    try {
      const dek = await this.getTenantDek(scope, tenantId);
      return decryptJsonEnvelope<T>(value, dek, { scope, tenantId, entity });
    } catch {
      return value as T;
    }
  }

  public async encryptText(
    scope: EncryptionScope,
    tenantId: string,
    entity: string,
    value: string | null | undefined,
  ): Promise<string | null> {
    if (value === null || value === undefined || value === '' || !tenantId) {
      return value ?? null;
    }
    const dek = await this.getTenantDek(scope, tenantId);
    return encryptStringEnvelope(value, dek, { scope, tenantId, entity });
  }

  public async decryptText(
    scope: EncryptionScope,
    tenantId: string,
    entity: string,
    value: string | null | undefined,
  ): Promise<string | null> {
    if (!isEncryptedStringEnvelope(value) || !tenantId) {
      return value ?? null;
    }
    try {
      const dek = await this.getTenantDek(scope, tenantId);
      return decryptStringEnvelope(value, dek, { scope, tenantId, entity });
    } catch {
      return value;
    }
  }
}
