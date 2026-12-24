import { describe, expect, it, jest } from '@jest/globals';
import {
  decryptJsonEnvelope,
  deriveMasterKek,
  encryptJsonEnvelope,
  generateRandomDek,
  isEncryptedJsonEnvelope,
  isEncryptedStringEnvelope,
  signHmacTag,
  unwrapDek,
  verifyHmacTag,
  wrapDek,
} from './envelope-cipher.js';
import { TenantCryptoService } from './tenant-crypto.service.js';

describe('TenantCryptoService & AES-256-GCM Envelope Cipher', () => {
  const createMockPrisma = () => {
    const orgStore = new Map<string, { id: string; metadata: string | null }>([
      ['org_alpha', { id: 'org_alpha', metadata: '{}' }],
      ['org_beta', { id: 'org_beta', metadata: '{}' }],
    ]);
    const userStore = new Map<string, { id: string; settings: string | null }>([
      ['user_1', { id: 'user_1', settings: '{}' }],
    ]);

    return {
      orgStore,
      userStore,
      orm: {
        public: {
          Organization: {
            first: jest.fn(async ({ id }: { id: string }) => orgStore.get(id) ?? null),
            where: jest.fn(({ id }: { id: string }) => ({
              updateFirst: jest.fn(async (patch: { metadata: string }) => {
                const existing = orgStore.get(id);
                if (existing) {
                  orgStore.set(id, { ...existing, metadata: patch.metadata });
                }
              }),
            })),
          },
          User: {
            first: jest.fn(async ({ id }: { id: string }) => userStore.get(id) ?? null),
            where: jest.fn(({ id }: { id: string }) => ({
              updateFirst: jest.fn(async (patch: { settings: string }) => {
                const existing = userStore.get(id);
                if (existing) {
                  userStore.set(id, { ...existing, settings: patch.settings });
                }
              }),
            })),
          },
        },
      },
    };
  };

  it('should wrap and unwrap per-tenant DEKs with AES-256-GCM and reject cross-tenant AAD swaps', () => {
    const kek = deriveMasterKek('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
    const dek = generateRandomDek();
    const wrapped = wrapDek(dek, kek, 'org', 'org_alpha');

    const unwrapped = unwrapDek(wrapped, kek, 'org', 'org_alpha');
    expect(unwrapped.equals(dek)).toBe(true);

    expect(() => unwrapDek(wrapped, kek, 'org', 'org_beta')).toThrow();
  });

  it('should encrypt and decrypt JSON and text payloads per workspace and isolate tenants via AAD', async () => {
    const mockPrisma = createMockPrisma();
    const service = new TenantCryptoService(mockPrisma as never);

    const docBlocks = [{ id: 'b1', type: 'paragraph', content: 'Top secret RFC' }];
    const encryptedJson = await service.encryptJson(
      'org',
      'org_alpha',
      'Document.content',
      docBlocks,
    );

    expect(isEncryptedJsonEnvelope(encryptedJson)).toBe(true);
    expect(JSON.stringify(encryptedJson)).not.toContain('Top secret RFC');

    const decryptedJson = await service.decryptJson<typeof docBlocks>(
      'org',
      'org_alpha',
      'Document.content',
      encryptedJson,
    );
    expect(decryptedJson).toEqual(docBlocks);

    // Attempting to decrypt org_alpha's envelope under org_beta's context must fail AAD verification
    const dekAlpha = await service.getTenantDek('org', 'org_alpha');
    const rawEnvelope = encryptJsonEnvelope(docBlocks, dekAlpha, {
      scope: 'org',
      tenantId: 'org_alpha',
      entity: 'Document.content',
    });
    expect(() =>
      decryptJsonEnvelope(rawEnvelope, dekAlpha, {
        scope: 'org',
        tenantId: 'org_beta',
        entity: 'Document.content',
      }),
    ).toThrow();

    // Text encryption round-trip for personal user scope
    const cipherText = await service.encryptText(
      'user',
      'user_1',
      'TicketComment.content',
      'Private comment body',
    );
    expect(isEncryptedStringEnvelope(cipherText)).toBe(true);
    expect(cipherText).not.toContain('Private comment body');

    const plainText = await service.decryptText(
      'user',
      'user_1',
      'TicketComment.content',
      cipherText,
    );
    expect(plainText).toBe('Private comment body');
  });

  it('should transparently pass through legacy unencrypted JSON and text records', async () => {
    const mockPrisma = createMockPrisma();
    const service = new TenantCryptoService(mockPrisma as never);

    const legacyJson = [{ id: 'legacy', text: 'Plaintext block' }];
    const outJson = await service.decryptJson(
      'org',
      'org_alpha',
      'Document.content',
      legacyJson,
    );
    expect(outJson).toEqual(legacyJson);

    const outText = await service.decryptText(
      'org',
      'org_alpha',
      'Document.rawContent',
      'Legacy plaintext string',
    );
    expect(outText).toBe('Legacy plaintext string');
  });

  it('should sign and verify HMAC-SHA256 tags with constant-time comparison', () => {
    const kek = deriveMasterKek('secret-master-key-for-hmac-test');
    const payload = 'org_alpha:FOUNDER_UNLIMITED:never';
    const sig = signHmacTag(payload, kek);

    expect(verifyHmacTag(payload, sig, kek)).toBe(true);
    expect(verifyHmacTag('org_alpha:PRO:never', sig, kek)).toBe(false);
    expect(verifyHmacTag(payload, 'invalid-hex', kek)).toBe(false);
  });
});
