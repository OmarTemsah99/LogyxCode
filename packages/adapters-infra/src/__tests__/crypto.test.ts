import { describe, expect, it } from '@jest/globals';
import type { ClockPort } from '@logyx/core';
import {
  AesGcmTenantCryptoAdapter,
  InMemoryTenantKeyStore,
  decryptJsonEnvelope,
  decryptStringEnvelope,
  deriveMasterKek,
  encryptJsonEnvelope,
  encryptStringEnvelope,
  generateRandomDek,
  isEncryptedJsonEnvelope,
  isEncryptedStringEnvelope,
  signHmacTag,
  unwrapDek,
  verifyHmacTag,
  wrapDek,
  type EncryptedJsonEnvelope,
} from '../crypto/aes-gcm.js';
import { NoopCryptoAdapter } from '../crypto/noop.js';

describe('AesGcmTenantCryptoAdapter & envelope-cipher', () => {
  const masterSecret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('round-trips JSON and text payloads per tenant and passes through legacy plaintext', async () => {
    const keyStore = new InMemoryTenantKeyStore();
    const adapter = new AesGcmTenantCryptoAdapter({ keyStore, masterSecret });

    const docBlocks = [{ id: 'b1', type: 'paragraph', content: 'Top secret RFC' }];
    const encryptedJson = await adapter.encryptJson('org', 'org_alpha', 'Document.content', docBlocks);
    expect(isEncryptedJsonEnvelope(encryptedJson)).toBe(true);
    expect(JSON.stringify(encryptedJson)).not.toContain('Top secret RFC');

    const decryptedJson = await adapter.decryptJson<typeof docBlocks>(
      'org',
      'org_alpha',
      'Document.content',
      encryptedJson,
    );
    expect(decryptedJson).toEqual(docBlocks);

    const encryptedText = await adapter.encryptText('user', 'user_1', 'Document.rawContent', 'Private text');
    expect(isEncryptedStringEnvelope(encryptedText)).toBe(true);
    expect(encryptedText).not.toContain('Private text');
    expect(
      await adapter.decryptText('user', 'user_1', 'Document.rawContent', encryptedText),
    ).toBe('Private text');

    // Empty / null / legacy plaintext passthrough
    expect(await adapter.encryptJson('org', 'org_alpha', 'f', null)).toBeNull();
    expect(await adapter.encryptText('org', 'org_alpha', 'f', '')).toBe('');
    expect(await adapter.decryptJson('org', 'org_alpha', 'f', docBlocks)).toEqual(docBlocks);
    expect(await adapter.decryptText('org', 'org_alpha', 'f', 'legacy plain')).toBe('legacy plain');
  });

  it('isolates tenants and rejects tampered ciphertext or wrong-tenant AAD', async () => {
    const kek = deriveMasterKek(masterSecret);
    const dek = generateRandomDek();
    const wrapped = wrapDek(dek, kek, 'org', 'org_alpha');
    expect(unwrapDek(wrapped, kek, 'org', 'org_alpha').equals(dek)).toBe(true);
    expect(() => unwrapDek(wrapped, kek, 'org', 'org_beta')).toThrow();

    const jsonEnv = encryptJsonEnvelope({ secret: 'yes' }, dek, {
      scope: 'org',
      tenantId: 'org_alpha',
      entity: 'Document.content',
    });
    expect(() =>
      decryptJsonEnvelope(jsonEnv, dek, {
        scope: 'org',
        tenantId: 'org_beta',
        entity: 'Document.content',
      }),
    ).toThrow();

    const strEnv = encryptStringEnvelope('hello', dek, {
      scope: 'org',
      tenantId: 'org_alpha',
      entity: 'Document.rawContent',
    });
    expect(() =>
      decryptStringEnvelope(strEnv, dek, {
        scope: 'org',
        tenantId: 'org_beta',
        entity: 'Document.rawContent',
      }),
    ).toThrow();

    // Adapter never leaks plaintext when called under wrong tenant or with tampered tag
    const adapter = new AesGcmTenantCryptoAdapter({ masterSecret });
    const sealed = (await adapter.encryptJson('org', 'org_alpha', 'Document.content', {
      token: 'sensitive',
    })) as EncryptedJsonEnvelope;
    const wrongTenantOut = await adapter.decryptJson('org', 'org_beta', 'Document.content', sealed);
    expect(wrongTenantOut).toEqual(sealed);
    expect(JSON.stringify(wrongTenantOut)).not.toContain('sensitive');

    const tampered: EncryptedJsonEnvelope = {
      ...sealed,
      tag: Buffer.from(sealed.tag, 'base64').map((b) => b ^ 0xff).toString('base64'),
    };
    const tamperedOut = await adapter.decryptJson('org', 'org_alpha', 'Document.content', tampered);
    expect(tamperedOut).toEqual(tampered);

    const sealedText = await adapter.encryptText('org', 'org_alpha', 'f', 'secret-line');
    expect(await adapter.decryptText('org', 'org_beta', 'f', sealedText)).toBe(sealedText);
  });

  it('refreshes DEK cache after TTL and verifies HMAC tags', async () => {
    let nowMs = 1_000_000;
    const clock: ClockPort = { now: () => new Date(nowMs) };
    const adapter = new AesGcmTenantCryptoAdapter({
      masterSecret,
      cacheTtlMs: 5_000,
      clock,
    });

    const dek1 = await adapter.getTenantDek('org', 'org_cache');
    nowMs += 6_000;
    const dek2 = await adapter.getTenantDek('org', 'org_cache');
    expect(dek2.equals(dek1)).toBe(true);

    const kek = deriveMasterKek('hmac-secret');
    const tag = signHmacTag('payload-1', kek);
    expect(verifyHmacTag('payload-1', tag, kek)).toBe(true);
    expect(verifyHmacTag('payload-2', tag, kek)).toBe(false);
    expect(verifyHmacTag('payload-1', 'bad', kek)).toBe(false);
  });
});

describe('NoopCryptoAdapter', () => {
  it('passes JSON and text values through unmodified', async () => {
    const adapter = new NoopCryptoAdapter();
    const obj = { plain: true };
    expect(await adapter.encryptJson('org', 'o1', 'f', obj)).toBe(obj);
    expect(await adapter.decryptJson('org', 'o1', 'f', obj)).toBe(obj);
    expect(await adapter.encryptText('user', 'u1', 'f', 'hello')).toBe('hello');
    expect(await adapter.decryptText('user', 'u1', 'f', 'hello')).toBe('hello');
  });
});
