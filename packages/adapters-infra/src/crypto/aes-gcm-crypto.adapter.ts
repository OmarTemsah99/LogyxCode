import type { ClockPort, CryptoPort, CryptoScope } from '@logyx/core';
import {
  decryptJsonEnvelope,
  decryptStringEnvelope,
  deriveMasterKek,
  encryptJsonEnvelope,
  encryptStringEnvelope,
  generateRandomDek,
  isEncryptedJsonEnvelope,
  isEncryptedStringEnvelope,
  isWrappedDekRecord,
  unwrapDek,
  wrapDek,
  type WrappedDekRecord,
} from './envelope-cipher.js';

const DEFAULT_DEK_CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedDekEntry {
  readonly dek: Buffer;
  readonly expiresAt: number;
}

export interface TenantKeyStore {
  getWrappedDek(scope: CryptoScope, scopeId: string): Promise<WrappedDekRecord | null>;
  saveWrappedDek(
    scope: CryptoScope,
    scopeId: string,
    record: WrappedDekRecord,
  ): Promise<void>;
}

export class InMemoryTenantKeyStore implements TenantKeyStore {
  private readonly records = new Map<string, WrappedDekRecord>();

  public async getWrappedDek(
    scope: CryptoScope,
    scopeId: string,
  ): Promise<WrappedDekRecord | null> {
    return this.records.get(`${scope}:${scopeId}`) ?? null;
  }

  public async saveWrappedDek(
    scope: CryptoScope,
    scopeId: string,
    record: WrappedDekRecord,
  ): Promise<void> {
    this.records.set(`${scope}:${scopeId}`, record);
  }
}

export interface AesGcmTenantCryptoAdapterOptions {
  readonly keyStore?: TenantKeyStore;
  readonly masterSecret?: string;
  readonly kek?: Buffer;
  readonly cacheTtlMs?: number;
  readonly clock?: ClockPort;
}

export class AesGcmTenantCryptoAdapter implements CryptoPort {
  private readonly keyStore: TenantKeyStore;
  private readonly kek: Buffer;
  private readonly cacheTtlMs: number;
  private readonly clock?: ClockPort;
  private readonly dekCache = new Map<string, CachedDekEntry>();

  constructor(options: AesGcmTenantCryptoAdapterOptions = {}) {
    this.keyStore = options.keyStore ?? new InMemoryTenantKeyStore();
    this.kek = options.kek ?? deriveMasterKek(options.masterSecret);
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_DEK_CACHE_TTL_MS;
    this.clock = options.clock;
  }

  public async getTenantDek(scope: CryptoScope, scopeId: string): Promise<Buffer> {
    const cacheKey = `${scope}:${scopeId}`;
    const nowMs = this.clock ? this.clock.now().getTime() : Date.now();
    const cached = this.dekCache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      return cached.dek;
    }

    const dek = await this.loadOrCreateDek(scope, scopeId);
    this.dekCache.set(cacheKey, {
      dek,
      expiresAt: nowMs + this.cacheTtlMs,
    });
    return dek;
  }

  public async encryptJson(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: unknown,
  ): Promise<unknown> {
    if (value === null || value === undefined || !scopeId) {
      return value;
    }
    const dek = await this.getTenantDek(scope, scopeId);
    return encryptJsonEnvelope(value, dek, { scope, tenantId: scopeId, entity: field });
  }

  public async decryptJson<T = unknown>(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: unknown,
  ): Promise<T> {
    if (!isEncryptedJsonEnvelope(value) || !scopeId) {
      return value as T;
    }
    try {
      const dek = await this.getTenantDek(scope, scopeId);
      return decryptJsonEnvelope<T>(value, dek, { scope, tenantId: scopeId, entity: field });
    } catch {
      return value as T;
    }
  }

  public async encryptText(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: string,
  ): Promise<string> {
    if (value === '' || !scopeId) {
      return value;
    }
    const dek = await this.getTenantDek(scope, scopeId);
    return encryptStringEnvelope(value, dek, { scope, tenantId: scopeId, entity: field });
  }

  public async decryptText(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: string,
  ): Promise<string> {
    if (!isEncryptedStringEnvelope(value) || !scopeId) {
      return value;
    }
    try {
      const dek = await this.getTenantDek(scope, scopeId);
      return decryptStringEnvelope(value, dek, { scope, tenantId: scopeId, entity: field });
    } catch {
      return value;
    }
  }

  private async loadOrCreateDek(
    scope: CryptoScope,
    scopeId: string,
  ): Promise<Buffer> {
    const existing = await this.keyStore.getWrappedDek(scope, scopeId);
    if (isWrappedDekRecord(existing)) {
      try {
        return unwrapDek(existing, this.kek, scope, scopeId);
      } catch {
        // Master key rotated or corrupted record; generate a replacement DEK
      }
    }

    const freshDek = generateRandomDek();
    const wrapped = wrapDek(freshDek, this.kek, scope, scopeId);
    await this.keyStore.saveWrappedDek(scope, scopeId, wrapped);
    return freshDek;
  }
}
