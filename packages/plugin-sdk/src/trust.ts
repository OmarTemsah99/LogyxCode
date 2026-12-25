import { z } from 'zod';
import type { MarketplacePluginEntry } from './catalog.js';

export const pluginTrustStatusSchema = z.enum([
  'verified',
  'unverified',
  'unsafe',
]);
export type PluginTrustStatus = z.infer<typeof pluginTrustStatusSchema>;

export const pluginVerificationMetaSchema = z.object({
  status: pluginTrustStatusSchema,
  reviewedBy: z.string().trim().min(1).max(120).optional(),
  reviewedAt: z.string().trim().min(1).max(64).optional(),
  sha256: z
    .string()
    .regex(
      /^[a-f0-9]{64}$/i,
      'SHA-256 digest must be 64 hexadecimal characters.',
    )
    .optional(),
  notes: z.string().trim().max(400).optional(),
});
export type PluginVerificationMeta = z.infer<
  typeof pluginVerificationMetaSchema
>;

export const pluginSafetyAdvisorySchema = z.object({
  advisoryId: z.string().min(1).max(80),
  pluginId: z.string().min(1).max(64),
  affectedVersions: z.array(z.string().min(1)).min(1),
  severity: z.enum(['high', 'critical']),
  reason: z.string().trim().min(1).max(400),
  publishedAt: z.string().trim().min(1).max(64),
});
export type PluginSafetyAdvisory = z.infer<typeof pluginSafetyAdvisorySchema>;

export interface RemovedUnsafePluginNotice {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly version: string;
  readonly advisoryId: string;
  readonly reason: string;
  readonly removedAt: string;
}

export interface EvaluatePluginTrustInput {
  readonly pluginId: string;
  readonly version: string;
  readonly entryCode: string;
  readonly catalogEntry?: MarketplacePluginEntry | null;
  readonly advisories?: readonly PluginSafetyAdvisory[];
}

export interface PluginTrustEvaluation {
  readonly status: PluginTrustStatus;
  readonly verifiedBy: string | null;
  readonly verifiedAt: string | null;
  readonly bundleSha256: string;
  readonly integrityValid: boolean;
  readonly advisory: PluginSafetyAdvisory | null;
  readonly reason: string | null;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_INIT = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
  0x1f83d9ab, 0x5be0cd19,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function toHexWord(word: number): string {
  return (word >>> 0).toString(16).padStart(8, '0');
}

function appendUtf8CodePoint(bytes: number[], codePoint: number): void {
  if (codePoint <= 0x7f) {
    bytes.push(codePoint);
    return;
  }
  if (codePoint <= 0x7ff) {
    bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    return;
  }
  if (codePoint <= 0xffff) {
    bytes.push(
      0xe0 | (codePoint >> 12),
      0x80 | ((codePoint >> 6) & 0x3f),
      0x80 | (codePoint & 0x3f),
    );
    return;
  }
  bytes.push(
    0xf0 | (codePoint >> 18),
    0x80 | ((codePoint >> 12) & 0x3f),
    0x80 | ((codePoint >> 6) & 0x3f),
    0x80 | (codePoint & 0x3f),
  );
}

function encodeUtf8Fallback(input: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let codePoint = input.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      } else {
        codePoint = 0xfffd;
      }
    } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
      codePoint = 0xfffd;
    }
    appendUtf8CodePoint(bytes, codePoint);
  }
  return new Uint8Array(bytes);
}

function encodeUtf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  return encodeUtf8Fallback(input);
}

export function computeSha256Hex(input: string): string {
  const bytes = encodeUtf8Bytes(input);
  const length = bytes.length;
  const paddedLength = Math.ceil((length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[length] = 0x80;

  const view = new DataView(padded.buffer);
  const bitLength = length * 8;
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  const hash = new Uint32Array(SHA256_INIT);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = hash[0]!;
    let b = hash[1]!;
    let c = hash[2]!;
    let d = hash[3]!;
    let e = hash[4]!;
    let f = hash[5]!;
    let g = hash[6]!;
    let h = hash[7]!;

    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    hash[0] = (hash[0]! + a) >>> 0;
    hash[1] = (hash[1]! + b) >>> 0;
    hash[2] = (hash[2]! + c) >>> 0;
    hash[3] = (hash[3]! + d) >>> 0;
    hash[4] = (hash[4]! + e) >>> 0;
    hash[5] = (hash[5]! + f) >>> 0;
    hash[6] = (hash[6]! + g) >>> 0;
    hash[7] = (hash[7]! + h) >>> 0;
  }

  return Array.from(hash, toHexWord).join('');
}

export function matchesAdvisoryVersion(
  version: string,
  affectedVersions: readonly string[],
): boolean {
  return affectedVersions.some((entry) => entry === '*' || entry === version);
}

export function findSafetyAdvisory(
  pluginId: string,
  version: string,
  advisories: readonly PluginSafetyAdvisory[],
): PluginSafetyAdvisory | null {
  for (const advisory of advisories) {
    if (
      advisory.pluginId === pluginId &&
      matchesAdvisoryVersion(version, advisory.affectedVersions)
    ) {
      return advisory;
    }
  }
  return null;
}

export function evaluatePluginTrust({
  pluginId,
  version,
  entryCode,
  catalogEntry,
  advisories = [],
}: EvaluatePluginTrustInput): PluginTrustEvaluation {
  const bundleSha256 = computeSha256Hex(entryCode);
  const advisory = findSafetyAdvisory(pluginId, version, advisories);
  if (advisory) {
    return {
      status: 'unsafe',
      verifiedBy: null,
      verifiedAt: null,
      bundleSha256,
      integrityValid: false,
      advisory,
      reason: advisory.reason,
    };
  }

  if (catalogEntry && catalogEntry.verification.status === 'verified') {
    if (catalogEntry.manifest.version !== version) {
      return {
        status: 'unverified',
        verifiedBy: catalogEntry.verification.reviewedBy ?? null,
        verifiedAt: catalogEntry.verification.reviewedAt ?? null,
        bundleSha256,
        integrityValid: true,
        advisory: null,
        reason: `Installed version v${version} is older than the latest verified release v${catalogEntry.manifest.version}. Update to verify.`,
      };
    }
    const expectedSha256 = (
      catalogEntry.verification.sha256 ??
      computeSha256Hex(catalogEntry.bundleSource)
    ).toLowerCase();
    if (bundleSha256 === expectedSha256) {
      return {
        status: 'verified',
        verifiedBy: catalogEntry.verification.reviewedBy ?? null,
        verifiedAt: catalogEntry.verification.reviewedAt ?? null,
        bundleSha256,
        integrityValid: true,
        advisory: null,
        reason: null,
      };
    }
    return {
      status: 'unverified',
      verifiedBy: catalogEntry.verification.reviewedBy ?? null,
      verifiedAt: catalogEntry.verification.reviewedAt ?? null,
      bundleSha256,
      integrityValid: false,
      advisory: null,
      reason:
        'Bundle SHA-256 hash does not match the LogyxCode reviewed release.',
    };
  }

  return {
    status: 'unverified',
    verifiedBy: null,
    verifiedAt: null,
    bundleSha256,
    integrityValid: true,
    advisory: null,
    reason: 'This plugin has not been verified by the LogyxCode Review Team.',
  };
}
