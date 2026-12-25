import type { CryptoPort, CryptoScope } from '@logyx/core';
import type { TauriInvokeFn } from './tauri-ipc.js';

export const DEFAULT_MASTER_KEY_ACCOUNT = 'master-encryption-key';
const STRING_ENVELOPE_PREFIX = 'lyx_enc_v1';
const HKDF_SALT = 'logyxcode-desktop-hkdf-salt-v1';
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const HEX_64_RE = /^[0-9a-f]{64}$/i;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface EncryptedJsonEnvelope {
  readonly __lyx_enc: 1;
  readonly alg: 'AES-256-GCM';
  readonly scope: CryptoScope;
  readonly entity: string;
  readonly iv: string;
  readonly tag: string;
  readonly ct: string;
}

export interface WebCryptoAesGcmAdapterOptions {
  readonly masterKeyHex?: string;
  readonly getMasterKeyHex?: () => Promise<string>;
  readonly keychain?: TauriKeychainStore;
  readonly account?: string;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function hexToBytes(hex: string): Uint8Array {
  const trimmed = hex.trim();
  if (!HEX_64_RE.test(trimmed)) {
    throw new Error('Master encryption key must be a 64-character hex string');
  }
  const out = new Uint8Array(trimmed.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return globalThis.btoa(binary);
}

function base64ToBytes(encoded: string): Uint8Array {
  const binary = globalThis.atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function buildAad(scope: CryptoScope, scopeId: string, field: string): ArrayBuffer {
  return toArrayBuffer(textEncoder.encode(`lyx:v1:${scope}:${scopeId}:${field}`));
}

function concatBytes(first: Uint8Array, second: Uint8Array): ArrayBuffer {
  const combined = new Uint8Array(first.byteLength + second.byteLength);
  combined.set(first, 0);
  combined.set(second, first.byteLength);
  return combined.buffer;
}

export function isEncryptedJsonEnvelope(
  value: unknown,
): value is EncryptedJsonEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return (
    rec.__lyx_enc === 1 &&
    rec.alg === 'AES-256-GCM' &&
    typeof rec.iv === 'string' &&
    typeof rec.tag === 'string' &&
    typeof rec.ct === 'string'
  );
}

export function isEncryptedStringEnvelope(value: unknown): value is string {
  return (
    typeof value === 'string' && value.startsWith(`${STRING_ENVELOPE_PREFIX}:`)
  );
}

async function encryptBytes(
  key: CryptoKey,
  plaintext: Uint8Array,
  scope: CryptoScope,
  scopeId: string,
  field: string,
): Promise<{ iv: string; tag: string; ct: string }> {
  const iv = new Uint8Array(GCM_IV_BYTES);
  globalThis.crypto.getRandomValues(iv);
  const encrypted = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: buildAad(scope, scopeId, field),
        tagLength: GCM_TAG_BYTES * 8,
      },
      key,
      toArrayBuffer(plaintext),
    ),
  );
  const splitAt = encrypted.byteLength - GCM_TAG_BYTES;
  return {
    iv: bytesToBase64(iv),
    tag: bytesToBase64(encrypted.subarray(splitAt)),
    ct: bytesToBase64(encrypted.subarray(0, splitAt)),
  };
}

async function decryptBytes(
  key: CryptoKey,
  parts: { iv: string; tag: string; ct: string },
  scope: CryptoScope,
  scopeId: string,
  field: string,
): Promise<Uint8Array> {
  const iv = base64ToBytes(parts.iv);
  const tag = base64ToBytes(parts.tag);
  const ct = base64ToBytes(parts.ct);
  const decrypted = await globalThis.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: buildAad(scope, scopeId, field),
      tagLength: GCM_TAG_BYTES * 8,
    },
    key,
    concatBytes(ct, tag),
  );
  return new Uint8Array(decrypted);
}

export class TauriKeychainStore {
  constructor(private readonly invoke: TauriInvokeFn) {}

  public async set(account: string, secret: string): Promise<void> {
    await this.invoke('keychain_set', { account, secret });
  }

  public async get(account: string): Promise<string | null> {
    const raw = await this.invoke('keychain_get', { account });
    if (raw === null || raw === undefined) {
      return null;
    }
    if (typeof raw !== 'string') {
      throw new Error('keychain_get IPC command must return a string or null');
    }
    return raw;
  }

  public async delete(account: string): Promise<boolean> {
    const raw = await this.invoke('keychain_delete', { account });
    return raw === true;
  }

