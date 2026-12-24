import { describe, expect, it, jest } from '@jest/globals';
import type { CoreRepositories } from '@logyx/core';
import type { WrappedDekRecord } from '@logyx/adapters-infra/crypto/aes-gcm';
import { CoreTenantKeyStore } from '../tenant-key-store.adapter.js';

const sampleDek: WrappedDekRecord = {
  version: 1,
  alg: 'AES-256-GCM',
  iv: 'iv-base64',
  tag: 'tag-base64',
  wrappedKey: 'wrapped-base64',
  createdAt: '2026-12-25T00:00:00.000Z',
};

function createReposMock() {
  const findOrg = jest.fn<(id: string) => Promise<{ metadata: string | null } | null>>();
  const updateOrgMetadata = jest.fn<(id: string, metadata: string | null) => Promise<unknown>>();
  const findUser = jest.fn<(id: string) => Promise<{ settings: string | null } | null>>();
  const updateUser = jest.fn<(id: string, patch: { settings?: string | null }) => Promise<unknown>>();

  const repos = {
    organizations: {
      findById: findOrg,
      updateMetadata: updateOrgMetadata,
    },
    users: {
      findById: findUser,
      update: updateUser,
    },
  } as unknown as CoreRepositories;

  return { repos, findOrg, updateOrgMetadata, findUser, updateUser };
}

describe('CoreTenantKeyStore', () => {
  it('should read and merge wrapped DEK inside organization metadata', async () => {
    const { repos, findOrg, updateOrgMetadata } = createReposMock();
    findOrg.mockResolvedValue({
      metadata: JSON.stringify({ plan: 'PRO', encryption: sampleDek }),
    });
    const store = new CoreTenantKeyStore(repos);

    await expect(store.getWrappedDek('org', 'org-1')).resolves.toEqual(sampleDek);
    await store.saveWrappedDek('org', 'org-1', sampleDek);

    expect(updateOrgMetadata).toHaveBeenCalledWith(
      'org-1',
      JSON.stringify({ plan: 'PRO', encryption: sampleDek }),
    );
  });

  it('should read and merge wrapped DEK inside user settings', async () => {
    const { repos, findUser, updateUser } = createReposMock();
    findUser.mockResolvedValue({
      settings: JSON.stringify({ theme: 'dark' }),
    });
    const store = new CoreTenantKeyStore(repos);

    await expect(store.getWrappedDek('user', 'user-1')).resolves.toBeNull();
    await store.saveWrappedDek('user', 'user-1', sampleDek);

    expect(updateUser).toHaveBeenCalledWith('user-1', {
      settings: JSON.stringify({ theme: 'dark', encryption: sampleDek }),
    });
  });

  it('should skip writes and handle malformed JSON cleanly when entities are missing', async () => {
    const { repos, findOrg, updateOrgMetadata, findUser, updateUser } =
      createReposMock();
    findOrg.mockResolvedValueOnce({ metadata: '{invalid' });
    findOrg.mockResolvedValueOnce(null);
    findUser.mockResolvedValueOnce(null);
    const store = new CoreTenantKeyStore(repos);

    await expect(store.getWrappedDek('org', 'org-bad')).resolves.toBeNull();
    await store.saveWrappedDek('org', 'org-missing', sampleDek);
    await store.saveWrappedDek('user', 'user-missing', sampleDek);

    expect(updateOrgMetadata).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });
});
