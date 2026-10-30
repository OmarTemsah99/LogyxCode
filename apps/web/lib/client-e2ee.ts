export interface WrappedKeySlot {
  readonly salt: string;
  readonly iv: string;
  readonly wrappedCek: string;
}

export interface DualSlotVaultEnvelope {
  readonly __lyx_e2ee: 1;
  readonly alg: 'AES-256-GCM-DUAL-SLOT';
  readonly iv: string;
  readonly ct: string;
  readonly passphraseSlot: WrappedKeySlot;
  readonly recoverySlot: WrappedKeySlot;
  readonly lockedAt: string;
}

export interface LocalPlaygroundSnapshot {
  readonly sceneJson: string;
  readonly theme: 'dark' | 'light';
  readonly updatedAt: string;
}

export const PLAYGROUND_STORAGE_KEY = 'logyx:playground:scene:v1';
export const PLAYGROUND_PENDING_IMPORT_KEY = 'logyx:playground:pending-import:v1';
const PBKDF2_ITERATIONS = 310_000;
const RECOVERY_PREFIX = 'lyx-rec-';

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API (crypto.subtle) is not available');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  if (typeof atob === 'function') {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

function generateRecoveryKeyString(): string {
  const raw = randomBytes(20);
  const hex = Array.from(raw)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const groups = [
    hex.slice(0, 8),
    hex.slice(8, 16),
    hex.slice(16, 24),
    hex.slice(24, 32),
    hex.slice(32, 40),
  ];
  return `${RECOVERY_PREFIX}${groups.join('-')}`;
}

async function deriveKekFromSecret(
  secret: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(secret.trim()),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function wrapCekWithSecret(
  rawCek: Uint8Array,
  secret: string,
  iterations: number,
): Promise<WrappedKeySlot> {
  const subtle = getSubtleCrypto();
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const kek = await deriveKekFromSecret(secret, salt, iterations);
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    kek,
    rawCek as unknown as BufferSource,
  );
  return {
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    wrappedCek: bytesToBase64Url(new Uint8Array(encrypted)),
  };
}

async function unwrapCekWithSecret(
  slot: WrappedKeySlot,
  secret: string,
  iterations: number,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  const salt = base64UrlToBytes(slot.salt);
  const iv = base64UrlToBytes(slot.iv);
  const wrapped = base64UrlToBytes(slot.wrappedCek);
  const kek = await deriveKekFromSecret(secret, salt, iterations);
  const raw = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    kek,
    wrapped as unknown as BufferSource,
  );
  return new Uint8Array(raw);
}

export function isDualSlotVaultEnvelope(
  value: unknown,
): value is DualSlotVaultEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    obj.__lyx_e2ee === 1 &&
    obj.alg === 'AES-256-GCM-DUAL-SLOT' &&
    typeof obj.ct === 'string' &&
    typeof obj.iv === 'string'
  );
}

export async function encryptWithDualSlotVault(
  plaintextValue: unknown,
  passphrase: string,
): Promise<{
  readonly envelope: DualSlotVaultEnvelope;
  readonly recoveryKey: string;
}> {
  if (!passphrase || passphrase.trim().length < 4) {
    throw new Error('Passphrase must be at least 4 characters');
  }
  const subtle = getSubtleCrypto();
  const rawCek = randomBytes(32);
  const cekKey = await subtle.importKey(
    'raw',
    rawCek as unknown as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );

  const contentIv = randomBytes(12);
  const encodedPlaintext = new TextEncoder().encode(
    JSON.stringify(plaintextValue ?? null),
  );
  const ciphertextBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: contentIv as unknown as BufferSource },
    cekKey,
    encodedPlaintext as unknown as BufferSource,
  );

  const recoveryKey = generateRecoveryKeyString();
  const [passphraseSlot, recoverySlot] = await Promise.all([
    wrapCekWithSecret(rawCek, passphrase, PBKDF2_ITERATIONS),
    wrapCekWithSecret(rawCek, recoveryKey, 10_000),
  ]);

  return {
    recoveryKey,
    envelope: {
      __lyx_e2ee: 1,
      alg: 'AES-256-GCM-DUAL-SLOT',
      iv: bytesToBase64Url(contentIv),
      ct: bytesToBase64Url(new Uint8Array(ciphertextBuf)),
      passphraseSlot,
      recoverySlot,
      lockedAt: new Date().toISOString(),
    },
  };
}