  public async getOrCreateMasterKey(
    account: string = DEFAULT_MASTER_KEY_ACCOUNT,
  ): Promise<string> {
    const raw = await this.invoke('keychain_get_or_create_master_key', {
      account,
    });
    if (typeof raw !== 'string' || !HEX_64_RE.test(raw.trim())) {
      throw new Error(
        'keychain_get_or_create_master_key must return a 64-character hex string',
      );
    }
    return raw.trim().toLowerCase();
  }
}

export class WebCryptoAesGcmAdapter implements CryptoPort {
  private readonly keyCache = new Map<string, CryptoKey>();
  private hkdfBaseKeyPromise: Promise<CryptoKey> | null = null;
  private readonly masterKeyProvider: () => Promise<string>;

  constructor(options: WebCryptoAesGcmAdapterOptions) {
    if (options.masterKeyHex) {
      const staticHex = options.masterKeyHex;
      this.masterKeyProvider = async () => staticHex;
      return;
    }
    if (options.getMasterKeyHex) {
      this.masterKeyProvider = options.getMasterKeyHex;
      return;
    }
    if (options.keychain) {
      const store = options.keychain;
      const account = options.account ?? DEFAULT_MASTER_KEY_ACCOUNT;
      this.masterKeyProvider = () => store.getOrCreateMasterKey(account);
      return;
    }
    throw new Error(
      'WebCryptoAesGcmAdapter requires masterKeyHex, getMasterKeyHex, or keychain',
    );
  }

  public async encryptJson(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: unknown,
  ): Promise<unknown> {
    if (isEncryptedJsonEnvelope(value)) {
      return value;
    }
    const key = await this.deriveFieldKey(scope, scopeId, field);
    const plaintext = textEncoder.encode(JSON.stringify(value ?? null));
    const encrypted = await encryptBytes(key, plaintext, scope, scopeId, field);
    const envelope: EncryptedJsonEnvelope = {
      __lyx_enc: 1,
      alg: 'AES-256-GCM',
      scope,
      entity: field,
      ...encrypted,
    };
    return envelope;
  }

  public async decryptJson<T = unknown>(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: unknown,
  ): Promise<T> {
    if (!isEncryptedJsonEnvelope(value)) {
      return value as T;
    }
    const key = await this.deriveFieldKey(scope, scopeId, field);
    const plaintext = await decryptBytes(key, value, scope, scopeId, field);
    return JSON.parse(textDecoder.decode(plaintext)) as T;
  }

  public async encryptText(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: string,
  ): Promise<string> {
    if (isEncryptedStringEnvelope(value)) {
      return value;
    }
    const key = await this.deriveFieldKey(scope, scopeId, field);
    const encrypted = await encryptBytes(
      key,
      textEncoder.encode(value),
      scope,
      scopeId,
      field,
    );
    return [
      STRING_ENVELOPE_PREFIX,
      scope,
      field,
      encrypted.iv,
      encrypted.tag,
      encrypted.ct,
    ].join(':');
  }

  public async decryptText(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: string,
  ): Promise<string> {
    if (!isEncryptedStringEnvelope(value)) {
      return value;
    }
    const parts = value.split(':');
    if (parts.length !== 6) {
      return value;
    }
    const [, , , iv, tag, ct] = parts;
    const key = await this.deriveFieldKey(scope, scopeId, field);
    const plaintext = await decryptBytes(
      key,
      { iv: iv ?? '', tag: tag ?? '', ct: ct ?? '' },
      scope,
      scopeId,
      field,
    );
    return textDecoder.decode(plaintext);
  }

  private async getBaseKey(): Promise<CryptoKey> {
    if (!this.hkdfBaseKeyPromise) {
      this.hkdfBaseKeyPromise = this.masterKeyProvider()
        .then((hex) =>
          globalThis.crypto.subtle.importKey(
            'raw',
            toArrayBuffer(hexToBytes(hex)),
            'HKDF',
            false,
            ['deriveKey'],
          ),
        )
        .catch((error: unknown) => {
          this.hkdfBaseKeyPromise = null;
          throw error;
        });
    }
    return this.hkdfBaseKeyPromise;
  }

  private async deriveFieldKey(
    scope: CryptoScope,
    scopeId: string,
    field: string,
  ): Promise<CryptoKey> {
    const cacheKey = `${scope}:${scopeId}:${field}`;
    const existing = this.keyCache.get(cacheKey);
    if (existing) {
      return existing;
    }
    const baseKey = await this.getBaseKey();
    const derived = await globalThis.crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(textEncoder.encode(HKDF_SALT)),
        info: toArrayBuffer(
          textEncoder.encode(`lyx:key:v1:${scope}:${scopeId}:${field}`),
        ),
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    this.keyCache.set(cacheKey, derived);
    return derived;
  }
}
