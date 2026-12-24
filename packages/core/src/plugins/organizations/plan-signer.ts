import type { PlanTier } from '../../domain/entities.js';
import type { HmacSignerPort } from '../../ports/crypto.port.js';

const FALLBACK_MASTER_SECRET = 'logyxcode-local-dev-master-key-fallback-32b';
const HKDF_SALT = 'logyxcode-envelope-kek-salt-v1';
const HKDF_INFO = 'logyxcode-aes-256-gcm-kek';
const HEX_64_PATTERN = /^[0-9a-fA-F]{64}$/;
const encoder = new TextEncoder();

export function buildEntitlementPayload(
  workspaceId: string,
  tier: PlanTier,
  expiresAt: string,
): string {
  return `lyx:plan:v1:${workspaceId}:${tier}:${expiresAt}`;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const length = hex.length / 2;
  const out = new Uint8Array(new ArrayBuffer(length));
  for (let i = 0; i < length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

function constantTimeEqualHex(expectedHex: string, actualHex: string): boolean {
  const expected = hexToBytes(expectedHex);
  const actual = hexToBytes(actualHex);
  if (expected.length !== actual.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= (expected[i] ?? 0) ^ (actual[i] ?? 0);
  }
  return diff === 0;
}

async function deriveHmacKey(rawSecret: string): Promise<CryptoKey> {
  let keyBytes: Uint8Array<ArrayBuffer>;
  if (HEX_64_PATTERN.test(rawSecret)) {
    keyBytes = hexToBytes(rawSecret);
  } else {
    const ikm = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(rawSecret),
      'HKDF',
      false,
      ['deriveBits'],
    );
    const derived = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: encoder.encode(HKDF_SALT),
        info: encoder.encode(HKDF_INFO),
      },
      ikm,
      256,
    );
    keyBytes = new Uint8Array(derived);
  }

  return globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

export function createWebCryptoHmacSigner(
  getMasterSecret?: () => string | undefined,
): HmacSignerPort {
  let cachedRaw: string | null = null;
  let cachedKey: CryptoKey | null = null;

  const resolveKey = async (): Promise<CryptoKey> => {
    const candidate = getMasterSecret?.()?.trim();
    const raw =
      candidate && candidate.length > 0 ? candidate : FALLBACK_MASTER_SECRET;
    if (cachedKey && cachedRaw === raw) {
      return cachedKey;
    }
    const derived = await deriveHmacKey(raw);
    cachedRaw = raw;
    cachedKey = derived;
    return derived;
  };

  const sign = async (payload: string): Promise<string> => {
    const key = await resolveKey();
    const signature = await globalThis.crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode(payload),
    );
    return bytesToHex(new Uint8Array(signature));
  };

  const verify = async (payload: string, signature: string): Promise<boolean> => {
    if (!signature || !HEX_64_PATTERN.test(signature)) {
      return false;
    }
    const expected = await sign(payload);
    return constantTimeEqualHex(expected, signature);
  };

  return { sign, verify };
}