export async function decryptDualSlotVault<T = unknown>(
  envelope: DualSlotVaultEnvelope,
  passphraseOrRecoveryKey: string,
): Promise<T> {
  const trimmed = passphraseOrRecoveryKey.trim();
  const isRecovery = trimmed.startsWith(RECOVERY_PREFIX);
  const rawCek = isRecovery
    ? await unwrapCekWithSecret(envelope.recoverySlot, trimmed, 10_000)
    : await unwrapCekWithSecret(
        envelope.passphraseSlot,
        trimmed,
        PBKDF2_ITERATIONS,
      );

  const subtle = getSubtleCrypto();
  const cekKey = await subtle.importKey(
    'raw',
    rawCek as unknown as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plainBuf = await subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64UrlToBytes(envelope.iv) as unknown as BufferSource,
    },
    cekKey,
    base64UrlToBytes(envelope.ct) as unknown as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plainBuf)) as T;
}

/**
 * Excalidraw-style Zero-Knowledge URL Fragment (#hash) Share Link Generator.
 * Browsers never transmit the #hash fragment to the server, so the encryption key
 * and scene stay 100% client-side.
 */
export async function createEncryptedShareHash(
  sceneJson: string,
): Promise<string> {
  const subtle = getSubtleCrypto();
  const rawKey = randomBytes(16);
  const iv = randomBytes(12);
  const key = await subtle.importKey(
    'raw',
    rawKey as unknown as BufferSource,
    { name: 'AES-GCM', length: 128 },
    false,
    ['encrypt'],
  );
  const ctBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    new TextEncoder().encode(sceneJson) as unknown as BufferSource,
  );
  const sceneParam = bytesToBase64Url(new Uint8Array(ctBuf));
  const ivParam = bytesToBase64Url(iv);
  const keyParam = bytesToBase64Url(rawKey);
  return `#scene=${sceneParam}&iv=${ivParam}&key=${keyParam}`;
}

export async function decryptShareHashScene(
  hash: string,
): Promise<string | null> {
  const clean = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!clean.includes('scene=')) return null;
  const params = new URLSearchParams(clean);
  const sceneParam = params.get('scene');
  const ivParam = params.get('iv');
  const keyParam = params.get('key');
  if (!sceneParam || !ivParam || !keyParam) return null;

  try {
    const subtle = getSubtleCrypto();
    const rawKey = base64UrlToBytes(keyParam);
    const iv = base64UrlToBytes(ivParam);
    const ct = base64UrlToBytes(sceneParam);
    const key = await subtle.importKey(
      'raw',
      rawKey as unknown as BufferSource,
      { name: 'AES-GCM', length: 128 },
      false,
      ['decrypt'],
    );
    const plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ct as unknown as BufferSource,
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return null;
  }
}

export function savePlaygroundSceneLocally(
  sceneJson: string,
  theme: 'dark' | 'light',
): void {
  if (typeof window === 'undefined') return;
  try {
    const snapshot: LocalPlaygroundSnapshot = {
      sceneJson,
      theme,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      PLAYGROUND_STORAGE_KEY,
      JSON.stringify(snapshot),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPlaygroundSceneLocally(): LocalPlaygroundSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PLAYGROUND_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.sceneJson !== 'string') return null;
    return {
      sceneJson: parsed.sceneJson,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function markPlaygroundPendingWorkspaceImport(sceneJson: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYGROUND_PENDING_IMPORT_KEY, sceneJson);
  } catch {
    // Ignore storage quota errors
  }
}

export function consumePlaygroundPendingWorkspaceImport(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(PLAYGROUND_PENDING_IMPORT_KEY);
    if (val) {
      window.localStorage.removeItem(PLAYGROUND_PENDING_IMPORT_KEY);
    }
    return val;
  } catch {
    return null;
  }
}
