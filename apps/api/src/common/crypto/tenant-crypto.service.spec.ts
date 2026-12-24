import { describe, expect, it, jest } from '@jest/globals';
import type {
  CoreRepositories,
  OrganizationEntity,
  UserEntity,
} from '@logyx/core';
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

const NOW = new Date('2026-01-01T00:00:00.000Z');

function createMockRepos() {
  const orgStore = new Map<string, OrganizationEntity>([
    [
      'org_alpha',
      {
        id: 'org_alpha',
        name: 'Alpha',
        slug: 'alpha',
        logo: null,
        metadata: '{}',
        createdAt: NOW,
      },
    ],
    [
      'org_beta',
      {
        id: 'org_beta',
        name: 'Beta',
        slug: 'beta',
        logo: null,
        metadata: '{}',
        createdAt: NOW,
      },
    ],
  ]);
  const userStore = new Map<string, UserEntity>([
    [
      'user_1',
      {
        id: 'user_1',
        name: 'User 1',
        email: 'user1@test.com',
        emailVerified: true,
        image: null,
        settings: '{}',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  ]);

  const findOrgById = jest.fn<CoreRepositories['organizations']['findById']>(
    async (id) => orgStore.get(id) ?? null,
  );
  const updateOrgMetadata = jest.fn<
    CoreRepositories['organizations']['updateMetadata']
  >(async (id, metadata) => {
    const existing = orgStore.get(id);
    if (!existing) {
      throw new Error(`Missing org ${id}`);
    }
    const updated: OrganizationEntity = { ...existing, metadata };
    orgStore.set(id, updated);
    return updated;
  });

  const findUserById = jest.fn<CoreRepositories['users']['findById']>(
    async (id) => userStore.get(id) ?? null,
  );
  const updateUser = jest.fn<CoreRepositories['users']['update']>(
    async (id, patch) => {
      const existing = userStore.get(id);
      if (!existing) {
        throw new Error(`Missing user ${id}`);
      }
      const updated: UserEntity = {
        ...existing,
        ...(patch.settings !== undefined ? { settings: patch.settings } : {}),
      };
      userStore.set(id, updated);
      return updated;
    },
  );

  const repos = {
    organizations: {
      findById: findOrgById,
      updateMetadata: updateOrgMetadata,
    },
    users: {
      findById: findUserById,
      update: updateUser,
    },
  } as unknown as CoreRepositories;

  return {
    repos,
    orgStore,
    userStore,
    findOrgById,
    updateOrgMetadata,
    findUserById,
    updateUser,
  };
}

describe('TenantCryptoService & AES-256-GCM Envelope Cipher', () => {
  it('should wrap and unwrap per-tenant DEKs with AES-256-GCM and reject cross-tenant AAD swaps', () => {
    const kek = deriveMasterKek(
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    );
    const dek = generateRandomDek();
    const wrapped = wrapDek(dek, kek, 'org', 'org_alpha');

    const unwrapped = unwrapDek(wrapped, kek, 'org', 'org_alpha');
    expect(unwrapped.equals(dek)).toBe(true);

    expect(() => unwrapDek(wrapped, kek, 'org', 'org_beta')).toThrow();
  });

  it('should encrypt and decrypt JSON and text payloads per workspace and isolate tenants via AAD', async () => {
    const { repos, updateOrgMetadata, updateUser, findOrgById, findUserById } =
      createMockRepos();
    const service = new TenantCryptoService(repos);

    const docBlocks = [
      { id: 'b1', type: 'paragraph', content: 'Top secret RFC' },
    ];
    const encryptedJson = await service.encryptJson(
      'org',
      'org_alpha',
      'Document.content',
      docBlocks,
    );

    expect(isEncryptedJsonEnvelope(encryptedJson)).toBe(true);
    expect(JSON.stringify(encryptedJson)).not.toContain('Top secret RFC');
    expect(updateOrgMetadata).toHaveBeenCalledTimes(1);

    const decryptedJson = await service.decryptJson<typeof docBlocks>(
      'org',
      'org_alpha',
      'Document.content',
      encryptedJson,
    );
    expect(decryptedJson).toEqual(docBlocks);
    // Repeated access hits the in-memory DEK cache
    expect(findOrgById).toHaveBeenCalledTimes(1);

    // Re-instantiating service unwraps the persisted DEK instead of regenerating
    const secondService = new TenantCryptoService(repos);
    const decryptedAfterRestart = await secondService.decryptJson<
      typeof docBlocks
    >('org', 'org_alpha', 'Document.content', encryptedJson);
    expect(decryptedAfterRestart).toEqual(docBlocks);
    expect(updateOrgMetadata).toHaveBeenCalledTimes(1);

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
    expect(updateUser).toHaveBeenCalledTimes(1);

    const plainText = await secondService.decryptText(
      'user',
      'user_1',
      'TicketComment.content',
      cipherText,
    );
    expect(plainText).toBe('Private comment body');
    expect(findUserById).toHaveBeenCalledTimes(2);
    expect(updateUser).toHaveBeenCalledTimes(1);
  });

  it('should transparently pass through legacy unencrypted, empty, and null payloads', async () => {
    const { repos } = createMockRepos();
    const service = new TenantCryptoService(repos);

    const legacyJson = [{ id: 'legacy', text: 'Plaintext block' }];
    expect(
      await service.decryptJson(
        'org',
        'org_alpha',
        'Document.content',
        legacyJson,
      ),
    ).toEqual(legacyJson);
    expect(
      await service.encryptJson('org', 'org_alpha', 'Document.content', null),
    ).toBeNull();
    expect(
      await service.encryptText('org', 'org_alpha', 'Document.rawContent', ''),
    ).toBe('');
    expect(
      await service.decryptText(
        'org',
        'org_alpha',
        'Document.rawContent',
        'Legacy plaintext string',
      ),
    ).toBe('Legacy plaintext string');
    expect(
      await service.decryptText('org', 'org_alpha', 'Document.rawContent', null),
    ).toBeNull();
  });

  it('should return a fresh DEK without persisting when org or user does not exist', async () => {
    const { repos, updateOrgMetadata, updateUser } = createMockRepos();
    const service = new TenantCryptoService(repos);

    const orgDek = await service.getTenantDek('org', 'missing_org');
    const userDek = await service.getTenantDek('user', 'missing_user');

    expect(orgDek).toHaveLength(32);
    expect(userDek).toHaveLength(32);
    expect(updateOrgMetadata).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('should rotate DEK gracefully when persisted wrapped key cannot be unwrapped', async () => {
    const { repos, orgStore, userStore, updateOrgMetadata, updateUser } =
      createMockRepos();
    const badWrapped = JSON.stringify({
      encryption: {
        version: 1,
        alg: 'AES-256-GCM',
        iv: 'AAAA',
        tag: 'BBBB',
        wrappedKey: 'CCCC',
        createdAt: NOW.toISOString(),
      },
    });
    orgStore.set('org_alpha', {
      ...orgStore.get('org_alpha')!,
      metadata: badWrapped,
    });
    userStore.set('user_1', {
      ...userStore.get('user_1')!,
      settings: badWrapped,
    });

    const service = new TenantCryptoService(repos);
    expect(await service.getTenantDek('org', 'org_alpha')).toHaveLength(32);
    expect(await service.getTenantDek('user', 'user_1')).toHaveLength(32);
    expect(updateOrgMetadata).toHaveBeenCalledTimes(1);
    expect(updateUser).toHaveBeenCalledTimes(1);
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
