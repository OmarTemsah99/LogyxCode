import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import {
  buildEntitlementPayload,
  createWebCryptoHmacSigner,
} from '@logyx/core';
import {
  deriveMasterKek,
  signHmacTag,
  verifyHmacTag,
} from '../common/crypto/envelope-cipher.js';

const LOWERCASE_HEX_64 = /^[0-9a-f]{64}$/;
const HEX_64_SECRET =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

interface SecretCase {
  readonly label: string;
  readonly secret: string | undefined;
}

const SECRET_CASES: readonly SecretCase[] = [
  { label: 'fallback secret (undefined)', secret: undefined },
  { label: 'fallback secret (empty string)', secret: '' },
  {
    label: 'custom passphrase (HKDF-SHA256)',
    secret: 'custom-enterprise-passphrase-for-parity',
  },
  { label: '64-character hex secret', secret: HEX_64_SECRET },
];

describe('plan-signer parity (WebCrypto vs Node envelope-cipher)', () => {
  const originalEncryptionKey = process.env.ENCRYPTION_MASTER_KEY;
  const originalAuthSecret = process.env.BETTER_AUTH_SECRET;

  beforeEach(() => {
    delete process.env.ENCRYPTION_MASTER_KEY;
    delete process.env.BETTER_AUTH_SECRET;
  });

  afterEach(() => {
    if (originalEncryptionKey === undefined) {
      delete process.env.ENCRYPTION_MASTER_KEY;
    } else {
      process.env.ENCRYPTION_MASTER_KEY = originalEncryptionKey;
    }
    if (originalAuthSecret === undefined) {
      delete process.env.BETTER_AUTH_SECRET;
    } else {
      process.env.BETTER_AUTH_SECRET = originalAuthSecret;
    }
  });

  describe.each(SECRET_CASES)('$label', ({ secret }) => {
    const payload = buildEntitlementPayload('org_parity_1', 'PRO', 'never');

    it('should produce identical lowercase hex HMAC-SHA256 signatures', async () => {
      const signer = createWebCryptoHmacSigner(() => secret);
      const webCryptoSig = await signer.sign(payload);
      const nodeSig = signHmacTag(payload, deriveMasterKek(secret));

      expect(webCryptoSig).toMatch(LOWERCASE_HEX_64);
      expect(webCryptoSig).toBe(nodeSig);
    });

    it('should match verifyHmacTag and reject tampered/wrong/malformed signatures', async () => {
      const signer = createWebCryptoHmacSigner(() => secret);
      const kek = deriveMasterKek(secret);
      const validSig = signHmacTag(payload, kek);
      const tamperedPayload = buildEntitlementPayload(
        'org_parity_1',
        'TEAM',
        'never',
      );
      const wrongSig = validSig.startsWith('0')
        ? `1${validSig.slice(1)}`
        : `0${validSig.slice(1)}`;
      const invalidSignatures = [
        '',
        'not-hex',
        validSig.slice(0, 62),
        `${validSig}aa`,
        'z'.repeat(64),
      ];

      expect(await signer.verify(payload, validSig)).toBe(true);
      expect(verifyHmacTag(payload, validSig, kek)).toBe(true);

      expect(await signer.verify(tamperedPayload, validSig)).toBe(false);
      expect(verifyHmacTag(tamperedPayload, validSig, kek)).toBe(false);

      expect(await signer.verify(payload, wrongSig)).toBe(false);
      expect(verifyHmacTag(payload, wrongSig, kek)).toBe(false);

      for (const badSig of invalidSignatures) {
        expect(await signer.verify(payload, badSig)).toBe(false);
        expect(verifyHmacTag(payload, badSig, kek)).toBe(false);
      }
    });
  });
});
